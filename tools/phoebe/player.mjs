import {AnimationMixer, Scene, OrthographicCamera, WebGLRenderer, HemisphereLight, DirectionalLight, LoopOnce, SRGBColorSpace, NoToneMapping, Quaternion, Vector3} from 'three';
import {inkPass} from './ink.mjs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const base = document.currentScript.src;

function loadModel() {
  return new Promise((ok, fail) => {
    const request = new XMLHttpRequest();
    request.open('GET', new URL('phoebe.glb', base).href);
    request.responseType = 'arraybuffer';
    request.onerror = () => fail(Error('Failed to read phoebe.glb'));
    request.onload = () => {
      if (!request.response || request.response.byteLength < 28) return fail(Error('Invalid Phoebe asset'));
      new GLTFLoader().parse(request.response, '', ok, fail);
    };
    request.send();
  });
}

export async function create(resolution = 248) {
  const gltf = await loadModel(), scene = new Scene(), model = gltf.scene;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true });
  renderer.setPixelRatio(1.5);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.setSize(Math.round(resolution * 2.16), Math.round(resolution * 1.44), false);

  const camera = new OrthographicCamera(-1.08, 1.08, .72, -.72, .05, 12);
  const sky = new HemisphereLight(0xffffff, 0xf6eeff, 1.35);
  const key = new DirectionalLight(0xfffaf2, .65);
  const rim = new DirectionalLight(0xeef2ff, .30);
  key.position.set(-2, 4, 4);
  rim.position.set(2, 2, -3);
  scene.add(model, sky, key, rim);

  model.traverse(o => { if (o.isMesh) { o.frustumCulled = false; } });
  const ink=inkPass(renderer,model);

  // Squint drives the procedural eyelids. OpenMouth is the actual lit bowl.
  const squintNode = model.getObjectByName('Squint');
  if (squintNode) squintNode.visible = false;

  const mixer = new AnimationMixer(model);
  const acts = Object.fromEntries(gltf.animations.map(clip => {
    const a = mixer.clipAction(clip);
    a.play(); a.paused = true; a.clampWhenFinished = true; a.setLoop(LoopOnce, 1); a.setEffectiveWeight(0);
    return [clip.name, a];
  }));

  const body = model.getObjectByName('PhoebeBody');
  const head = model.getObjectByName('Head');
  const spine = model.getObjectByName('Spine');
  const cape = model.getObjectByName('Cape');
  const arms = [model.getObjectByName('Arm_R'), model.getObjectByName('Arm_L')];
  const hairs = [model.getObjectByName('Hair_R'), model.getObjectByName('Hair_L')];
  const hairTips = [model.getObjectByName('HairTips_R'), model.getObjectByName('HairTips_L')];

  const elbows = ['Elbow_R','Elbow_L'].map(n=>model.getObjectByName(n));
  const wrists = ['Hand_R','Hand_L'].map(n=>model.getObjectByName(n));
  const pelvis=model.getObjectByName('Pelvis');
  const legs=['_R','_L'].map((suffix,i)=>{
    const bone=name=>model.getObjectByName(name+suffix);
    return {thigh:bone('Thigh'),knee:bone('Knee'),boot:bone('Boot'),side:2*i-1,
      hip:new Vector3(),ankle:new Vector3(),sole:{}};
  });
  const joints = [head, spine, cape, ...arms, ...elbows, ...wrists, ...hairs, ...hairTips,
    ...legs.flatMap(({thigh,knee,boot})=>[thigh,knee,boot])].filter(Boolean);
  const armNodes=[...arms,...elbows,...wrists];
  const savedPosition=armNodes.map(()=>new Vector3());
  const savedRotation=joints.map(()=>new Quaternion());
  const savedScale=new Vector3();
  // Cache the last displayed rig (not a bitmap). Only blend when changing
  // clips or interrupting an action. All mixer-owned locals are restored
  // after rendering so a partial transition never contaminates the next pose.
  const rig=body.skeleton.bones;
  const rigPose=()=>rig.map(()=>({p:new Vector3(),q:new Quaternion()}));
  const prior=rigPose(),startPose=rigPose(),targetPose=rigPose();
  const copyRig=out=>{for(let i=0;i<rig.length;i++){
    out[i].p.copy(rig[i].position);out[i].q.copy(rig[i].quaternion);
  }};
  let displayed,fadeStart=-1,fadeDuration=0;
  function transition(name,t,hit){
    const clock=hit?.clock;
    if(!Number.isFinite(clock)){displayed=null;fadeDuration=0;return false}
    const step=displayed?clock-displayed.clock:Infinity;
    const recent=step>=0&&step<.235&&displayed?.owner===hit.actor;
    if(!recent)fadeDuration=0;
    else if(displayed.name!==name||name!=='Idle'&&t<.12&&displayed.t>.25&&!hit.exiting){
      for(let k=0;k<rig.length;k++){
        startPose[k].p.copy(prior[k].p);startPose[k].q.copy(prior[k].q);
      }
      fadeStart=clock-Math.min(.018,step);
      fadeDuration=hit.amount>0||hit.exiting?.095:hit.calm?.075:.158;
    }
    displayed={name,clock,t,owner:hit.actor};
    const blend=fadeDuration>0&&clock-fadeStart<fadeDuration;
    if(blend){
      let f=clamp((clock-fadeStart)/fadeDuration,0,1);
      f=f*f*(3-2*f);
      copyRig(targetPose);
      for(let i=0;i<rig.length;i++){
        rig[i].position.lerpVectors(startPose[i].p,targetPose[i].p,f);
        rig[i].quaternion.slerpQuaternions(startPose[i].q,targetPose[i].q,f);
      }
    }
    copyRig(prior);
    return blend;
  }
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const temp=new Vector3();
  const anchors={left:{},right:{},clip:{},brim:{},mouth:{},eyeLeft:{},eyeRight:{},feet:legs.map(leg=>leg.sole)};
  const axisX=new Vector3(1,0,0),axisZ=new Vector3(0,0,1);
  const bendQ=new Quaternion(),rollQ=new Quaternion(),turnQ=new Quaternion();
  // Preserve the authored swing of the dress and arms. The boot's stance
  // is solved in the root frame so it has a constant backward velocity
  // even while the hips turn. Two fixed bone lengths set the knee angle.
  function walkLegs(cycle,weight){
    const a=.099,b=Math.hypot(.071,.001),offset=Math.atan2(.001,.071);
    let height=pelvis.position.y-weight*(.001+.031*Math.sin(cycle*Math.PI*2)**2);
    for(const leg of legs){
      const {side,hip,ankle,thigh}=leg;
      const u=(cycle+(side<0?.25:.75))%1,stance=.545;
      const q=clamp((u-stance)/(1-stance),0,1),arc=16*q*q*(1-q)*(1-q);
      const forward=stance*.5-u+q*q*q*(10+q*(6*q-15));
      leg.pitch=(.37-.64*q)*arc*weight;
      hip.copy(thigh.position).applyQuaternion(pelvis.quaternion);
      ankle.set(.074*side-pelvis.position.x,
        .062+arc*(.055+.011*(1-q))*weight,.026+.252*forward*weight-pelvis.position.z);
      const dx=ankle.x-hip.x,dz=ankle.z-hip.z;
      height=Math.min(height,ankle.y-hip.y+Math.sqrt(Math.max(0,(a+b)**2-dx*dx-dz*dz)));
    }
    const blend=clamp(weight/.44,0,1),f=blend*blend*(3-2*blend);
    pelvis.position.y+=(height-pelvis.position.y)*f;
    for(const {thigh,knee,boot,hip,ankle,pitch} of legs){
      const dx=ankle.x-hip.x,dy=hip.y+height-ankle.y,dz=ankle.z-hip.z;
      const down=Math.hypot(dx,dy),dist=Math.hypot(down,dz);
      const lift=-Math.atan2(dz,down)-Math.acos(clamp((dist*dist+a*a-b*b)/(2*a*dist),-1,1));
      const bend=Math.acos(clamp((dist*dist-a*a-b*b)/(2*a*b),-1,1))+offset;
      rollQ.setFromAxisAngle(axisZ,Math.atan2(dx,dy));
      bendQ.setFromAxisAngle(axisX,lift);
      thigh.quaternion.slerp(turnQ.copy(pelvis.quaternion).invert().multiply(rollQ).multiply(bendQ),f);
      knee.quaternion.slerp(turnQ.setFromAxisAngle(axisX,bend),f);
      turnQ.copy(rollQ).multiply(bendQ).multiply(knee.quaternion).invert();
      boot.quaternion.slerp(turnQ.multiply(bendQ.setFromAxisAngle(axisX,pitch)),f);
    }
  }
  // Project the live joints after skinning. The pointer layer and the model
  // share an orthographic canvas, so the anchors remain valid at every DPI.
  function project(out,node,x,y,z){
    temp.set(x,y,z).applyMatrix4(node.matrixWorld).project(camera);
    out.x=temp.x*1.08;out.y=-temp.y*.72;
  }
  function trackHands() {
    for(let i=0;i<2;i++){
      const sign=2*i-1;
      project(i?anchors.right:anchors.left,wrists[i],sign*.024,-.030,.003);
    }
    project(anchors.clip,head,.194,.289,.146);
    project(anchors.brim,head,.0,.391,.19);
    project(anchors.mouth,head,0,.043,.234);
    project(anchors.eyeLeft,head,-.110,.138,.207);
    project(anchors.eyeRight,head,.110,.138,.207);
    for(const {boot,sole} of legs){
      temp.set(0,-.062,.004).applyMatrix4(boot.matrixWorld);
      sole.pressure=clamp(1-temp.y/.058,0,1);
      temp.y=0;temp.project(camera);
      sole.x=temp.x*1.08;sole.y=-temp.y*.72;
    }
  }
  // Build rotations from the original arm axes. Both the local translations
  // and the child rotations must be relative to their moving parents.
  const turn=(a,b)=>new Quaternion().setFromUnitVectors(a.clone().normalize(),b.clone().normalize());
  function armPose(sign,pair) {
    const v=(x,y,z)=>new Vector3(sign*x,y,z);
    const a=pair?v(.106,.045,.032):v(.121,.046,.010);
    const e=pair?v(.153,-.051,.097):v(.231,.012,.056);
    const b=pair?v(.072,-.023,.194):v(.301,.083,.115);
    const elbowAxis=v(.078,-.092,-.001),handAxis=v(.057,-.076,.006);
    const shoulder=turn(elbowAxis,e.clone().sub(a));
    const forearm=turn(handAxis.clone().applyQuaternion(shoulder),b.clone().sub(e)).multiply(shoulder);
    const palm=pair?v(-.86,.30,.40):v(.63,.76,.24);
    const wrist=turn(handAxis.clone().applyQuaternion(forearm),palm).multiply(forearm);
    const local=(p,parent)=>p.applyQuaternion(parent.clone().invert());
    return {points:[a,local(e.clone().sub(a),shoulder),local(b.clone().sub(e),forearm)],
      rotations:[shoulder,shoulder.clone().invert().multiply(forearm),forearm.clone().invert().multiply(wrist)]};
  }
  const handPoses=[-1,1].map(sign=>[armPose(sign,false),armPose(sign,true)]);
  const blendPoint=new Vector3(),blendQ=new Quaternion();
  function reachHand(i,hit) {
    const sign=2*i-1, pair=hit.pair||0;
    const strength=hit.amount*(hit.side===sign?1:pair);
    if(strength<.0001)return;
    const [touch,catchPose]=handPoses[i];
    for(let k=0;k<3;k++){
      const bone=armNodes[2*k+i];
      bone.position.lerp(blendPoint.lerpVectors(touch.points[k],catchPose.points[k],pair),strength);
      bone.quaternion.slerp(blendQ.slerpQuaternions(touch.rotations[k],catchPose.rotations[k],pair),strength);
    }
    const oscillate=hit.drag ? .04*Math.sin(hit.age*.013) : .23*Math.sin(Math.min(hit.age,380)*.024);
    wrists[i].rotateZ(sign*oscillate*strength*(1-.65*pair));
    arms[i].rotateX(strength*clamp(((hit.aimY??8)-(pair?16:5))*.009,-.16,.16));
  }

  // Real-time 2nd-order damped spring hair physics (cursor inertia, walk hops, typing taps & rainbow blast!)
  const spring = {
    init: false, lastName: '', lastT: 0, lastYaw: 0, lastPitch: .105, lastWalk: 0,
    x: 0, vx: 0, y: 0, vy: 0,
    tx: 0, vtx: 0, ty: 0, vty: 0
  };
  function stepHairPhysics(name, t, yaw, pitch, walk, hit, blast, heave) {
    // Wall time keeps the spring continuous across clip wraps and reversed exits.
    const clock=hit?.clock??t;
    let dt = clock - spring.lastT;
    if (!spring.init || dt < 0 || dt > .22 || hit?.actor!==spring.owner || (hit?.clock==null && name!==spring.lastName)) {
      spring.owner=hit?.actor;
      spring.init = true; spring.lastName = name; spring.lastT = clock;
      spring.lastYaw = yaw; spring.lastPitch = pitch; spring.lastWalk = walk;
      spring.x = spring.vx = spring.y = spring.vy = 0;
      spring.tx = spring.vtx = spring.ty = spring.vty = 0;
      return;
    }
    if (dt < .0005) return;
    // Convert per-frame input deltas to the same physical impulse at every
    // refresh rate. A slow frame advances the hair and its tips in substeps.
    const rate=.02/dt;
    const dyaw = (yaw - spring.lastYaw)*rate;
    const dpitch = (pitch - spring.lastPitch)*rate;
    const dwalk = (walk - spring.lastWalk)*rate;
    spring.lastT = clock; spring.lastName=name; spring.lastYaw = yaw; spring.lastPitch = pitch; spring.lastWalk = walk;

    const tapKick = hit ? (hit.tap * .95 + hit.amount * .7 * (hit.side || 1)) : 0;
    const forceX = -dyaw * 26.0 + tapKick * 1.9 + blast * Math.sin(t * 17.0) * 1.6 - (hit?.lean||0)*4.4;
    const forceY = dpitch * 16.0 + Math.abs(dwalk) * 10.5 + (hit ? hit.tap * 1.6 : 0) + heave * 1.8 + (hit?.bob||0)*3;

    const n=Math.ceil(dt*120);
    for(let i=0;i<n;i++)advanceHair(dt/n,forceX,forceY);
  }
  function advanceHair(dt,forceX,forceY){
    const ax = forceX - 78.0 * spring.x - 8.0 * spring.vx;
    const ay = forceY - 72.0 * spring.y - 7.8 * spring.vy;
    spring.vx += ax * dt; spring.x = Math.max(-.68, Math.min(.68, spring.x + spring.vx * dt));
    spring.vy += ay * dt; spring.y = Math.max(-.58, Math.min(.58, spring.y + spring.vy * dt));

    const atx = (spring.x - spring.tx) * 52.0 - 5.8 * spring.vtx + forceX * .38;
    const aty = (spring.y - spring.ty) * 48.0 - 5.6 * spring.vty + forceY * .38;
    spring.vtx += atx * dt; spring.tx = Math.max(-.90, Math.min(.90, spring.tx + spring.vtx * dt));
    spring.vty += aty * dt; spring.ty = Math.max(-.78, Math.min(.78, spring.ty + spring.vty * dt));
  }
  function sample(name, t, yaw = 0, pitch = .105, walk = 0, phase = 0, hit = null, light = null) {
    yaw = Math.max(-.86, Math.min(.86, yaw));
    for (let key in acts) {
      const a = acts[key];
      a.time = key === name ? t : key === 'Walk' ? phase : 0;
      a.setEffectiveWeight(key === name ? (name === 'Idle' ? 1 - walk : 1) : key === 'Walk' && name === 'Idle' ? walk : 0);
    }
    mixer.update(0);

    // Read blink animation weight from the rigged Blink track, then keep mesh un-pinched so SDF eyes stay crystal-clean!
    const blink = body?.morphTargetInfluences?.[0] ?? 0;
    // The player sculpts the jaw and cuts the aperture at fragment precision.
    // The fallback glTF morph is for viewers without the custom material.
    if (body?.morphTargetInfluences) body.morphTargetInfluences.fill(0);

    // Expression reactivity & rhythmic rainbow heave + subtle volume-preserving head squash-stretch
    let expr = 0, heave = 0, blast = 0;
    const s = v => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };
    const env = (a, b, c, d) => s((t - a) / (b - a)) * (1 - s((t - c) / (d - c)));
    if (name === 'Shoo') {
      expr = env(.08, .44, 2.65, 3.10);
    }
    savedScale.copy(head.scale);
    if (name === 'Rainbow') {
      const pre = env(.04, .34, .44, .66);
      blast = env(.44, .68, 2.48, 3.04);
      const activeJet = blast * (1 - s((t - 2.44) / .24));
      const kick = env(.46, .64, .64, 1.00);
      const recover = env(2.74, 3.00, 3.02, 3.38);
      heave = activeJet * (.68 * Math.sin((t - .54) * 11.2) + .32 * Math.sin((t - .54) * 22.4));
      const shiver = activeJet * Math.sin(t * 32.0);
      // Expressive anime squash-stretch: gag crouch squash -> eruption vertical stretch overshoot -> rhythmic retch pulse -> sigh squash!
      const sy = 1 - .052 * pre + .038 * blast + .026 * kick + .022 * heave + .007 * shiver - .022 * recover;
      const sx = 1 + .038 * pre - .020 * blast - .014 * kick - .012 * heave + .016 * recover;
      head.scale.set(sx, sy, 1 + .014 * blast);
    }

    stepHairPhysics(name, t, yaw, pitch, walk, hit, blast, heave);

    const x = .0085, y = .57;
    camera.position.set(x - 4 * Math.sin(yaw) * Math.cos(pitch), y + 4 * Math.sin(pitch), 4 * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(x, y, 0);

    for(let k=0;k<armNodes.length;k++)savedPosition[k].copy(armNodes[k].position);
    for(let k=0;k<joints.length;k++)savedRotation[k].copy(joints[k].quaternion);
    const pelvisHeight=pelvis.position.y;
    if(name==='Walk'||name==='Idle'&&walk>.001)walkLegs((name==='Walk'?t:phase)/.8,name==='Walk'?1:walk);
    const pat=hit?.pat||0,lean=hit?.lean||0;
    const eyeX=hit?.gaze?.x||0,eyeY=hit?.gaze?.y||0;
    if(hit&&(name==='Idle'||name==='Sit')){
      const freedom=1-(hit.amount||0)*.72;
      head.rotateY(eyeX*.113*freedom);
      head.rotateX(-eyeY*.057*freedom);
      head.rotateZ(.026*eyeX*freedom);
      if(name==='Sit'){
        head.rotateX(pat*.135);
        head.rotateZ(pat*(.097+(hit.strokeX||0)*.080));
        spine.rotateX(pat*.052);
      }
    }
    if (hit && (name === 'Idle'||name==='Sit'&&hit.exiting&&hit.amount>0)) {
      head.rotateY(hit.lead*.53);
      head.rotateX(.055*hit.amount+.063*hit.load-.043*(hit.bob||0));
      head.rotateZ(-.112*hit.side*hit.amount*(1-.72*hit.pair)+.042*lean);
      spine.rotateX(.068*hit.tap-.042*hit.load);
      spine.rotateZ(-.086*lean);
      for(let i=0;i<2;i++)reachHand(i,hit);
    }
    // Apply coupled live spring swing onto Hair, HairTips, and Cape!
    for (let i = 0; i < 2; i++) {
      const sgn = i * 2 - 1;
      if (hairs[i]) {
        hairs[i].rotateZ(spring.x * .44 + sgn * Math.abs(spring.y) * .18);
        hairs[i].rotateX(Math.abs(spring.x) * .22 + spring.y * .30);
      }
      if (hairTips[i]) {
        hairTips[i].rotateZ(spring.tx * .62 + sgn * Math.abs(spring.ty) * .24);
        hairTips[i].rotateX(Math.abs(spring.tx) * .28 + spring.ty * .40);
      }
    }
    if (cape) {
      cape.rotateZ(spring.x * .36);
      cape.rotateX(Math.abs(spring.x) * .26 + Math.max(0, spring.y) * .32);
    }

    // Reuse the original Blink and Shoo poses for the two new outcomes.
    const smile = hit&&(name==="Idle"||hit.exiting) ? (hit.pair||0)*envHit(hit.age)*.99 : pat*.99;
    const happy = name==="BubblePop" ? env(.27,.43,.81,1.15) : name==="PeekFound" ? env(.16,.32,.96,1.27) : 0;
    if(name==="Bubble")expr=env(4.22,4.51,4.90,5.30);
    if(name==="Peek")expr=env(3.72,3.92,4.28,4.65);
    function envHit(age){return s((age-62)/72)*(1-s((age-224)/131))}
    const hairEnergy = Math.min(1, blast * 1.0 + walk * .78 + expr * .45 + Math.hypot(spring.tx, spring.ty) * 1.35);
    const blended=transition(name,t,hit);
    ink.draw(scene, camera, { blink: Math.max(blink,smile,happy), expr, heave, time: t, yaw,
      gaze:hit?.gaze,clip:name,project:trackHands,light,hit,anchors,
      hairEnergy, hairSwayX: spring.tx, hairSwayY: spring.ty });
    if(blended)for(let i=0;i<rig.length;i++){
      rig[i].position.copy(targetPose[i].p);rig[i].quaternion.copy(targetPose[i].q);
    }
    pelvis.position.y=pelvisHeight;
    head.scale.copy(savedScale);
    for(let k=0;k<armNodes.length;k++)armNodes[k].position.copy(savedPosition[k]);
    for(let k=0;k<joints.length;k++)joints[k].quaternion.copy(savedRotation[k]);
    return renderer.domElement;
  }

  return {
    sample,
    anchors,
    canvas: renderer.domElement,
    clips: Object.keys(acts),
    dispose() {
      model.traverse(o => {
        if (o.isMesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
          o.skeleton?.dispose();
        }
      });
      ink.dispose();
      renderer.dispose();
    }
  };
}
