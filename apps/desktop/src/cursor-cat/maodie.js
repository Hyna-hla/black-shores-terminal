'use strict';

// Round-headed tabby with an uninterrupted crown. Markings live in skull coordinates so the
// far eye, cheeks and whiskers turn out of view instead of sliding over fur.
(() => {
  const tau = Math.PI * 2;
  const ink = '#523927', cream = '#fff1d6';
  const smooth = x => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  };
  const ring = Array.from({length: 28}, (_, i) => [Math.cos(tau*i/28), Math.sin(tau*i/28)]);
  const oval = (p, x, y, rx, ry) => ring.map(([u, v]) => p(x + u * rx, y + v * ry));
  function fill(ctx, color, points) {
    const visible = points.filter(p => p.ok);
    if (visible.length < 3) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const p of visible) ctx.lineTo(p.u, p.v);
    ctx.closePath();
    ctx.fill();
  }

  const mix = (a, b, t) => a + (b - a) * t;
  const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
  const planted = CatClips.clips.sit.pose(.31, -.69);
  function brace(pose, weight, tailWeight) {
    if (!weight) return pose;
    const result = { ...pose };
    for (const bone of ['pelvis', 'legFL', 'legFR', 'legBL', 'legBR', 'tail']) {
      const w = bone === 'tail' ? tailWeight : weight;
      const next = result[bone] = { ...pose[bone] };
      for (const key of Object.keys(planted[bone])) next[key] = mix(next[key], planted[bone][key], w);
    }
    return result;
  }

  window.maodiePose = (pose, elapsed, attention, released = -Infinity, startYaw = pose.root.yaw, clock=0, state='idle') => {
    const easeOut = 1 - smooth(released / 125);
    const pulse = (start, rise, hold, fall) =>
      smooth((elapsed - start) / rise) * (1 - smooth((elapsed - hold) / fall)) * easeOut;
    const active = pulse(0, 165, 545, 315);
    // An immediate right-click can arrive while the underlying controller
    // is still turning. Hold the paws until it reaches its seated pose.
    const plant = pulse(0, 196, 820, 420);
    pose = brace(pose, plant, pulse(74, 279, 820, 420));
    const gather = pulse(0, 72, 72, 98);
    const lift = pulse(65, 143, 501, 230);
    const glare = pulse(0, 108, 664, 192);
    const hiss = pulse(109, 119, 465, 196);
    const breath = hiss ? Math.sin((elapsed - 211) * .031) * hiss : 0;
    const root = { ...pose.root };
    const chest = { ...pose.chest };
    const head = { ...pose.head };
    head.yaw -= attention * Math.max(-1.12, Math.min(1.12, wrap(head.yaw + root.yaw)));
    head.pitch = mix(head.pitch, -.32, attention);
    const rest=attention*(1-plant);
    const sideLook=Math.sin(clock*1.42+.34)*Math.sin(clock*.66);
    const blink=Math.pow(Math.max(0,Math.cos(clock*1.31-1.68)),110);
    head.roll = mix(head.roll, -.065+.073*sideLook, attention);
    head.yaw+=.17*sideLook*rest;
    head.y+=.62*Math.sin(2.75*clock)*rest;
    head.pitch+=.047*Math.sin(clock*2.22)*rest;
    chest.y+=.48*Math.sin(clock*2.75+.35)*rest;
    const tail={...pose.tail};
    tail.curlSide+=rest*(.21*Math.sin(clock*2.12)+.08*Math.sin(clock*3.37));
    tail.lift+=hiss*.11;
    tail.wave+=hiss*.22*Math.sin(clock*16);
    const eyes={...pose.eyes};
    eyes.lookX+=rest*1.36*Math.sin(clock*1.42+.64)*Math.sin(clock*.66);
    eyes.open*=1-rest*(.14+.85*blink);
    if(state==='knead'){
      // Settle into closed crescents, then peek up between kneading cycles.
      const up=smooth((Math.cos(clock*1.6)-.46)/.49);
      eyes.happy=1-up;eyes.open=.87;
    }
    // Forepaws stay grounded. The chest braces first, jaw and whiskers trail
    // the head, then the throat relaxes before the shoulders settle.
    if (plant) {
      const from = elapsed < 196 ? startYaw : root.yaw;
      const target = from + wrap(-.69 - from) * smooth(elapsed / 196);
      root.yaw += wrap(target - root.yaw) * easeOut * (1 - smooth((elapsed-820) / 420));
      root.pitch *= 1 - plant;
      root.roll *= 1 - plant;
      chest.x *= 1 - plant;
      chest.roll *= 1 - plant;
    }
    chest.y = mix(chest.y, 33.3, plant) - 2*gather + 1.7*lift - .35*breath;
    chest.z = mix(chest.z, 5.4, plant) + .75*hiss;
    head.x *= 1 - plant;
    head.yaw = mix(head.yaw, .745, active);
    head.pitch = mix(head.pitch, -.32, active) + .091*gather - .344*lift - .014*breath;
    head.roll = mix(head.roll, -.114, active) - .023*lift + .008*breath;
    head.y = mix(head.y, 62, plant) - 3.8*gather + 5.25*lift - .49*breath;
    head.z = mix(head.z, 14, plant) - 1.75*lift + 2*hiss;
    const seated = smooth((chest.y - pose.pelvis.y - 7) / 11) * smooth((head.y - 40) / 17);
    return {
      ...pose, root, chest, head, tail, eyes, hiss, active, glare, lift, breath, seated,
      fx: { ...pose.fx, zzz: pose.fx.zzz * (1 - smooth(active / .38)) },
    };
  };

  // CatRig requests a pair of attachment guides for every coat. Keep these
  // strictly inside the skull so the silhouette is round from every angle.
  function ears(sign) {
    return [0,.5,1].map(v=>({x:sign*6,y:8-v*2,z:0,a:0,b:0,hw:1,hh:1,th:1}));
  }

  // The base silhouette joins all four paws in a sit. Re-establish the
  // weight-bearing forelegs inside it, in camera order, from solved joints.
  function forelegs(ctx, rig, pose, { project, lerpV }) {
    const visible = pose.seated * smooth((rig.headAxes.z.z - .1) / .34);
    if (visible <= 0) return;
    const chest = project(rig.chest);
    const focus = project(lerpV(rig.chest, rig.head, .2));
    const mid = (a,b,t) => ({ x:mix(a.x,b.x,t), y:mix(a.y,b.y,t) });
    const legs = [rig.legFR, rig.legFL].map(limb => {
      const elbow = project(limb.knee);
      const shoulder = project(limb.hip);
      const pad = project(lerpV(limb.paw,limb.toe,.49));
      return { shoulder, elbow, pad };
    }).sort((a,b) => a.shoulder.depth - b.shoulder.depth);
    ctx.save();
    ctx.globalAlpha *= visible;
    const bib = ctx.createRadialGradient(focus.x-3,focus.y+9,2,focus.x-3,focus.y+9,23);
    bib.addColorStop(0,'#fff2ce');
    bib.addColorStop(.42,'#ffe2af');
    bib.addColorStop(1,'#e6b57400');
    ctx.fillStyle = bib;
    ctx.fillRect(focus.x-28,focus.y-14,52,49);
    const belt = (x,y,w,h,color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x-w,y);
      ctx.bezierCurveTo(x-w*.5,y+h*.32,x+w*.63,y+h*.18,x+w,y-h*.48);
      ctx.bezierCurveTo(x+w*.74,y+h*.92,x-w*.47,y+h*1.45,x-w,y);
      ctx.fill();
    };
    for (const { shoulder:s, elbow, pad:p } of legs) {
      const k = mid(mid(s,p,.47),elbow,.55);
      const limb = ctx.createLinearGradient(s.x,s.y,p.x,p.y+3.3);
      limb.addColorStop(0,'#f3cf9200');
      limb.addColorStop(.33,'#ebbd7d');
      limb.addColorStop(.74,'#eac188');
      limb.addColorStop(.96,'#f8d9a7');
      ctx.beginPath();
      ctx.moveTo(s.x-6.2,s.y-2);
      ctx.quadraticCurveTo(k.x-5.7,k.y,p.x-4.4,p.y-1.8);
      ctx.bezierCurveTo(p.x-8.3,p.y+4.6,p.x+.7,p.y+5.2,p.x+4.1,p.y+3.2);
      ctx.bezierCurveTo(p.x+6.3,p.y+1.5,k.x+7.5,k.y,s.x+6.8,s.y);
      ctx.fillStyle = limb;
      ctx.fill();
      ctx.lineWidth = .98;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ab6b398c';
      ctx.beginPath();
      ctx.moveTo(s.x+6.4,s.y+2.8);
      ctx.bezierCurveTo(k.x+7.2,k.y,p.x+5.2,p.y+2.3,p.x+3.7,p.y+3.1);
      ctx.bezierCurveTo(p.x+1,p.y+4.6,p.x-9,p.y+4,p.x-4.4,p.y-1.8);
      ctx.quadraticCurveTo(k.x-5.3,k.y+2,k.x-5.5,k.y-1);
      ctx.stroke();
      belt(k.x,k.y-4.5,5.4,2.5,'#bf83459c');
      if (s.depth < chest.depth + 5) belt(k.x-.35,k.y+.44,4.8,1.75,'#cb8f50a6');
      ctx.strokeStyle = '#b6784394';
      ctx.lineWidth = .75;
      for (const offset of [-2.6,.2]) {
        ctx.beginPath();
        ctx.moveTo(p.x+offset,p.y+3.24);
        ctx.quadraticCurveTo(p.x+offset-.57,p.y+2.3,p.x+offset+.1,p.y+1.36);
        ctx.stroke();
      }
    }
    belt(chest.x-3,chest.y+4.1,10,2.55,'#cd96535c');
    belt(chest.x-3,chest.y+8.7,8,1.86,'#bf834550');
    ctx.restore();
  }

  function paint(ctx, rig, pose, tools) {
    const { project, SKULL, depthAt, DIM } = tools;
    const head = project(rig.head);
    const chest = project(rig.chest);
    if (chest.depth + 12 > depthAt(chest.x, chest.y, 1 << SKULL) - 7) {
      const glow = ctx.createRadialGradient(chest.x,chest.y,1,chest.x,chest.y,23);
      glow.addColorStop(0, '#ffebc1');
      glow.addColorStop(1, '#ffe9c000');
      ctx.fillStyle = glow;
      ctx.fillRect(chest.x - 24, chest.y - 24, 48, 48);
    }
    forelegs(ctx, rig, pose, tools);
    // Keep the back of the skull warm and slightly darker than the muzzle.
    if (depthAt(head.x, head.y, 1 << SKULL) < head.depth + 18) {
      ctx.beginPath();
      tools.lump(ctx, rig, 0, 0, 0, ...DIM.skull);
      const top = project(tools.hp(rig,0,24,0));
      const chin = project(tools.hp(rig,0,-24,0));
      const fur = ctx.createLinearGradient(top.x,top.y,chin.x,chin.y);
      fur.addColorStop(0, '#b66d30');
      fur.addColorStop(.29, '#eaa75e');
      fur.addColorStop(.6, '#f5c783');
      fur.addColorStop(.82, '#fff0cd');
      fur.addColorStop(1, '#d6b68e');
      ctx.fillStyle = fur;
      ctx.fill();
    }
  }

  function openJaw(ctx, rig, pose, tools) {
    const { hiss, breath } = pose;
    // The top of the mouth is fixed to the maxilla. Stretch the depth
    // around that hinge, not around the centre of the dark opening.
    const lip = tools.decal(rig, 0, -.73);
    const reach = smooth(hiss * 1.45);
    const point = (x,y) => {
      const u = x * (.57 + .31 * reach);
      const line = Math.min(2.6, Math.abs(u) * .38) * (1 - reach);
      return lip(u, 11.6 - 1.1*hiss - line - y * (hiss + .016*breath));
    };
    if (!point(0, 6).ok) return;
    const path = (color, points) => {
      const at = i => {
        const v = point(points[i], points[i+1]);
        return [v.u, v.v];
      };
      ctx.beginPath();
      ctx.moveTo(...at(0));
      for (let i=2; i<points.length; i+=6) {
        ctx.bezierCurveTo(...at(i), ...at(i+2), ...at(i+4));
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    const top = point(0,0), bottom = point(0,24);
    const gradient = (from, mid, to) => {
      const g = ctx.createLinearGradient(top.u, top.v, bottom.u, bottom.v);
      g.addColorStop(0, from);
      g.addColorStop(.61, mid);
      g.addColorStop(1, to);
      return g;
    };
    ctx.save();
    // Lip, deep throat, warm inner cheeks. A broad top tapers to the jaw.
    path('#af6654', [0,-.5, -6,-.5,-14,1.9,-16.2,8.1,
      -17.8,12.6,-8.6,25.7,-1.6,26.1, 6,26.5,17.9,13.2,16.2,8.2, 14.1,2,6,-.5,0,-.5]);
    path(gradient('#5a281e','#331719','#743333'), [0,.3, -6.2,.1,-13.4,2.6,-15.1,8,
      -16,13.2,-7.4,24,-1,24.4, 6.4,24.3,16.6,12.4,15.1,8, 13.8,2.3,6,.2,0,.3]);
    ctx.clip();
    ctx.globalAlpha *= smooth((hiss-.12)/.3);
    for (const sign of [-1,1]) {
      path(gradient('#52231d','#9c554c','#e4a18e'), [sign*17,6, sign*12,9,sign*6,13,sign*5,23,
        sign*10,23,sign*19,13,sign*17,6]);
    }
    // The tongue follows the mandible with a small delay and a central groove.
    const curl = 1.05 * breath;
    path(gradient('#632024','#be5361','#fa9390'), [-8,24, -5,18,-6,9+curl,-2,9.6+curl,
      1,10.7+curl,3,9.1+curl,5,9.5+curl, 7,12,4.8,20,7,24, 3,28,-6,27,-8,24]);
    path('#862933', [-1,9, .8,13,-.9,18,.45,23, .2,17.3,2.4,13.5,2.4,9.4, 1,8,.1,9,-1,9]);
    path('#ffb2a2', [-7,23, -3,20.7,3.5,24,6,21.6, 4.4,26,-5,28,-7,23]);
    // The upper canines keep their length as the lower jaw retreats.
    for (const sign of [-1,1]) {
      const fang = (x,y) => {
        const v = point(sign*x,y / hiss);
        return [v.u,v.v];
      };
      ctx.fillStyle = '#fff5d8';
      ctx.beginPath();
      ctx.moveTo(...fang(4,.5));
      ctx.bezierCurveTo(...fang(3.9,2),...fang(4.65,5.3),...fang(5.9,7.3));
      ctx.bezierCurveTo(...fang(6.8,5.2),...fang(7.45,2.2),...fang(7,0));
      ctx.closePath();
      ctx.fill();
    }
    path('#ffe8bd', [2.5,24, 3.2,21,5.1,17.5,6.5,16.8, 6.6,21,5.2,24,2.5,24]);
    ctx.restore();
  }

  function drawEye(ctx, rig, pose, decal, stroke, side) {
    const { glare, lift, eyes } = pose;
    const eye = decal(rig, side * (.548 - .078*glare), .417 - .151*lift);
    const blink = Math.max(0, Math.min(1, eyes.open) * (1 - eyes.happy));
    // u goes from nose to temple. Pin the inside corner low, crease the
    // bridge above it and keep the outside half of the eye wider.
    const edge = (u,v,rx,ry,offset=0) => {
      const h = (v > 0 ? .54 + u*.17 : .58 + u*.19);
      const slope = mix(.035, .42 + side*.045, glare);
      return eye(offset + side*u*rx*(1-.15*glare),
        v*ry*mix(blink,h,glare) + u*slope*rx - .35*glare);
    };
    const contour = (rx,ry,offset) => ring.map(([u,v]) => edge(u,v,rx,ry,offset));
    const aperture = mix(blink,.54,glare);
    if (aperture > .14) {
      if (glare > 0) {
        ctx.save();
        ctx.globalAlpha *= glare;
        const p = (u,v) => eye(side*u,v);
        fill(ctx,'#9053295e',[p(-7,-2),p(-5.2,2.9),p(-2.2,5.5),p(1,6.23),p(4.5,6.4),
          p(6.4,5.9),p(8.5,4.7),p(7,1.1),p(5,-.8),p(-3,-4.8)]);
        fill(ctx,'#75402384',[p(-8.3,-1.2),p(-5.3,.9),p(-2.1,3.1),p(-4,-1.6),p(-6.9,-3.2)]);
        ctx.restore();
      }
      if (glare < 1) {
        ctx.save();
        ctx.globalAlpha *= 1 - glare;
        fill(ctx,'#ffe4b5',contour(8.2,6.77));
        fill(ctx,'#674027',contour(7.14,5.84));
        fill(ctx,'#8d974f',contour(6.51,5.21));
        fill(ctx,'#f0d781',contour(6.21,4.65));
        ctx.restore();
      }
      const x = ((eyes.lookX || 0)*1.1 - side*.58) * (1-glare);
      fill(ctx,'#1d1914',contour(mix(4.27,6.46,glare), mix(4.85,5.62,glare), x));
      if (aperture > .51) {
        ctx.save();
        ctx.globalAlpha *= 1 - .89*glare;
        fill(ctx, '#fff', oval(eye, x-1.64, 2-1.9*glare, 1.35,1.34));
        ctx.globalAlpha *= 1 - glare;
        fill(ctx, '#fff6da', oval(eye, x+1.75,1.55,.54,.5));
        ctx.restore();
      }
    }
    const lid = Array.from({length:15}, (_, i) => {
      const u = i/7 - 1;
      const v = Math.sqrt(1-u*u);
      return eye(side*u*6.56*(1-.15*glare), u*6.56*mix(.035,.42+side*.045,glare)
        + v*mix(5.85*blink-.65+2.25*eyes.happy,5.4*(.54+u*.17),glare)-.35*glare);
    });
    stroke(ink,lid,1.14+.45*glare+.38*eyes.happy);
    const brow = decal(rig,side*.69,.742-.22*lift);
    ctx.save();
    ctx.globalAlpha *= 1-glare;
    stroke('#9e663b94', [brow(-3*side,-.3),brow(0,1.12),brow(4*side,.65)], 1.12);
    ctx.restore();
  }

  function face(ctx, rig, pose, tools, { minW }) {
    const { decal, strokeDecal, hp, project } = tools;
    const { hiss, lift } = pose;
    const nose = decal(rig, 0, -.055 + .078*lift);
    const stroke = (color, points, w) => {
      ctx.strokeStyle = color;
      strokeDecal(ctx, points, false, w, Math.min(.8, minW));
    };
    // Two independent cream whisker pads above a lighter chin.
    fill(ctx, '#faeacb9e', oval(decal(rig, 0, -.72), 0, -3, 30, 17));
    const bridge = decal(rig, 0, .125 + .06*lift);
    fill(ctx, '#ffe8c14d', [bridge(-5,-3),bridge(-3,2.1),bridge(0,7.5),bridge(3,2.1),bridge(5,-3)]);
    {
      ctx.save();
      ctx.globalAlpha *= .48+.52*lift;
      for (const side of [-1,0,1]) {
        const mark = decal(rig, side*.36, .612);
        fill(ctx, '#97613099', [mark(-1.6,5),mark(-1.1,-.4),mark(-side*.9,-4.2),
          mark(1.2,-.4),mark(1.65,5),mark(.3,7)]);
      }
      ctx.restore();
    }
    for (const side of [-1, 1]) {
      const cheek = decal(rig, side * (.36 + .119*hiss), -.313 + .147*lift);
      const blaze = decal(rig, side * .86, -.13);
      fill(ctx, '#b6844b88', [blaze(-side*8,-1),blaze(side*7,4),blaze(side*4,.2),blaze(side*2,-.3)]);
      fill(ctx, '#b6844b80', [blaze(-side*3,-4),blaze(side*12,-1),blaze(side*7,-3.7)]);
      fill(ctx, '#ffebcdb3', oval(cheek, 0, -1.1, 15.5, 8.3));
      fill(ctx, cream, oval(cheek, 0, 0, 12.2, 7.2));
      for(const [x,y] of [[3.6,1.6],[6.1,.05],[3.42,-1.05]])fill(ctx,'#b47750ba',oval(cheek,side*x,y,.55,.5));
      drawEye(ctx, rig, pose, decal, stroke, side);
      // Whiskers fan out from the near cheek. Fade with head depth.
      const start = cheek(3*side, 0);
      if (start.ok && start.f > .21) {
        ctx.save();
        ctx.globalAlpha *= smooth((start.f - .21) / .45);
        for (let j = 0; j < 3; j++) {
          const a = cheek(4.7 * side, 1.7 - j*2.15);
          const b = project(hp(rig, side*27, -4 - j*2.5 + lift, 20));
          const c = project(hp(rig, side*(42-j*2.6), -5-j*5.5 + 4*lift, 19));
          if (!a.ok) continue;
          ctx.beginPath();
          ctx.moveTo(a.u,a.v);
          ctx.quadraticCurveTo(b.x,b.y,c.x,c.y);
          ctx.lineWidth = .57;
          ctx.strokeStyle = 'rgba(255,249,224,.95)';
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    const upperLip = decal(rig,0,-.29);
    stroke(hiss > .2 ? '#c28373' : '#985944', [nose(0,-1.5),upperLip(0,-.8)], 1.15+.65*hiss);
    if (hiss > .048) openJaw(ctx, rig, pose, tools);
    else {
      const lips = decal(rig,0,-.345);
      for (const s of [-1,1]) {
        stroke('#86543d', [lips(0,1.5),lips(1*s,1),lips(3.5*s,-1.4),lips(5*s,-2.1),lips(6.6*s,-2.35),lips(8.6*s,-1.9)], 1.05);
      }
    }
    fill(ctx, '#aa5b47', [nose(-5.2,1), nose(-3,2.4), nose(3,2.4), nose(5.2,1), nose(3,-1), nose(0,-3), nose(-3,-1)]);
    fill(ctx, '#ec9989', oval(nose,0,.475,4.14,1.89));
    for (const s of [-1,1]) fill(ctx, '#743d2c', oval(nose,s*3.45,-.3,1.15,.75));
  }

  CatRig.addAnimal('maodie', {
    coats: { maodie: { ...CatRig.COATS.orange, label: '耄耋', fur: '#efb46d', rim: '#aa5e36', stripe: '#b8773a' } },
    dim: { skull: [31.4, 25.6, 24], tailR0: 5.6, tailR1: 3.55, outline: 2.15 },
    body: { pelvis: [17.8,21], mid: [17.5,21], chest: [17.4,19.6], neck: [14,15.8] },
    head: .96, headPull: .85, earMelt: 3.1,
    eyes: false, mouth: false, ears, paint, face,
  });
})();
