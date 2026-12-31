import {MeshToonMaterial, WebGLRenderTarget, Mesh, ShaderMaterial, Scene, PlaneGeometry, OrthographicCamera, DepthTexture, Vector2, Vector3, Vector4, Matrix4, BufferAttribute, DoubleSide, NearestFilter, UnsignedIntType} from 'three';

const bodyVertexDeform = `
  bindPoint = position;
  float sxV = position.x - .0085;
  float axV = abs(sxV);
  if (position.y > .502) {
    float hMask = smoothstep(.504, .534, position.y);
    float frontMask = smoothstep(.04, .18, position.z);
    // Keep the jaw round at rest. Spread the opening motion over the whole
    // lower jaw instead of stretching the old mouth and its triangulation.
    float lower = hMask * frontMask * (1.-smoothstep(.556,.654,position.y));
    float dome = 1.-smoothstep(.0,.224,axV);
    transformed.y += lower * (.009 - .027*dome);
    transformed.z += lower * .008*dome;
    if (mouthOpen > .001) {
      float puff=hMask*frontMask*(1.-smoothstep(.601,.748,position.y));
      float under=1.-smoothstep(.527,.618,position.y);
      float fullness=1.-smoothstep(.122,.230,axV);
      // Keep chin compact and dainty (matches original GIF's slim ~14% chin margin under the wide mouth — no swollen double chin!)
      transformed.y -= mouthOpen*puff*(.006+.005*under)*(.28+.72*fullness)*(1.+.07*heave);
      transformed.x += sxV*.115*puff*mouthOpen*(1.+.06*heave);
      float cheek=smoothstep(.079,.163,axV)*(1.-smoothstep(.178,.222,axV));
      float roundness=cheek*puff*mouthOpen;
      transformed.y -= .003*roundness*(1.-smoothstep(.558,.617,position.y));
      transformed.x += .008*sign(sxV)*roundness;
      transformed.z += .009*puff*mouthOpen+.007*roundness;
      float upperHead=smoothstep(.665,.795,position.y);
      transformed.y += .016*mouthOpen*upperHead*(1.+.20*heave);
      transformed.x = .0085+(transformed.x-.0085)*(1.-.020*mouthOpen*upperHead);

      // Fair the little ridges of the original painted eyelids where they
      // cross the lip. Keep the overhanging fringe and sides of the head.
      float px=transformed.x-.0085, py=transformed.y-.624;
      float patchWeight=smoothstep(.153,.195,position.z)*(1.-smoothstep(.246,.265,position.z))
           * smoothstep(.500,.546,transformed.y)*(1.-smoothstep(.716,.744,position.y))
           * (1.-smoothstep(.102,.178,abs(px)));
      float surface=.252-.78*px*px-.27*py*py;
      transformed.z=mix(transformed.z,surface,patchWeight*smoothstep(.015,.57,mouthOpen));
    }
  }
  // 3) Organic secondary hair wave & wind flutter (side locks, back curls, lower hair tips — never touches face/dress!)
  {
    float lowerHairZone = (1. - smoothstep(.56, .66, position.y)) * smoothstep(.15, .36, position.y)
                        * (smoothstep(.155, .215, axV) + (1. - smoothstep(-.02, .05, position.z)));
    lowerHairZone = clamp(lowerHairZone, 0., 1.);
    // Side curl & twin-ribbon zone beside cheeks (strictly outer hair axV > .175 so eyes/cheeks never wobble)
    float sideLockZone = smoothstep(.54, .60, position.y) * (1. - smoothstep(.74, .80, position.y))
                       * smoothstep(.185, .245, axV) * smoothstep(-.12, .12, position.z);
    float hairLen = clamp((.64 - position.y) / .42, 0., 1.);
    float wavePhase = hairTime * 5.4 - position.y * 15.0 + sxV * 7.5;
    float ripple = sin(wavePhase) + .45 * sin(wavePhase * 1.73 + 1.2);
    float amp = (.007 + .019 * hairEnergy) * (hairLen * hairLen * .85 + .15);
    transformed.x += (ripple * amp + hairSway.x * (.028 * hairLen + .008) + sign(sxV) * .022 * hairEnergy * hairLen) * lowerHairZone;
    transformed.z += (cos(wavePhase * .85) * amp * .75 - .028 * hairEnergy * hairLen + hairSway.y * .018 * hairLen) * lowerHairZone;
    transformed.y += (.012 * hairEnergy * hairLen + abs(hairSway.x) * .010 * hairLen) * lowerHairZone;
    // Gentle spring flutter on outer side bangs / hair-tie curls
    float lockFlutter = sin(hairTime * 4.3 + sxV * 9.0) * (.004 + .011 * hairEnergy);
    transformed.x += (lockFlutter + hairSway.x * .014 + sign(sxV) * .012 * hairEnergy) * sideLockZone;
    transformed.y += (.007 * hairEnergy + hairSway.y * .009) * sideLockZone;
  }
`;

const strokes = `
  float sdSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa,ba) / dot(ba,ba),0.,1.);
    return length(pa-ba*h);
  }
  float fillAA(float d, float px) { return clamp(.5-d/px,0.,1.); }
`;

const bodyShader = `
  // Calm warm matte cel-shaded 2D-sticker palette + face-conforming SDF eyes, lifted > < squint,
  // wide plump round-chin O mouth, and deep-throat shaded rainbow origin!
  vec3 original = pow(max(diffuseColor.rgb, vec3(.00001)), vec3(.454545));
  vec3 ink = vec3(.151, .112, .182);
  vec3 ochre = vec3(.649, .478, .305);
  vec3 c = original;

  float sx = bindPoint.x - .0085;
  float x = abs(sx), y = bindPoint.y, z = bindPoint.z;
  // Classic 3/4 upper-left anime studio key light + bold crisp cel terminator across front-facing 3D forms
  vec3 keyDir = normalize(vec3(-.66, .62, .42));
  float light = dot(normal, keyDir);
  float shade = 1. - smoothstep(.22, .40, light);
  float deepShade = 1. - smoothstep(-.06, .16, light);
  float softShade = 1. - smoothstep(.08, .66, light);
  float texLum = dot(original, vec3(.299, .587, .114));
  float warm = original.r - original.g, gold = original.g - original.b;

  // True 3D structural cast-shadow zones (hat brim -> upper hair, big chibi head -> collar/chest/scarf, skirt hem -> upper socks/legs)
  float hatCastOnHair = smoothstep(.748, .808, y) * (1. - smoothstep(.858, .902, y));
  float headCastOnBody = smoothstep(.348, .402, y) * (1. - smoothstep(.505, .545, y)) * (1. - smoothstep(.145, .255, x)) * smoothstep(-.06, .08, z);
  float skirtCastOnLegs = (1. - smoothstep(.135, .215, y)) * smoothstep(.075, .115, y) * (1. - smoothstep(.130, .210, x));

  // Hairclip zone (viewer-right upper bangs: strictly y > .762 so it NEVER catches baked right eyelash at y~.718!)
  bool inClip = sx > .135 && sx < .285 && y > .790 && y < .880 && z > .06;
  bool clipBlue = inClip && (original.b - original.r > .10) && (original.g - original.r > .04);
  bool clipDark = inClip && (original.r < .44) && !clipBlue;

  // Head-space aperture. It follows the *deformed* skin, not bind UVs
  // or pixels. The physical lip rolls across both sides of this cut.
  if (mouthOpen > .035 && sculpt.z > .093 && y < .750) {
    vec2 q=vec2(sculpt.x-.0085,sculpt.y-opening.x)/opening.yz;
    q.x /= 1.-.035*clamp(q.y,-1.,1.);
    if(dot(q,q)<.944*.944) discard;
  }
  // The old eyebrow is painted on the forehead behind the overhanging
  // fringe. Follow the curvature of the temple instead of a rectangular cut.
  float lockX = .171+.043*smoothstep(.598,.682,y)+.008*(1.-mouthOpen)-.038*smoothstep(.709,.790,y);
  bool sideLock = y > .605 && y < .778 && x > lockX && x < .238 && z > .139;
  bool forehead = y > .627 && y < .811 && x < .219 && z > .137 && z < .271-1.50*x*x;
  bool coreFace = !sideLock && (forehead || (x < .194 && y > .520 && y < .747 && z > .145 && z < .255-.78*x*x));
  bool bakedLash = !sideLock && y > .610 && y < .732 && x > .04 && x < .222 && z > .092 && z < .250 && original.r < .42 && !clipDark;
  bool sideBangsLock = y > .58 && y < .80 && x > .145 && x < .248 && z >= .252 && !clipBlue && !clipDark;
  bool blonde = !coreFace && !clipBlue && !clipDark && !bakedLash && (sideLock || sideBangsLock || (gold > .076 && gold > warm * 1.02 && original.r > .38));
  bool face = coreFace || (y > .512 && y < .815 && x < .248 && z > .092 && !blonde && !clipBlue && !clipDark) || bakedLash;
  float mShift = smoothstep(.05, .95, mouthOpen);

  if (clipBlue) {
    c = mix(vec3(.34, .82, .99), vec3(.15, .46, .70), clamp(max(shade * .64, hatCastOnHair * .42), 0., 1.));
  } else if (clipDark) {
    c = mix(vec3(.205, .172, .235), vec3(.135, .112, .165), shade * .70);
  } else if (blonde) {
    // Rich 3-tier matte anime blonde shading (strictly inside isBlonde bounds for clean ochre/ink outlines!)
    vec3 baseHair = vec3(1., .916, .724);
    vec3 shadHair = vec3(.887, .736, .528);
    vec3 deepHair = vec3(.693, .487, .379);
    float lock = sideLock ? 0. : 1. - smoothstep(.46, .76, original.g);
    float hairForm = clamp(max(shade * .88, max(hatCastOnHair * .82, lock * .58)), 0., 1.);
    c = mix(baseHair, shadHair, hairForm);
    // Deep shadow on inner neck hair & rear hair behind the torso so front curls pop cleanly in 3D
    float backHair = (1. - smoothstep(.48, .60, y)) * (1. - smoothstep(-.01, .10, z));
    float innerNeckHair = (y < .54 && x < .195 && z > -.10) ? .78 : 0.;
    float hairDeep = clamp(max(deepShade * .44, max(backHair * .83, innerNeckHair)), 0., .90);
    c = mix(c, deepHair, hairDeep);
    // A broken satin band across the fringe, fixed to the strands as the head turns.
    float curve = .797 - .24*x*x + .0035*sin(93.*sx+1.);
    float sheen = (1.-smoothstep(.005,.018,abs(y-curve))) * smoothstep(.138,.224,z);
    float strands = .42+.58*smoothstep(-.50,.48,cos(139.*sx + 21.*y));
    float bounce = (1.-smoothstep(.225,.440,y)) * smoothstep(.11,.27,x);
    c = mix(c,vec3(1.,.966,.835),.46*sheen*strands+.17*bounce);
    if (y > .680 && y < .815 && x < .24 && z > .15) {
      float fringeCrease = sideLock ? 0. : 1. - smoothstep(.56, .72, original.g);
      c = mix(c, ochre, fringeCrease * .62);
    }
  } else if (face) {
    vec3 ink = vec3(.160, .105, .092);
    // Clean, luminous chibi skin with crisp bangs forehead shadow & soft sculptural right-cheek/chin shadow (stays inside isSkin!)
    vec3 skinLit = vec3(.894, .836, .802);
    vec3 skinShad = vec3(.798, .706, .676);
    float chinAO = (1. - smoothstep(.515, .576, y)) * .58;
    float bangsShadow = smoothstep(.696, .744, y) * (1. - smoothstep(.772, .815, y)) * smoothstep(.155, .205, z);
    float cheekShade = mix(smoothstep(.125, .225, x) * .34, softShade * .50, 1. - smoothstep(.130, .195, z));
    float rightTurnShade = shade * .42 * smoothstep(-.03, .11, sx);
    c = mix(skinLit, skinShad, clamp(max(cheekShade + chinAO * .78, max(bangsShadow * .74, rightTurnShade)), 0., .80));

    // Plump rosy-peach cheek blush — shifts UP & OUTWARD along puffed cheeks as mouth opens wider!
    vec2 blushCtr = mix(vec2(.154, .578), vec2(.150, .644), mShift);
    vec2 blushRad = mix(vec2(.066, .030), vec2(.071, .057), mShift);
    vec2 blushPos = (vec2(x, y) - blushCtr) / blushRad;
    float blushAmt = (squinting ? .84 : .58) * (1. - smoothstep(.16, 1.06, length(blushPos)));
    c = mix(c, vec3(.855, .635, .630), blushAmt);

    // Delicate solid coral-rose u-shaped smile when mouth is closed
    if (mouthOpen < .035 && x < .024 && y > .554 && y < .606) {
      float my = .568 + 21. * x * x;
      float md = abs(y - my);
      float mw = max(fwidth(md) * 1.15, .0016);
      float smileMask = (1. - smoothstep(.0052, .0052 + mw, md)) * (1. - smoothstep(.014, .019, x));
      c = mix(c, vec3(.625, .315, .345), smileMask * (1. - smoothstep(.0, .035, mouthOpen)));
    }

    // --- FACE-CONFORMING SDF EYES (IDLE / SIT / SHOO) ---
    if (z > .145 && !squinting) {
      float side = sign(sx);
      float parallax = side * sin(viewYaw);
      vec2 eyeCtr = vec2(.111 - .007 * parallax, .646);
      float openAmt = clamp(1. - smoothstep(.08, .92, closed), 0., 1.);
      if (openAmt < .18) {
        float bx = (x - eyeCtr.x) / .062;
        if (abs(bx) < 1.12) {
          float by = eyeCtr.y - .002 + .013 * (1. - bx * bx);
          float bd = abs(y - by);
          float aaB = max(fwidth(bd) * 1.15, .0016);
          float cap = 1. - smoothstep(.90, 1.04, abs(bx));
          c = mix(c, ink, cap * (1. - smoothstep(.0066, .0066 + aaB, bd)));
        }
      } else {
        float rx = .069 * (1. - .055 * parallax);
        float ry = .062 * mix(.22, 1., openAmt);
        vec2 q = (vec2(x, y) - eyeCtr) / vec2(rx, ry);
        float dEye = pow(pow(abs(q.x), 2.2) + pow(abs(q.y), 2.2), 1. / 2.2);
        float aaE = max(fwidth(dEye) * 1.15, .020);

        if (dEye < 1.0 + aaE * 2.) {
          // Keep eyelids anchored while both irises track in the same screen direction.
          vec2 lid = q;
          q -= vec2(.24 * side * gaze.x - .09 * parallax, .16 * gaze.y) * openAmt;
          vec3 irisBot = mix(vec3(.705, .645, .855), vec3(.795, .755, .905), (1. - smoothstep(-.76, -.10, q.y)));
          vec3 irisTop = mix(vec3(.335, .275, .475), vec3(.230, .182, .348), smoothstep(.08, .78, q.y));
          float splitY = .04 + .16 * q.x * q.x - exprMode * .14;
          float topMask = smoothstep(splitY - .045, splitY + .045, q.y);
          vec3 eyeCol = mix(irisBot, irisTop, topMask);

          float dPup = length((q - vec2(0., .08)) / vec2(.45, .34));
          eyeCol = mix(eyeCol, vec3(.25, .19, .38), .32 * (1. - smoothstep(.45, 1.0, dPup)));

          float hlShift = (sx > 0. ? -.04 : .04);
          vec2 qHl = (q - vec2(hlShift, .45)) / vec2(.43, .27);
          float dHl = length(qHl);
          float aaHl = max(fwidth(dHl) * 1.15, .045);
          eyeCol = mix(eyeCol, vec3(.935, .925, .945), 1. - smoothstep(.93, .93 + aaHl, dHl));

          q = lid;
          float innerRim = .82 - .05 * smoothstep(.1, .85, q.y);
          float rimMask = smoothstep(innerRim - aaE, innerRim + aaE, dEye);
          vec3 finalEye = mix(eyeCol, ink, rimMask);

          if (exprMode > .05) {
            float lidCut = .80 - exprMode * .14 + .05 * q.x;
            float lidDrop = smoothstep(lidCut - .04, lidCut + .04, q.y);
            float lidLine = smoothstep(lidCut - .13, lidCut - .05, q.y) * (1. - lidDrop);
            finalEye = mix(finalEye, ink, lidLine * exprMode);
            finalEye = mix(finalEye, skinLit, lidDrop * exprMode * step(dEye, .96));
          }

          float eyeAlpha = 1. - smoothstep(1.0 - aaE, 1.0 + aaE, dEye);
          c = mix(c, finalEye, eyeAlpha);
        }
      }
    }
  } else if (original.r > .48 && warm > .044 && gold > .013) {
    // Exposed neck / legs / hands skin with real under-chin & under-skirt cast shadows
    float skinBodyShad = clamp(max(shade * .82, max(headCastOnBody * .85, skirtCastOnLegs * .88)), 0., 1.);
    c = mix(vec3(.993, .907, .858), vec3(.824, .657, .622), skinBodyShad);
  } else if (original.b - original.r > .12 && original.g - original.r > .055) {
    // Blue scarf & ribbons with crisp cel terminator + head cast shadow
    float scarfShad = clamp(max(shade * .86, max(headCastOnBody * .82, (1. - smoothstep(.42, .64, texLum)) * .55)), 0., 1.);
    c = mix(vec3(.349, .772, .961), vec3(.180, .389, .711), scarfShad);
  } else if (original.r > .51 && abs(original.r - original.b) < .16) {
    // White hat crown/brim, coat/dress, flared sleeves, and stockings with bold crisp anime cel & cast shadows
    float crown = smoothstep(.74, .85, y);
    float hem = (1. - smoothstep(.20, .36, y)) * (1. - crown);
    float brimUnder = crown * (1. - smoothstep(-.24, .10, normal.y));
    float clothUnder = (1. - crown) * (1. - smoothstep(-.26, .18, normal.y));
    float clothCrease = (1. - crown) * (1. - smoothstep(.56, .88, texLum));
    vec3 paperLit = mix(vec3(.984, .981, 1.), vec3(1., .984, .934), crown);
    vec3 paperShad = vec3(.770, .818, .942);
    vec3 paperDeep = vec3(.570, .608, .805);
    float cel1 = clamp(max(shade * .92, max(headCastOnBody * .90, max(skirtCastOnLegs * .92, max(brimUnder * .94, max(clothCrease * .74, hem * .34 + softShade * .40))))), 0., 1.);
    float cel2 = clamp(max(deepShade * .74, max(brimUnder * .66, max(headCastOnBody * .58 * (softShade + .40), clothUnder * .58))), 0., .86);
    c = mix(paperLit, paperShad, cel1);
    c = mix(c, paperDeep, cel2);
  } else if (original.b > original.r + .025) {
    // Navy indigo hat band, bows, sash, and boots with clear 2-tone cel lighting
    float navyShad = clamp(max(shade * .88, max(headCastOnBody * .65, skirtCastOnLegs * .65)), 0., 1.);
    c = mix(vec3(.306, .293, .582), vec3(.145, .130, .327), navyShad);
    if (original.b < .255) c *= .88;
  } else if (original.r < .46) {
    // Dark espresso gloves, straps, and trim
    float darkShad = clamp(max(shade * .85, headCastOnBody * .55), 0., 1.);
    c = mix(vec3(.278, .212, .200), vec3(.148, .112, .112), darkShad);
  }

  // --- SLEEK GRACEFUL FILLED EYEBROWS ---
  if (!squinting && z > .155 && x > .048 && x < .170 && y > .690 && y < .755) {
    float bt = (x - .110) / .056;
    if (abs(bt) < 1.08) {
      float archIdle = .725 + .014 * (1. - bt * bt) - .003 * bt;
      float archShoo = .712 + .009 * (1. - bt * bt) + .008 * bt;
      float browY = mix(archIdle, archShoo, exprMode);
      browY -= smoothstep(.1, .9, closed) * .020;
      float bd = abs(y - browY);
      float aaBr = max(fwidth(bd) * 1.15, .0015);
      float endCap = 1. - smoothstep(.84, 1.02, abs(bt));
      float browThick = mix(.0037, .0054, exprMode) * (1. - .26 * abs(bt));
      float browMask = endCap * (1. - smoothstep(browThick, browThick + aaBr, bd));
      c = mix(c, mix(ink, ochre, .21), browMask * (face ? 1.0 : .92));
    }
  }

  outgoingLight = pow(clamp(c, vec3(0.), vec3(1.)), vec3(2.2));
`;

const chairShader = `
  vec3 original = pow(max(diffuseColor.rgb, vec3(.00001)), vec3(.454545));
  float light = dot(normal, normalize(vec3(-.66, .62, .42)));
  float shade = 1. - smoothstep(.22, .40, light);
  float deepShade = 1. - smoothstep(-.06, .16, light);
  vec3 c = mix(original * .96, original * .64, shade * .82);
  c = mix(c, original * .52, deepShade * .50);
  outgoingLight = pow(clamp(c, vec3(0.), vec3(1.)), vec3(2.2));
`;

export function inkPass(renderer, model) {
  const body = model.getObjectByName('PhoebeBody');
  const gaze = {value:new Vector2()}, viewYaw = {value:0};
  const closed = { value: 0 }, squinting = { value: false }, exprMode = { value: 0 }, mouthOpen = { value: 0 }, streamAmt = { value: 0 }, streamOut = { value: 0 }, heave = { value: 0 }, rainTime = { value: 0 }, hairEnergy = { value: 0 }, hairSway = { value: new Vector2(0, 0) }, opening = { value: new Vector3() };
  const mat = new MeshToonMaterial({ map: body.material.map, side: DoubleSide });
  mat.onBeforeCompile = s => {
    s.uniforms.closed = closed;
    s.uniforms.gaze = gaze; s.uniforms.viewYaw = viewYaw;
    s.uniforms.squinting = squinting;
    s.uniforms.exprMode = exprMode;
    s.uniforms.mouthOpen = mouthOpen;
    s.uniforms.heave = heave;
    s.uniforms.hairTime = rainTime;
    s.uniforms.hairEnergy = hairEnergy;
    s.uniforms.hairSway = hairSway;
    s.uniforms.opening = opening;
    s.vertexShader = 'uniform float mouthOpen; uniform float heave; uniform float hairTime; uniform float hairEnergy; uniform vec2 hairSway; varying vec3 bindPoint; varying vec3 sculpt;\n' +
      s.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + bodyVertexDeform)
        .replace('#include <morphtarget_vertex>', 'sculpt = transformed;\n#include <morphtarget_vertex>');
    s.fragmentShader = 'uniform vec2 gaze; uniform float viewYaw; uniform float closed; uniform bool squinting; uniform float exprMode; uniform float mouthOpen; uniform float heave; uniform vec3 opening; varying vec3 bindPoint; varying vec3 sculpt;\n' +
      s.fragmentShader.replace('#include <opaque_fragment>', bodyShader + '\n#include <opaque_fragment>');
  };
  body.material = mat;

  const chair = model.getObjectByName('Chair');
  if (chair && chair.material) {
    const cMat = new MeshToonMaterial({ vertexColors: true, side: DoubleSide });
    cMat.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', chairShader + '\n#include <opaque_fragment>');
    };
    chair.material = cMat;
  }

  // The lip and bowl are drawn AFTER edge detection, sharing the restored
  // body depth with the moving stream. Only actual geometry can occlude it.
  const mouth = model.getObjectByName('OpenMouth');
  mouth.layers.set(1);
  mouth.material = new ShaderMaterial({
    vertexColors: true, side: DoubleSide, depthTest: true, depthWrite: true,
    uniforms: { flow: streamAmt, tailOut: streamOut },
    vertexShader: `
      uniform float flow, tailOut;
      varying vec3 tint;
      void main() {
        vec3 p = position;
        tint = color;
        if (color.g > .12) {
          float pull = smoothstep(.04,.58,flow) * (1. - .65 * smoothstep(.25,.92,tailOut));
          p.y -= .018 * pull;
          p.z -= .068 * pull;
          tint *= .82 + .18 * smoothstep(-.076,-.034,position.y);
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main() {
        gl_FragColor = vec4(pow(tint,vec3(1./2.2)),1.);
      }`
  });

  const spectrum = model.getObjectByName('Spectrum');
  if (spectrum) {
    // Each UV row is a closed elliptical ring. Its centroid is the spine
    // of the stream, including the part hidden inside the throat.
    const {position,uv}=spectrum.geometry.attributes;
    const rows=new Map(), axis=new Float32Array(position.count*3);
    for(let j=0;j<position.count;j++){
      const u=uv.getX(j),row=rows.get(u) || [0,0,0,0];
      row[0]+=position.getX(j);row[1]+=position.getY(j);row[2]+=position.getZ(j);row[3]++;
      rows.set(u,row);
    }
    for(let j=0;j<position.count;j++){
      const row=rows.get(uv.getX(j));
      for(let k=0;k<3;k++) axis[j*3+k]=row[k]/row[3];
    }
    spectrum.geometry.setAttribute('axis',new BufferAttribute(axis,3));
    const specMat = new ShaderMaterial({
      uniforms: { uTime: rainTime, flow: streamAmt, tailOut: streamOut, heave },
      transparent: true, depthTest: true, depthWrite: true,
      vertexShader: `
        varying vec2 field;
        varying float height;
        varying float tip;
        varying float back;
        uniform float uTime, flow, tailOut, heave;
        attribute vec3 axis;
        void main() {
          field = uv;
          // Forward eruption cap (front) + forward pinch-off exit (tailCut): stream NEVER gets sucked back into throat!
          float front=.024+1.08*pow(flow,.62);
          float tailCut=-.08+1.06*pow(tailOut,.84);
          tip=front-uv.x;
          back=uv.x-tailCut;
          float q=clamp(1.-tip/.095,0.,1.);
          float qb=tailOut>.001 ? clamp(1.-back/.11,0.,1.) : 0.;
          float radius=sqrt(max(0.,1.-q*q)*max(0.,1.-qb*qb)*smoothstep(0.,.17,flow));
          vec3 p=axis+(position-axis)*radius;
          float amp=smoothstep(.24,.70,uv.x)*flow;
          p.y*=1.+.036*heave;
          p.y+=amp*(.009*sin(uv.x*20.-uTime*11.)+.004*sin(uv.x*30.-uTime*14.+uv.y*2.));
          height=p.z;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader: `
        uniform float uTime, flow, tailOut;
        varying vec2 field;
        varying float height;
        varying float tip;
        varying float back;
        void main() {
          float u=field.x, v=field.y;
          // Distances follow the sweep, including the back of the cross-section.
          // Interpolate the bands in display space to avoid muddy fringes.
          float feather=max(.023,.64*fwidth(v));
          vec3 c=vec3(.933,.287,.188);
          c=mix(c,vec3(.969,.581,.115),smoothstep(.142-feather,.142+feather,v));
          c=mix(c,vec3(.968,.797,.116),smoothstep(.301-feather,.301+feather,v));
          c=mix(c,vec3(.227,.717,.241),smoothstep(.476-feather,.476+feather,v));
          c=mix(c,vec3(.119,.534,.878),smoothstep(.637-feather,.637+feather,v));
          c=mix(c,vec3(.205,.214,.657),smoothstep(.789-feather,.789+feather,v));
          c=mix(c,vec3(.580,.281,.790),smoothstep(.864-feather,.864+feather,v));
          float bounce=.965+.035*sin(u*26.-uTime*14.+v*1.5);
          float throat=mix(.54,1.,smoothstep(-.125,.050,height));
          float backAlpha=tailOut>.001 ? smoothstep(.002,.038,back) : 1.;
          float alpha=(1.-smoothstep(.649,.788,u))*smoothstep(.002,.027,tip)*backAlpha*smoothstep(.012,.044,flow);
          if(alpha<.004)discard;
          gl_FragColor=vec4(c*throat*bounce,alpha);
        }`
    });
    spectrum.layers.set(1);
    spectrum.material = specMat;
    spectrum.renderOrder = 2;
  }

  // Soft dreamy translucent bokeh droplets on Glint0..4 (matching original GIF's pale-blue & warm-ivory bubbles!)
  for (let k = 0; k < 5; k++) {
    const gl = model.getObjectByName('Glint' + k);
    if (!gl) continue;
    const isBlueBubble = k % 2 === 1;
    const gMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: {
        uCol: { value: isBlueBubble ? [0.68, 0.85, 0.98] : [0.95, 0.94, 0.90] }
      },
      vertexShader: `
        varying vec3 vNorm;
        void main() {
          vNorm = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uCol;
        varying vec3 vNorm;
        void main() {
          float fres = clamp(abs(vNorm.z), 0., 1.);
          float a = pow(smoothstep(.08, .96, fres), 1.65) * .68;
          if (a < .015) discard;
          gl_FragColor = vec4(uCol, a);
        }`
    });
    gl.layers.set(1);
    gl.material = gMat;
    gl.renderOrder = 3;
  }

  const { width: w, height: h } = renderer.domElement;
  const rt = new WebGLRenderTarget(w, h, { depthBuffer: true, samples: 4 });
  rt.depthTexture = new DepthTexture(w, h, UnsignedIntType);
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = NearestFilter;
  const pass = new Scene(), cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const head=model.getObjectByName('Head');
  const clipToHead={value:new Matrix4()};
  const lamp={value:new Vector4(0,0,0,0)};
  const shader = new ShaderMaterial({
    uniforms: {
      clipToHead, lamp, squinting, mouthOpen, heave,
      paint: { value: rt.texture },
      depthMap: { value: rt.depthTexture },
      unit: { value: new Vector2(1 / 2.16, 1 / 1.44) }
    },
    depthWrite: true, depthTest: true, transparent: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: strokes + `
    uniform mat4 clipToHead;
    uniform vec4 lamp;
    uniform bool squinting;
    uniform float mouthOpen,heave;
    varying vec2 vUv;
    uniform sampler2D paint, depthMap;
    uniform vec2 unit;
    const vec3 ink = vec3(.156, .118, .205);
    const vec3 ochre = vec3(.672, .501, .314);

    float Z(vec2 uv) { return texture2D(depthMap, uv).r * 11.95; }
    vec3 rgb(vec4 c) { return pow(max(vec3(0.), c.rgb / max(c.a, .001)), vec3(.454545)); }

    bool isBlonde(vec3 c) {
      return c.r > .56 && c.g > .44 && (c.g - c.b) > .094 && (c.r - c.g) < .22;
    }
    bool isSkin(vec3 c) {
      return c.r > .82 && c.g > .56 && (c.r - c.b) > .063 && (c.r - c.b) < .45 && (c.g - c.b) < .084;
    }
    bool isClipOrBlue(vec3 c) {
      return (c.b > .62 && c.r < .44 && c.g > .44) || (c.r < .24 && c.g < .20 && c.b > .16 && c.b < .28);
    }

    void main() {
      vec4 center = texture2D(paint, vUv);
      float d = Z(vUv);
      vec3 color = rgb(center);
      bool cBlonde = isBlonde(color);
      bool cSkin = isSkin(color);

      float outside = 0.;
      float halo = 0.;
      float darkLine = 0.;
      float ochreLine = 0.;
      float edgeLine = 0.;
      float rimCoverage = 0.;

      // Empty pixels only need the two silhouette taps. The very thin outer
      // ivory edge holds the navy line against dark wallpaper without a box.
      for (int i = 0; i < 12; i++) {
        float theta = float(i) * .52359878;
        vec2 dir = vec2(cos(theta), sin(theta)) * unit;

        vec2 uOut = vUv + dir * .0145;
        vec4 rOut = texture2D(paint, uOut);
        if (rOut.a > .08) outside = max(outside, rOut.a);

        if (center.a < .995) {
          halo = max(halo, texture2D(paint,vUv+dir*.0228).a);
          outside = max(outside, texture2D(paint,vUv+dir*.0073).a);
          if (center.a < .01) continue;
        }

        vec2 off = dir * .0071;
        float d1 = Z(vUv + off), d2 = Z(vUv - off);
        float gap = d - d1;
        float jump = max(0., gap - max(0., d2 - d) * .66);

        if (jump > .007) {
          vec4 nb = texture2D(paint, vUv + off);
          vec3 nbCol = rgb(nb);
          if (isSkin(nbCol)) rimCoverage += smoothstep(.016,.042,gap)/12.;
          if (isBlonde(nbCol) && (cSkin || cBlonde)) {
            // A shallower blonde sample belongs to the fringe, not the jaw.
          } else if (cSkin && length(nbCol) < .32 && d1 > 3.65 && gap < .065) {
            // Prevent eyebrow/squint edge on bangs from casting stray dark depth tails onto forehead skin
          } else {
            darkLine = max(darkLine, smoothstep(.024, .052, jump));
          }
        }

        if (cBlonde) {
          vec4 hcNb = texture2D(paint, vUv + dir * .0078);
          if (hcNb.a > .5 && isClipOrBlue(rgb(hcNb)) && vUv.y > .55) {
            edgeLine = max(edgeLine, 1.0);
          }
        }

        vec2 uNext = vUv + dir * .0054;
        vec4 next = texture2D(paint, uNext);
        if (next.a > .5) {
          vec3 tone = rgb(next);
          {
            if (cBlonde && isSkin(tone)) {
              // Count a coherent skin boundary, rejecting single-sample flecks.
              ochreLine+=1./12.;
            } else if (cSkin && isBlonde(tone)) {
              // Only the nearer hair side gets the warm line.
            } else if (!cSkin && !isSkin(tone) && !(cBlonde && isBlonde(tone))) {
              float lc = length(color), lt = length(tone);
              float cd = length(color - tone);
              if (!(lc < .44 && lt < .54) && lc < lt + .05) {
                edgeLine = max(edgeLine, smoothstep(.42, .68, cd));
              }
            }
          }
        }
      }

      float outAlpha = smoothstep(.10, .58, outside);
      float alpha = max(max(center.a, outAlpha),.84*smoothstep(.12,.85,halo));
      if (alpha < .004) discard;
      if (center.a < .01) {
        vec3 line = mix(vec3(1.,.954,.848),ink,smoothstep(.03,.98,outAlpha));
        gl_FragDepth=texture2D(depthMap,vUv).r;
        gl_FragColor=vec4(line*alpha,alpha);
        return;
      }

      vec3 c = mix(ink, color, smoothstep(.28, .92, center.a));
      c = mix(c, ochre, smoothstep(.085,.345,ochreLine)*.79*(1.-darkLine));
      float finalDark = max(darkLine*.89, edgeLine * .76);
      if (squinting && cBlonde && rimCoverage > 0.) {
        finalDark=max(finalDark,smoothstep(.015,.120,rimCoverage));
      }
      // Reconstruct the actual visible point relative to the animated head.
      // Mask depth-ink discontinuities between the overlapping old eyelids,
      // fringe and skin. Never suppress the contour on the neck behind them.
      vec3 hp=(clipToHead*vec4(vUv*2.-1.,d*(2./11.95)-1.,1.)).xyz+vec3(0.,.529,.023);
      float ax=abs(hp.x);
      float portrait=smoothstep(.120,.160,hp.z)*(1.-smoothstep(.212,.249,ax))
                   *smoothstep(.513,.571,hp.y)*(1.-smoothstep(.790,.827,hp.y));
      if(!squinting) portrait*=smoothstep(.650,.687,hp.y);
      else portrait*=smoothstep(.495,.565,hp.y);
      finalDark*=1.-portrait;
      // The prop and the lit patch share projected joints. Keep the iris,
      // lashes and ink untouched as the star passes the brim of the hat.
      if(lamp.z>.001){
        vec2 local=(vUv-.5)*vec2(103.,-103.)/unit;
        vec2 delta=(local-lamp.xy)/vec2(29.,26.);
        float falloff=exp2(-1.72*dot(delta,delta));
        float eyeMask=smoothstep(.105,.14,hp.z)*(1.-smoothstep(.058,.087,abs(hp.y-.647)))
                    *(1.-smoothstep(.179,.213,ax));
        vec3 tint=mix(vec3(1.,.58,.16),vec3(.27,.81,1.),lamp.w);
        float amount=lamp.z*falloff*(1.-eyeMask)*smoothstep(.12,.47,length(c));
        c+=amount*tint*(1.-.66*c);
      }
      c=mix(c,ink,finalDark);

      if(squinting) {
        // Project along the orthographic ray onto each cheek's tangent plane.
        // Eyelash and eyelid submeshes consequently share an unbroken stroke.
        vec3 rd=normalize(clipToHead[2].xyz);
        float side=hp.x<0.?-1.:1.;
        vec3 normal=vec3(.21*side,.025,1.);
        float denom=dot(normal,rd);
        float t=dot(normal,vec3(side*.131,.701,.232)-hp)/min(denom,-.20);
        vec2 p=(hp+t*rd).xy;
        p.x*=side;
        float m=smoothstep(.05,.95,mouthOpen);
        float lean=.5+.5*side;
        float lift=.008*lean*m;
        vec2 apex=vec2(.071+.009*m,.675+.054*m+.002*heave+lift);
        vec2 topEnd=vec2(.160+.020*m,.693+.050*m+.002*heave+lift);
        vec2 botEnd=vec2(.159+.008*m,.642+.048*m-.001*heave+lift);
        float dChev=min(sdSegment(p,apex,topEnd),sdSegment(p,apex,botEnd));
        vec2 a=vec2(.121+.017*m,.617+.050*m+.002*heave),b=a-vec2(.0105,.024);
        vec2 dH=vec2(.0175,0.);
        float hDist=min(sdSegment(p,a,b),min(sdSegment(p-dH,a,b),sdSegment(p-2.*dH,a,b)));
        float visibility=smoothstep(.115,.151,hp.z)*smoothstep(.50,.581,hp.y)
                       *(1.-smoothstep(.776,.820,hp.y))*smoothstep(.18,.32,-denom);
        float aa=2.16/float(textureSize(paint,0).x);
        c=mix(c,vec3(.76,.435,.426),.64*visibility*fillAA(hDist-.0038,aa));
        c=mix(c,ink,visibility*fillAA(dChev-.0072,aa));
      }


      gl_FragDepth = texture2D(depthMap, vUv).r;
      gl_FragColor = vec4(c * alpha, alpha);
    }`
  });

  const quad = new Mesh(new PlaneGeometry(2, 2), shader);
  quad.frustumCulled = false;
  pass.add(quad);

  const crush = model.getObjectByName('Squint');
  return {
    draw(scene, camera, opts = {}) {
      gaze.value.set(opts.gaze?.x ?? 0, opts.gaze?.y ?? 0);
      viewYaw.value = opts.yaw ?? 0;
      closed.value=opts.blink??0;
      // Never let a fading or interrupted clip carry the squint into another action.
      squinting.value=opts.clip==="Rainbow" && !!crush && crush.scale.x>.30;
      exprMode.value=opts.expr??0;
      mouthOpen.value = mouth ? mouth.scale.x : 0;
      streamAmt.value = spectrum ? spectrum.scale.x : 0;
      streamOut.value = spectrum ? spectrum.scale.z : 0;
      heave.value = opts.heave ?? 0;
      rainTime.value = opts.time ?? 0;
      hairEnergy.value = opts.hairEnergy ?? 0;
      hairSway.value.set(opts.hairSwayX ?? 0, opts.hairSwayY ?? 0);
      opening.value.set(.529 + mouth.position.y, .102 * mouth.scale.x, .102 * mouth.scale.y);
      mouth.visible = mouthOpen.value > .035;
      if (spectrum) spectrum.visible = streamAmt.value > .002 && streamOut.value < .995;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      // matrixWorld is current after the skinned pass. Project once here,
      // before the outline and the external foreground use the same pose.
      opts.project?.();
      const source=opts.light?.(opts.clip,opts.time,opts.hit,opts.anchors);
      if(source)lamp.value.set(source.x,source.y,source.power,source.cool?1:0);
      else lamp.value.z=0;
      clipToHead.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(head.matrixWorld).invert();
      renderer.setRenderTarget(null);
      renderer.render(pass, cam);
      // The quad restores body depth. Effects never enter the ink sampler.
      if (mouth.visible) {
        const mask = camera.layers.mask, clear = renderer.autoClear;
        const oldScale=spectrum.scale.clone();
        try {
          spectrum.scale.setScalar(1);
          camera.layers.set(1);
          renderer.autoClear = false;
          renderer.render(scene, camera);
        } finally { spectrum.scale.copy(oldScale); camera.layers.mask = mask; renderer.autoClear = clear; }
      }
    },
    dispose() { rt.dispose(); quad.geometry.dispose(); shader.dispose(); }
  };
}
