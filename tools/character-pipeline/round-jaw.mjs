// Hand-painted faces. Coordinates are in the final registered 1024px plate.
// [chin x, chin y, start row just below ears, inward dx/dy, side and chin
// handle lengths]. Keep the actual width at each join, including asymmetry.
// On the late joins the ear already covers part of the turn into the cheek.
export const cheekArcs = {
  shorekeeper:    [516,807,655,.043,.56,.522],
  aemeath:        [456,781,642,.025,.57,.526],
  qingxiao:       [509,794,702,.56, .60,.469],
  lily:           [506,754,602,.009,.57,.539],
  denia:          [481,774,627,.043,.57,.532],
  'rover-female': [507,904,771,.31, .55,.488],
  'rover-male':   [517,893,772,.45, .58,.485],
  cartethyia:     [512,727,575,.04, .56,.527],
  iuno:           [510,706,568,.073,.57,.530],
  mornye:         [511,792,726,.85, .61,.447],
  sigrika:        [505,773,651,.00, .53,.504],
  hutao:          [501,770,626,.035,.56,.534],
  si:             [514,770,629,.047,.57,.539],
  sakiko:         [511,712,614,.21, .54,.481],
  mutsumi:        [510,750,641,.22, .54,.479],
  'silver-wolf':  [546,822,685,.054,.57,.530],
  feiying:        [511,923,780,.047,.57,.528],
  shu:            [507,755,615,.038,.56,.527],
  surtr:          [506,742,598,.073,.57,.528],
  morpheus:       [511,744,623,.096,.56,.518],
  cinderella:     [519,748,608,.079,.56,.523],
  elyms:          [505,805,662,.032,.57,.533],
  lacrimosa:      [509,742,615,.059,.58,.527],
  aya:            [509,801,651,.26, .58,.514],
  lucielle:       [511,773,635,.00, .55,.517],
  anna:           [510,706,573,.00, .55,.515],
};

// Finish the silhouette only after the builder has measured all anchors.
// Use inward distances to a convex cubic. Each side reaches the same chin
// with a horizontal tangent; the rim stays the same thickness on the bend.
export function roundJaw(g, id, arc, eyes) {
  const n = g.canvas.width;
  if (n !== 1024 || g.canvas.height !== n) throw Error(id + ': unexpected cheek registration');
  const [cx, bottom, start, slope, side, chin] = arc;
  const y0 = start - 16;
  const image = g.getImageData(0, y0, n, bottom + 4 - y0);
  const out = image.data, src = out.slice();
  const at = (x,y) => 4 * ((y-y0)*n+x);
  const clamp = d => Math.min(1, Math.max(0,d));
  const fade = d => { const t = clamp(d); return t*t*(3-2*t); };
  for (const sign of [-1,1]) {
    // Denia's optional exposed ear has a later join on the viewer's right.
    const ear = id === 'denia' && sign === 1 && src[at(721,639)+3] > 128;
    const top = ear ? 685 : start;
    const height = bottom-top;
    const reach = y => {
      let x = cx;
      while (x>0 && x<n-1 && src[at(x,y)+3] >= 128) x+=sign;
      return (x-cx)*sign;
    };
    const width = (reach(top-1)+reach(top)+reach(top+1))/3 + (sign-1)*.5;
    if (width < 145 || width > 290) throw Error(id + ': check cheek/ear join');
    const vertical = height * (ear ? .59 : side);
    const x1 = width - vertical * (ear ? .5 : slope);
    const x2 = width * (ear ? .47 : chin);
    const normals = [];
    for (let i=0; i<=96; ++i) {
      const t=i/96, s=1-t;
      const x = s*s*s*width + 3*t*s*s*x1 + 3*s*t*t*x2;
      const y = 3*t*s*s*vertical + (3*s+t)*t*t*height;
      const dx = (width-x1)*s*s + 2*(x1-x2)*s*t + x2*t*t;
      const dy = vertical*s*s + 2*(height-vertical)*s*t;
      const length = Math.hypot(dx,dy);
      normals.push({x:dy/length, y:dx/length, r:(x*dy+y*dx)/length});
    }
    for (let y=top; y<bottom+4; ++y) {
      // Avoid the solid pieces of jewellery on this plane. Finish even
      // the little stray islands of the original stroke below the cheek.
      const end = id === 'mornye' ? Math.max(151, reach(y)+2)
        : id === 'qingxiao' ? Math.max(150, reach(y)+2) : width+5;
      const v = y+.5-top;
      for (let k=0; k<=width+5; ++k) {
        const x = sign>0 ? cx+k : cx-1-k;
        const j = at(x,y), u = k+.5;
        let d = Infinity;
        for (const q of normals) d = Math.min(d, q.r-q.x*u-q.y*v);
        if (d < -1 && k>end) continue;
        const join = fade(v/5);
        const alpha = clamp(.5+d);
        out[j+3] = src[j+3] + (255*alpha-src[j+3])*join;
        if (!out[j+3] || d>22) continue;
        // At the cheeks we are already inside the old contour. Preserve
        // the pigment there: an inward sample would duplicate a blush glint.
        // At the chin, replace the old ink and carry skin across the new edge.
        const lower = fade((v/height-.50)/.31);
        const pull = (1-lower)*Math.max(0,10-d) + 15*lower;
        const sample = at(Math.round(x-sign*pull*u/width), Math.round(y-pull*v/height));
        const mix = src[j+3] < 240 ? 1 : (1-fade((d-12)/10))*join;
        const warmth = (1-fade(d/10))*.082 + (1-fade((d-.35)/1.55))*.31;
        for (let c=0; c<3; ++c) {
          const skin = src[sample+c];
          const rim = skin + ([184,100,97][c]-skin)*warmth;
          out[j+c] = src[j+c]+(rim-src[j+c])*mix;
        }
      }
    }
  }
  g.putImageData(image,0,y0);
  if (!eyes) return;

  // The original 26 faces have a second pale iris outline and the old
  // fringe shadow baked into their skin. It is visible on a blink or a
  // dart. Keep the moving shadow in the renderer and continue the *local*
  // skin tone across the eye sockets, keeping the cheek glints intact.
  const [left,right,eyeY] = eyes.map(Math.round);
  const span = right-left, mid=(right+left)/2;
  if (span<175 || span>280 || eyeY>=bottom) throw Error(id+': invalid eye registration');
  const w=Math.ceil(span*.85), h=Math.ceil(span*.55);
  const box=g.getImageData(Math.round(mid)-w,eyeY-h,2*w,2*h);
  const skin=box.data;
  // Sample the clear skin between the eyes at two heights. A median
  // is insensitive to isolated old ink strokes.
  function tone(row) {
    const rgb=[[],[],[]];
    for (let j=-9;j<=9;j+=2) for (let i=-45;i<=45;i+=3) {
      const k=((h+row+j)*2*w+w+i)*4;
      if (skin[k+3]<251 || skin[k]<229 || skin[k+1]<199) continue;
      for (let c=0;c<3;++c) rgb[c].push(skin[k+c]);
    }
    if(!rgb[0].length) throw Error(id+': missing skin under eyes');
    return rgb.map(samples=>samples.sort((a,b)=>a-b)[samples.length>>1]);
  }
  const above=tone(Math.round(-.38*span)), below=tone(Math.round(.18*span));
  for(let y=-h; y<h; ++y) {
    const v=y/span, fall=fade((v+.40)/.60);
    const base=above.map((a,c)=>a+(below[c]-a)*fall);
    for(let x=-w; x<w; ++x) {
      const u=Math.abs(x)/span;
      const k=((y+h)*2*w+x+w)*4;
      if(u>=.785 || v>=.385) continue;
      // The old outline was partially transparent on two of the plates.
      // Seal just this inner pocket, never an upper lid or the face rim.
      const pit = u>.28 && u<.71 && Math.abs(v)<.33;
      if(skin[k+3]<252) {
        if (!pit) continue;
        skin[k+3]=255;
        for (let c=0;c<3;c++) skin[k+c]=base[c];
      }
      // The flush lies outside and just below each pupil. Keep original
      // highlights; fade out before the ear seam and the ink of the jaw.
      const cheeks=fade((u-.39)/.275)*fade((v-.025)/.245);
      const glint=fade((skin[k+1]-235)/11)*fade((u-.47)/.105)*fade((v-.10)/.09);
      const gain=fade((v+.485)/.165)*fade((.38-v)/.11)*fade((.785-u)/.115)*(1-cheeks)*(1-glint);
      if(gain===0) continue;
      for(let c=0;c<3;c++)skin[k+c]+=(base[c]-skin[k+c])*gain;
    }
  }
  g.putImageData(box,Math.round(mid)-w,eyeY-h);
}
