import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {CHARACTER_LIST} from '@omni-bot-pet/roster';
import {withHeadlessPage} from '../tools/lib/chrome-cdp.mjs';
import {stylePortrait} from '../tools/lib/portrait.mjs';

function loadActors(calm,extras=[]){
  const env=vm.createContext({matchMedia:()=>({matches:calm}),URL,Image:class{},
    document:{currentScript:{src:import.meta.url},createElement:()=>({}),head:{append(){}}}});
  env.window=env;
  for(const file of ['cat','yarn','maodie','yaya-cloth','yaya-tracks','yaya','lucille-clips','lucille','paper','pals-rig','pals','scene',...extras]){
    const src=new URL('../apps/desktop/src/cursor-cat/'+file+'.js',import.meta.url);
    vm.runInContext(readFileSync(src,'utf8'),env,{filename:file+'.js'});
  }
  return env;
}

function scene(name, size=1, calm=false, nativeMenu=false){
  const env=loadActors(calm);
  const c=new env.CursorCatScene(1440,900,name,size,false,nativeMenu);
  let now=0;
  c.loop=false;
  const at=(action,x=c.x,y=c.y)=>c.input({x,y,action,delta:120},now);
  at(null,420,490);c.step(0);
  const step=(time=16,move)=>{
    now+=time;
    if(move)move(now);
    c.step(now);
    return c.pose.pose;
  };
  const advance=(ms,t=16)=>{while(ms>0){step(Math.min(ms,t));ms-=t}return c.pose.pose};
  return {c,at,step,advance};
}
const shortest=x=>Math.atan2(Math.sin(x),Math.cos(x));

const companions=['maodie','black','orange','yaya','lucille','pig','aemeath'];
test('Playground lessons earn the actual gesture in narrow and wide windows and always release the pointer',()=>{
  const {CursorLesson}=loadActors(false,['phoebe-light','phoebe-games','phoebe','lesson']);
  for(const [coat,action] of Object.entries({aemeath:'pet',pig:'pet',phoebe:'wish',yaya:'guide',
    lucille:'guide',maodie:'push',black:'push',orange:'push'})){
    for(const [w,h,size,hz] of [[248,216,56,30],[310,232,78,45],[420,270,100,60]]){
      const demo=new CursorLesson(coat,w,h,size),s=demo.scene;
      const states=new Set();
      let practiced=false;
      for(let i=0;demo.advance(i*1000/hz);i++){
        assert.ok(i<300&&demo.x>=0&&demo.x<w&&demo.y>=0&&demo.y<h);
        states.add(s.state);
        practiced ||= s.practiced();
      }
      assert.ok(states.has(action),coat+' '+size+' '+[...states]);
      assert.ok(practiced,coat+' practice feedback at '+size);
      assert.ok(!s.down&&!s.ball&&!s.cat.motion?.stroke,coat+' released');
    }
  }
});
test('Manual Wish playback cannot complete a circle lesson',()=>{
  const {CursorCatScene}=loadActors(false,['phoebe-light','phoebe-games','phoebe']);
  const stage=new CursorCatScene(410,232,'phoebe',1,true);
  stage.input({x:208,y:115},0);stage.step(0);
  stage.input({x:208,y:115,action:'wish'},50);
  assert.equal(stage.step(250),'wish');
  assert.equal(stage.practiced(),false);
});
test('Losing the release event during fullscreen leaves no held hand, yarn or stale double tap',()=>{
  for(const coat of companions){
    const {c,at,advance}=scene(coat,.78);
    advance(400);at('left');at(null,487,530);advance(145);
    assert.ok(c.down&&(c.holding||c.cat.motion?.stroke.drag),coat);
    c.suspend(c.lastTime);
    assert.ok(!c.holding&&!c.down&&!c.ball&&!c.cat.motion?.stroke,coat);
    at(null,600,540);advance(45);at('left');advance(55);
    assert.ok(c.down&&!c.holding&&!c.cat.motion?.stroke?.pair,coat);
    assert.equal(c.restRate(c.lastTime),0);
  }
});
test('Resize keeps the fishing clock, sleep pose and pinned actions in progress',()=>{
  const {CursorCatScene}=loadActors(false,['phoebe-light','phoebe-games','phoebe']);
  for(const [coat,mode] of [['yaya','fish'],['lucille','nap'],['phoebe','sit'],['orange','knead'],['aemeath','console']]){
    const stage=new CursorCatScene(440,244,coat,1,true);
    stage.pinTo(mode,'left',0);
    for(let t=0;t<=3400;t+=20)stage.step(t);
    const actor=stage.cat,phase=stage.state,clock=actor.trip?.arrival??actor.den?.born??actor.special?.start??stage.pinAt;
    stage.resize(288,216,.78);
    stage.pinTo(mode,'left',3401);
    stage.step(3420);
    assert.equal(stage.cat,actor,coat);
    assert.equal(stage.state,phase,coat);
    assert.equal(actor.trip?.arrival??actor.den?.born??actor.special?.start??stage.pinAt,clock,coat);
    if(mode==='fish'){
      assert.ok(stage.pose.pose.fish.sit>.99);
      assert.ok(Math.abs(stage.pose.x-(144-47*.78))<1);
    }
    if(mode==='nap')assert.ok(stage.pose.pose.doze>.98);
    if(mode==='knead')assert.ok(Math.abs(stage.pose.x+stage.dx-144)<1);
  }
});
test('Wheel packets preserve the held grip, and quiet mode releases it without re-arming',()=>{
  for(const coat of companions){
    const {c,at,advance}=scene(coat,.78);
    advance(500);
    at('left');at(null,480,515);advance(180);
    at('wheel');at('right');at('both');advance(80);
    assert.ok(c.down&&(c.holding||c.cat.motion?.stroke.held),coat);
    c.setQuiet(true,c.lastTime);
    for(const a of ['up','left','both','wheel','right'])at(a);
    advance(200);
    assert.ok(!c.down&&!c.holding&&!c.ball&&!c.cat.motion?.stroke&&!c.cat.special,coat);
    assert.ok(!['hiss','roll','tea','jump','pawBoth'].includes(c.state),coat);
    at('up');at('left',1040,520);at('up');advance(820);
    assert.ok(!c.ball&&!c.down&&c.pose.x+c.dx>900,coat);
    c.setQuiet(false,c.lastTime);
    at('left');advance(80);
    assert.ok(c.down&&(!c.cat.motion||!c.cat.motion.stroke.pair),coat);
  }
});

test('The desktop menu holds its own position, then follows the latest sampled pointer',()=>{
  for(const coat of companions){
    const {c,at,advance}=scene(coat,1,false,true);
    c.workArea={x:54,y:30,width:1350,height:800};
    advance(620);at('right');advance(330);
    const x=c.pose.x+c.dx,y=c.pose.y+c.dy;
    assert.ok(x<360&&y<430&&c.menuOpacity<.7,coat);
    at(null,630,610);advance(320);
    assert.ok(Math.hypot(c.pose.x+c.dx-x,c.pose.y+c.dy-y)<1,coat);
    advance(2650,33);
    assert.equal(c.menu,null,coat);
    assert.ok(c.pose.x+c.dx>500&&c.menuOpacity===1,coat);
    at('right',0,0);advance(280);
    assert.ok(c.pose.x+c.dx>=54&&c.pose.y+c.dy>=30&&c.menuOpacity<.3,coat);
    at('left',400,330);at('up');advance(206);
    assert.equal(c.menu,null,coat);
  }
});

test('A desktop right click opens room for the native menu without starting a pet action',()=>{
  for(const coat of ['maodie','black','orange','yaya','lucille','pig','aemeath']){
    const {c,at,advance}=scene(coat,1,false,true);
    advance(600);
    at('right');
    assert.ok(c.menu,coat);
    assert.equal(c.cat.special?.action,undefined,coat);
    advance(340);
    assert.ok(!['hiss','tea','flop','console'].includes(c.state),coat);
    at(null,980,720);
    advance(220);
    assert.equal(c.menu,null,coat);
  }
});

test('A repeated menu click takes off from the visible position and breaks a double tap',()=>{
  const {c,at,advance}=scene('pig',1,false,true);
  advance(600);at('left');at('up');advance(35);at('right');advance(84);
  const x=c.pose.x+c.dx,y=c.pose.y+c.dy,alpha=c.menuOpacity;
  at('right',585,563);c.step(c.lastTime);
  assert.ok(Math.hypot(c.pose.x+c.dx-x,c.pose.y+c.dy-y)<.1);
  assert.ok(Math.abs(c.menuOpacity-alpha)<.01);
  at('left',420,490);advance(125);
  assert.equal(c.state,'touch');
});

test('Desktop right-click performances are optional and quiet following takes priority',()=>{
  for(const [coat,action] of Object.entries({black:'pawRight',orange:'pawRight',maodie:'hiss',
    lucille:'hiss',yaya:'tea',pig:'flop',aemeath:'console'})){
    const {c,at,advance}=scene(coat,.78,false,true);
    c.rightPlay=true;
    advance(420);at('right');
    const states=new Set();
    for(let i=0;i<39;i++){advance(16);states.add(c.state)}
    assert.ok(states.has(action),coat+' '+[...states]);
    assert.ok(!c.menu);
    advance(4500,50);
    c.setQuiet(true,c.lastTime);at('right');advance(180);
    assert.ok(c.menu&&c.menuOpacity<.65,coat);
    assert.notEqual(c.state,action);
  }
});

for(const name of ['lucille','yaya']){
  test(name+' changes support feet when turning to rest, and yields to touch or reduced motion',()=>{
    for(const calm of [false,true]){
      const {c,at,step,advance}=scene(name,1,calm);
      advance(970);
      const move=()=>{for(let k=1;k<=52;k++)step(16,()=>at(null,420+2.7*k,490))};
      move();
      const lifts=[];
      for(let i=0;i<65;i++)lifts.push(step(16).hit.liftFoot);
      if(calm)assert.ok(lifts.every(x=>x===0));
      else assert.ok(Math.max(...lifts)>.53&&Math.min(...lifts)<-.53);
      assert.equal(c.cat.motion.pivot,null);
      assert.ok(Math.abs(c.pose.pose.hit.yaw)<.001);
      if(calm)continue;
      move();
      for(let i=0;i<35&&!c.cat.motion.pivot;i++)step(16);
      assert.ok(c.cat.motion.pivot);
      at('left');
      assert.equal(step(16).hit.liftFoot,0);
      assert.equal(c.cat.motion.pivot,null);
    }
  });
  test(name+' steers around the pointer, keeps the taskbar clear and yields immediately to a drag',()=>{
    for(const [size,calm] of [[.56,false],[1,false],[.78,true]]){
      const {c,at,advance}=scene(name,size,calm,true);
      c.workArea={x:52,y:36,width:1312,height:777};
      advance(100);
      const edge=1364-(name==='lucille'?123:125)*size;
      for(const y of [381,813-111*size]){
        at(null,edge-110*size,y);advance(600,32);
        at(null,edge-5*size,y);advance(650,32);
        assert.equal(c.cat.side,1);
        at(null,edge+2*size,y);
        for(let i=0;i<18;i++){
          at(null,edge+(i%2?-1:2)*size,y);
          advance(15);
          assert.equal(c.cat.side,-1);
          if(calm)assert.ok(!c.cat.motion.turn);
          else assert.ok(Math.hypot(c.pose.x-c.x,c.pose.y-c.y)>42*size);
          assert.ok(c.pose.y<=813-66*size&&c.pose.x<=1364-56*size);
        }
      }
      at(null,edge-91*size,400);advance(700,32);at(null,edge-5*size,400);advance(470,32);
      at(null,edge+1,400);advance(80);
      at('left');at(null,0,0);advance(200);
      assert.ok(!c.cat.motion.turn&&c.cat.motion.stroke.drag);
      assert.ok(c.pose.x>=52+55*size&&c.pose.y>=36+66*size);
      at('up');advance(450);
      assert.ok(!c.down&&!c.cat.motion.stroke);
    }
  });
  test(name+' follows the rear seam, diagonals and a full circle without a spin',()=>{
    for(const hz of [30,60,144]){
      const {step,at,c,advance}=scene(name,.78);
      let old=0;
      for(let i=0;i<4*hz;i++){
        const phase=i/(4*hz)*Math.PI*2;
        const p=step(1000/hz,()=>at(null,c.x+400/hz*Math.sin(phase),c.y+400/hz*Math.cos(phase)));
        const d=shortest(p.hit.yaw-old);
        assert.ok(Math.abs(d)<16.1/hz,'angular speed');
        if(i>hz/2)assert.ok(Math.abs(shortest(phase-p.hit.yaw))<.39,'heading '+phase);
        old=p.hit.yaw;
      }
      assert.ok(Math.abs(advance(1200).hit.yaw)<.02);
    }
  });
  test(name+' uses a single palm, two hands, then a moving grip, with no yarn or dance',()=>{
    for(const scale of [.56,.78,1]){
      const {at,c,advance}=scene(name,scale);
      advance(400);at('left');advance(35);at('up');
      const p=advance(121);
      assert.ok(['swat','touch'].includes(c.state));
      assert.ok(Math.abs(p.hit.aimX+(name==='lucille'?28.5:30.5))<1);
      assert.ok(p.hit.amount>.99);assert.ok(p.hit.flash>0);
      assert.ok(!p.dancing&&!p.raise);
      at('left');advance(44);at('up');assert.equal(advance(114).hit.pair,1);
      assert.equal(c.state,'catch');
      advance(515);at('left');advance(100);
      for(let i=0;i<48;i++){
        at(null,c.x+2,c.y-1);
        const pose=advance(16);
        assert.ok(!c.ball&&!c.holding&&!c.grabbed);
        if(i>8)assert.equal(c.state,'guide');
        assert.ok(Number.isFinite(c.pose.x+c.pose.y+pose.hit.aimX));
        if(name==='yaya')for(const {shoulder:a,elbow:b,hand:d} of [pose.left,pose.right]){
          for(const [s,e] of [[a,b],[b,d]])assert.ok(Math.abs(23-Math.hypot(s.x-e.x,s.y-e.y,s.z-e.z))<1e-6);
        }
      }
      at('up');advance(655);
      assert.equal(c.state,'idle');
      at('right');advance(630);assert.equal(c.state,name==='yaya'?'tea':'hiss');
      assert.ok(!c.ball);
      if(name==='yaya'){
        assert.ok(c.pose.pose.grip>.94);at('left');at('up');advance(80);assert.ok(c.pose.pose.grip<.01);
      }
      at('wheel');advance(220);assert.equal(c.state,'jump');
      at(name==='yaya'?'sway':'dance');advance(558);assert.equal(c.state,name==='yaya'?'sway':'dance');
      at('left');at('up');advance(140);
      assert.ok(['swat','touch'].includes(c.state));
      advance(600);assert.equal(c.state,'idle');
    }
  });
  test(name+' drops old cat props and never brings a ball into a character action',()=>{
    const {at,c,advance}=scene('orange');
    at('left');at(null,510,410);advance(48);assert.ok(c.ball);
    c.coat=name;at('right');advance(520);assert.equal(c.ball,null);
    assert.equal(c.state,name==='yaya'?'tea':'hiss');
    c.coat='black';at('left');at(null,615,380);advance(60);assert.ok(c.ball);
  });
}
test('Lucille maintains arc length, tip motion and a clean transition from sleep',()=>{
  const {c,step,at,advance}=scene('lucille');
  const tips=[];let prev=null;
  for(let i=0;i<400;i++){
    const p=step(10),v=p.tail;
    for(let j=3;j<v.length;j+=3){
      assert.ok(Math.abs(Math.hypot(v[j]-v[j-3],v[j+1]-v[j-2],v[j+2]-v[j-1])-.363/16)<.00001);
    }
    if(prev)assert.ok(Math.hypot(v.at(-3)-prev[0],v.at(-2)-prev[1],v.at(-1)-prev[2])<.025);
    prev=v.slice(-3);tips.push(v.at(-2));
  }
  assert.ok(Math.max(...tips)-Math.min(...tips)>.14);
  at('nap');assert.ok(advance(5400).doze>.99);assert.equal(c.state,'sleep');
  at('left');at('up');advance(1450);assert.equal(c.state,'idle');
  assert.ok(!c.ball);
});



test('Pinned actions persist through mouse activity, re-cast at the same spot and unpin',()=>{
  for(const [coat,mode] of [['lucille','nap'],['yaya','fish'],['maodie','knead']]){
    const {c,at,step,advance}=scene(coat,.78);
    c.workArea={x:0,y:0,width:1440,height:848};
    c.pinTo(mode,'right',0);
    advance(4800,50);
    const pos=c.pose.x;
    const states=new Set();
    for(let i=0;i<220;i++){
      at(['left','wheel','right','both','up'][i%5],180+i,300);
      step(50);states.add(c.state);
      assert(!c.ball&&Math.abs(c.pose.x-pos)<3&&c.pose.y<848);
    }
    if(mode==='fish')for(const act of ['fish_cast','fish_wait','fish_catch'])assert(states.has(act));
    else assert.deepEqual([...states],[mode==='nap'?'sleep':'knead']);
    c.pinTo('','left',15800);at(null,150,210);advance(1800,40);assert(c.pose.x<400);
  }
});
test('A typing scene releases its simulated hand when a real interaction starts',()=>{
  for(const coat of ['yaya','lucille','maodie']){
    const {c,at,advance}=scene(coat);
    c.input({x:c.x,y:c.y,action:'type',paper:{origin:{x:480,y:470,w:12,h:12,pw:12,ph:12,bg:0xffffff,rgba:new Uint8Array(576)}}},0);
    advance(c.show.catchAt+100);
    assert(c.show?.caught);assert(!c.ball);
    at('left',400,330);at('up',400,330);advance(810);
    assert(!c.show&&!c.cat.motion?.stroke&&!c.ball);
  }
});

// Run the source modules on an isolated WebGL page so the desktop staging test
// can build vendor/ concurrently. No installed app, saved profile or speakers.
async function inPetPage(modules, measure, setup) {
  let result;
  await withHeadlessPage(async ({navigate, evaluate, logs}) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    if (setup) await evaluate('('+setup.toString()+')()');
    for (const name of [modules].flat()) {
      await evaluate(readFileSync(new URL('../apps/desktop/src/'+name+'.js', import.meta.url), 'utf8'));
    }
    result = await evaluate(`Promise.race([(${measure})(),
      new Promise((_, reject) => setTimeout(() => reject(Error("Pet probe timed out")), 20000))])`);
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.error)\]/.test(line)), []);
  });
  return result;
}

test('The eyes lead the head, contact stays bounded and paused rigs release the frame and mask trackers', async () => {
  async function measure() {
    const model = await (await fetch('/avatars/wuwa/denia.json')).json();
    BotAvatar.define('probe', model);
    const pet = document.createElement('bot-avatar');
    pet.idle = '0 0';
    pet.rig = 'probe';
    pet.style.width = '220px';
    await new Promise((resolve, reject) => {
      pet.addEventListener('load', resolve, {once:true});
      pet.addEventListener('avatar-fallback', () => reject(Error('missing WebGL layers')));
      document.body.replaceChildren(pet);
    });
    const pending = new Set();
    let id = 0;
    window.requestAnimationFrame = () => { pending.add(++id); return id; };
    window.cancelAnimationFrame = i => pending.delete(i);
    const {head, eyes, zoom, headYaw} = pet.config;
    const box = pet.getBoundingClientRect();
    pet.lookAt(box.left + box.width * (.5 + (head.x-.5)*zoom) + 1,
      box.top + box.height * (.5 + (head.y-.5)*zoom));
    const neutral = pet.gy === 0 && pet.gp === 0;
    const lead = [30, 60, 120].map(hz => {
      pet.pose = '0 0';
      pet.pose = null;
      pet.lookAt(box.right + 1800, box.top);
      for (let i = 0; i < hz/10; i++) pet.step(1/hz);
      return [pet.ex/eyes.x[1], pet.yaw/headYaw[1], pet.lockYaw, pet.ahogeYaw];
    });
    const loaded = () => new Promise(resolve=>pet.addEventListener('load', resolve, {once:true}));
    window.dispatchEvent(new Event('blur'));
    for (let i = 0; i < 180; i++) pet.step(1/60);
    const idle = !pet.following && !pet.ex && !pet.yaw && !pet.ahogeYaw &&
      !pet.tex && !pet.blinkTimer && !pending.size && !pet.zone;
    const focused = loaded();
    window.dispatchEvent(new Event('focus'));
    await focused;
    pet.play('blink');
    const lids = [.05, .05, .08, .1].map(dt => {pet.step(dt); return pet.fx.lid;});
    pet.setGaze(NaN, Infinity);
    pet.setVoiceAmplitude(Infinity);
    pet.step(NaN);
    let min = 1, max = 0, escape = 0;
    const actions = [];
    for (let i = 0; i < 240; i++) {
      if (i % 6 === 0) {
        actions.push(pet.play(i % 12 ? 'happy' : 'nod'));
        pet.setGaze(i % 12 ? 40 : -40, i % 18 ? 28 : -28);
      }
      pet.poke(.3);
      pet.step(1/120);
      min = Math.min(min, (1 + pet.fx.sy) * (1 + pet.jelly));
      max = Math.max(max, Math.abs(pet.fx.roll), Math.abs(pet.ahogePitch));
      escape = Math.max(escape, pet.ex-eyes.x[1], eyes.x[0]-pet.ex, pet.ey-eyes.y[1], eyes.y[0]-pet.ey);
    }
    pet.setSuspended(true);
    await Promise.all(actions);
    const resumed = loaded();
    pet.setSuspended(false);
    await resumed;
    let masks = 0;
    const motion = createPetMotion(pet, () => masks++);
    const pointer = (kind, x, t) => {
      const e = new PointerEvent(kind, {pointerId:7, isPrimary:true, screenX:x});
      Object.defineProperty(e, 'timeStamp', {value:t});
      window.dispatchEvent(e);
    };
    pointer('pointerdown', 10, 100);
    pet.classList.add('dragging');
    pointer('pointermove', 38, 116);
    pet.step(.05);
    const tilt = pet.fx.roll;
    pointer('pointerup', 38, 130);
    motion.nudge(.1);
    let rest = false;
    for (let i=0; i<180; i++) rest = pet.step(1/60);
    const rebounded = rest && !pet.jelly && !pet.fx.roll;
    pet.setBreathing(true, 'probe');
    pet.setGrooveBpm(92);
    const doc = document.documentElement, stopped = [];
    for (const [name, value] of [['motion','off'], ['motion','reduced'], ['windowHidden',''], ['gamePaused','']]) {
      motion.configure({size:220, peek:{edge:'left',diameter:88,along:120}, shift:{x:60,y:0}});
      doc.dataset[name] = value;
      await Promise.resolve();
      motion.cheek(1);
      pet.poke();
      stopped.push(!pet.busy() && !pet.blinkTimer && !pet.breathTimer && !pending.size && !pet.getAnimations().length);
      delete doc.dataset[name];
      await Promise.resolve();
    }
    pet.remove();
    return {neutral, lead, idle, lids, min, max, escape, tilt, rebounded, masks, stopped, frames:pending.size};
  }
  const r = await inPetPage('motion', measure);
  assert.ok(r.neutral && r.idle);
  for (const [eye, head, side, tuft] of r.lead) {
    assert.ok(eye > .6 && eye <= 1 && head > .2 && head < .45);
    assert.ok(side > 0 && side < tuft && tuft < 2);
  }
  assert.ok(r.lids[0] > 0 && !r.lids[1] && r.lids[2] > 0 && r.lids[2] < 1 && r.lids[3] === 1);
  assert.ok(r.min > .75 && r.min < .97 && r.max < 12 && r.escape === 0);
  assert.ok(r.tilt < 0 && r.rebounded && r.masks >= 4);
  assert.deepEqual(r.stopped, [true, true, true, true]);
  assert.equal(r.frames, 0);
});

test('Gaze and ornaments settle across frame rates, timer stalls and live OS motion changes', async () => {
  async function sample() {
    BotAvatar.define('physics', await (await fetch('/avatars/wuwa/denia.json')).json());
    document.body.innerHTML = '<bot-avatar data-direct-webgl idle="0 0" style="width:200px"></bot-avatar>';
    const pet = window.probe = document.querySelector('bot-avatar');
    const ready = new Promise(ok => pet.addEventListener('load', ok, {once:true}));
    pet.rig = 'physics';
    await ready;
    const trace = [24, 30, 60, 120, 144].map(hz => {
      pet.resetLook();
      pet.setGaze(40, -28);
      let peak = 0, first, rest = 0;
      for (let i=1; i<=3*hz; i++) {
        const done = pet.step(1/hz);
        if (i === hz/6) first = [pet.yaw, pet.ex, pet.ahogeYaw, pet.lockYaw];
        peak = Math.max(peak, pet.ahogeYaw, pet.lockYaw);
        if (done && !rest) rest = i/hz;
      }
      return {first, peak, rest};
    });
    pet.resetLook();
    pet.setGaze(40, -28);
    for (const dt of [-1, NaN, Infinity, 0]) pet.step(dt);
    const valid = pet.yaw === 0;
    pet.step(8);
    const spike = [pet.yaw, pet.pitch, pet.ahogeYaw];
    pet.resetLook();
    let time = performance.now();
    const realTime = performance.now.bind(performance);
    performance.now = () => time;
    pet.setBreathing(true, 'physics');
    const breathe = gap => { time += gap; pet.step(1/60); return pet.fx.y; };
    const cycle = Array.from({length:360}, () => breathe(1000/60));
    const jump = Math.abs(breathe(9000) - cycle.at(-1));
    const before = pet.fx.y;
    pet.setBreathing(false);
    const fading = Math.abs(before - breathe(1000/60));
    for (let i=0; i<90; i++) breathe(1000/60);
    const faded = !pet.breathTimer && !pet.fx.y && !pet.breeze;
    performance.now = realTime;
    pet.setBreathing(true, 'physics');
    pet.play('cheer');
    pet.poke(.25);
    window.motion = createPetMotion(pet, () => {});
    motion.showHistory(true);
    return {trace, valid, spike, range:Math.max(...cycle)-Math.min(...cycle), jump, fading, faded};
  }
  await withHeadlessPage(async ({navigate, evaluate, send, logs}) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await evaluate(readFileSync(new URL('../apps/desktop/src/motion.js', import.meta.url), 'utf8'));
    const r = await evaluate('('+sample+')()');
    for (const {first, peak, rest} of r.trace) {
      assert.ok(peak <= 18.6 && rest > .5 && rest < 2.5, JSON.stringify(r.trace));
      for (let k=0; k<first.length; k++) {
        assert.ok(Math.abs(first[k]-r.trace[0].first[k]) < (k === 1 ? .0001 : .07), JSON.stringify(r.trace));
      }
    }
    assert.ok(r.valid && r.spike[0] > 0 && r.spike[0] < 2.1 && r.spike[1] > -1.5 && r.spike[2] < .2);
    assert.ok(r.range > .015 && r.range < .021 && r.jump < .002 && r.fading < .0016 && r.faded, JSON.stringify(r));
    const system = async value => {
      await send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion', value}]});
      await evaluate('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))');
    };
    await system('reduce');
    const idle = `!probe.busy() && !probe.surface.frame && !probe.blinkTimer && !probe.breathTimer &&
      !probe.getAnimations().length && !probe.fx.roll && !probe.jelly && !probe.following`;
    assert.equal(await evaluate(`motion.cheek(1); probe.lookAt(900,500); probe.setVoiceAmplitude(.9); ${idle}`), true);
    await evaluate("document.documentElement.dataset.motion = 'off'");
    await system('no-preference');
    assert.equal(await evaluate(idle), true);
    await evaluate('delete document.documentElement.dataset.motion');
    assert.equal(await evaluate('probe.canAnimate() && !!probe.blinkTimer && !!probe.tex'), true);
    await evaluate('probe.remove()');
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.error)\]/.test(line)), []);
  });
});

test('A rapid head sweep gets one blink roll, then a bounded eye-only refixation without another timer', async () => {
  async function measure() {
    BotAvatar.define('gaze', await (await fetch('/avatars/wuwa/denia.json')).json());
    document.body.innerHTML = '<bot-avatar data-direct-webgl idle="0 0" style="width:220px"></bot-avatar>';
    const pet = document.querySelector('bot-avatar');
    const loaded = () => new Promise(ok => pet.addEventListener('load', ok, {once:true}));
    const ready = loaded();
    pet.rig = 'gaze';
    await ready;
    // Advance the existing mixer by hand and account for every outstanding timer.
    clearTimeout(pet.blinkTimer);
    let now = 1000, roll = .5, next = 0;
    const pending = new Map();
    performance.now = () => now;
    Math.random = () => roll;
    window.setTimeout = (fn, ms) => { pending.set(++next, {fn, ms}); return next; };
    window.clearTimeout = id => pending.delete(id);
    const interval = state => {
      pet.setAgentState(state);
      return [pending.size, Math.round(pending.get(pet.blinkTimer).ms)];
    };
    pet.scheduleBlink();
    const cadence = ['idle','speaking','reading','thinking','sleepy'].map(interval);
    const step = ms => {
      while (ms > 0) { const part = Math.min(10, ms); pet.step(part / 1000); ms -= part; }
    };
    step(600);
    const sleepy = pet.fx.lid;
    pet.setAgentState('idle');
    step(30);
    const sweep = (elapsed, chance, end) => {
      pet.resetLook();
      roll = chance;
      pet.setGaze(-14, 0);
      now += elapsed / 2;
      pet.setGaze(0, 0);
      now += elapsed / 2;
      pet.setGaze(end, 0);
      return !!pet.layers.blink;
    };
    const rolls = [sweep(151, 0, 14), sweep(150, 0, 8), sweep(150, .35, 14)];
    roll = 0;
    pet.setGaze(18, 0);
    rolls.push(!!pet.layers.blink, sweep(150, .349, 14));
    const scheduled = next;
    step(95);
    const closed = pet.fx.lid;
    const offset = () => (pet.eyeShiftX() - pet.ex) / pet.config.eyes.perDeg;
    step(245);
    const before = offset();
    step(45);
    const peak = Math.abs(offset()), target = pet.gy;
    step(160);
    const settled = offset() === 0 && !pet.microSaccade && next === scheduled && pending.size === 1;
    const stopped = [];
    for (const [key, value] of [['motion','off'], ['motion','reduced'], ['windowHidden',''], ['gamePaused','']]) {
      pet.play('blink');
      step(300);
      if (!pet.microSaccade) throw Error('Expected post-blink motion before ' + key);
      document.documentElement.dataset[key] = value;
      await Promise.resolve();
      pet.setAgentState('speaking');
      pet.setGaze(-18, 0);
      pet.setGaze(18, 0);
      step(500);
      stopped.push(!pet.gazeTrail.length && !pet.microSaccade && !pet.busy() && !pet.surface.frame &&
        (!pet.inactive || (!pet.surface.halo && !pet.surface.owners.size)) &&
        !pending.size && !pet.blinkTimer && !pet.breathTimer && !pet.getAnimations({subtree:true}).length);
      const resumed = pet.inactive && loaded();
      delete document.documentElement.dataset[key];
      await Promise.resolve();
      if (resumed) await resumed;
    }
    pet.blink = 'off';
    const disabled = !sweep(90, 0, 18) && !pending.size;
    pet.remove();
    return {cadence, sleepy, rolls, closed, before, peak, target, settled, stopped, disabled, timers:pending.size};
  }
  const r = await inPetPage([], measure);
  assert.deepEqual(r.cadence, [[1,4500],[1,3600],[1,6300],[1,6300],[1,4500]]);
  assert.equal(r.sleepy, .85);
  assert.deepEqual(r.rolls, [false,false,false,false,true]);
  assert.ok(r.closed === 0 && r.before === 0 && Math.abs(r.peak - .6) < .001 && r.target === 14 && r.settled);
  assert.deepEqual(r.stopped, [true,true,true,true]);
  assert.ok(r.disabled && r.timers === 0);
});

test('WebGL2 halo uses two premultiplied rings and respects transparent, opaque and opted-out hosts', async () => {
  async function measure() {
    const model = await (await fetch('/avatars/wuwa/denia.json')).json();
    model.rig.overflow = .14;
    BotAvatar.define('halo', model);
    document.body.innerHTML = '<bot-avatar data-direct-webgl pose="0 0" style="width:220px"></bot-avatar>';
    const pet = document.querySelector('bot-avatar');
    const ready = new Promise(ok => pet.addEventListener('load', ok, {once:true}));
    pet.rig = 'halo';
    await ready;
    const r = pet.surface, gl = r.gl, w = pet.canvas.width;
    const pixels = () => {
      const data = new Uint8Array(w*w*4);
      gl.readPixels(0, 0, w, w, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data;
    };
    const auto = pixels();
    pet.legibilityHalo = false;
    const plain = pixels();
    let ink = 0, light = 0, clipped = 0, changed = 0;
    for (let i=0; i<auto.length; i+=4) {
      const p = i >> 2, x = p % w;
      if ((x < 2 || x >= w-2 || p < 2*w || p >= w*(w-2)) && auto[i+3] > 8) clipped++;
      if (plain[i+3] === 255 && auto.subarray(i,i+4).some((v,j) => v !== plain[i+j])) changed++;
      // A partially covered strand can contribute to both radii at once.
      // Only white adds RGB. The remaining added alpha belongs to the ink.
      const white = auto[i] - plain[i];
      const black = auto[i+3] - plain[i+3] - white;
      if (black > 10) ink++;
      if (white > 10) light++;
      if (Math.abs(auto[i+1]-plain[i+1]-white) > 1 || Math.abs(auto[i+2]-plain[i+2]-white) > 1 ||
          black < -1 || white < 0 || black > 47 || white > 37) clipped++;
      if (auto[i+3] < plain[i+3] || Math.max(auto[i],auto[i+1],auto[i+2]) > auto[i+3]+1) clipped++;
    }
    pet.style.background = '#fff';
    pet.legibilityHalo = null;
    const opaque = !pet.haloEnabled && pixels().every((v,i) => v === plain[i]);
    pet.style.background = 'rgba(255, 255, 255, 0)';
    pet.resize();
    const transparent = pet.haloEnabled && pixels().every((v,i) => v === auto[i]);
    pet.style.background = '#fff';
    pet.legibilityHalo = true;
    const forced = pet.haloEnabled && pixels().every((v,i) => v === auto[i]);
    // Feed the final pass a straight opaque edge to check the actual premultiplied
    // colour, alpha and CSS pixel radius independently of the painted outline.
    gl.scissor(0,0,w,w);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.scissor(0,0,100,w);
    gl.clearColor(.25,.5,.75,1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.scissor(0,0,w,w);
    r.compositeHalo(pet);
    const edge = new Uint8Array(6*4);
    gl.readPixels(99,100,6,1,gl.RGBA,gl.UNSIGNED_BYTE,edge);
    const result = {ink,light,clipped,changed,opaque,transparent,forced,edge:[...edge],error:gl.getError()};
    pet.remove();
    return result;
  }
  const r = await inPetPage([], measure);
  assert.ok(r.ink > 1000 && r.light > 1000 && !r.clipped && !r.changed && r.opaque && r.transparent && r.forced, JSON.stringify(r));
  const expected = [64,128,191,255, 0,0,0,46, 0,0,0,46, 36,36,36,36, 36,36,36,36, 0,0,0,0];
  assert.ok(r.edge.every((v,i) => Math.abs(v-expected[i]) <= 1), JSON.stringify(r.edge));
  assert.equal(r.error, 0);
});

test('All 43 calibrated desktop packs keep both halo radii inside the canvas at five extreme poses', async t => {
  assert.equal(CHARACTER_LIST.length, 43);
  await withHeadlessPage(async ({navigate, evaluate, logs}) => {
    await navigate('/tools/character-pipeline/qa-stage.html');
    await evaluate(`document.body.innerHTML = '<bot-avatar data-direct-webgl pose="0 0" style="width:220px"></bot-avatar>'`);
    async function inspect(pack) {
      const pet = document.querySelector('bot-avatar');
      const ready = new Promise((ok, fail) => {
        pet.addEventListener('load', ok, {once:true});
        pet.addEventListener('avatar-fallback', () => fail(Error('WebGL fallback')), {once:true});
      });
      BotAvatar.define('sample', pack);
      if (!pet.rig) pet.rig = 'sample';
      await ready;
      const {gl, halo} = pet.surface, w = pet.canvas.width;
      if (!halo || !pet.haloEnabled || !gl.isTexture(halo.texture)) throw Error('Missing halo pass');
      const data = new Uint8Array(w*w*4);
      const reports = [];
      for (const pose of ['0 0', '-18 0', '18 0', '0 -10', '0 10']) {
        pet.pose = pose;
        gl.readPixels(0, 0, w, w, gl.RGBA, gl.UNSIGNED_BYTE, data);
        let border = 0, area = 0;
        for (let i=3; i<data.length; i+=4) {
          if (data[i] <= 8) continue;
          const p = i >> 2, x = p % w;
          if (x < 2 || x >= w-2 || p < 2*w || p >= w*(w-2)) border++;
          if (data[i] > 128) area++;
        }
        reports.push({pose, border, area, error:gl.getError()});
      }
      return reports;
    }
    for (const {id, packRelPath, portrait} of CHARACTER_LIST) {
      // Build in memory, as desktop-app.test can replace vendor/ concurrently.
      const source = JSON.parse(readFileSync(new URL('../' + packRelPath, import.meta.url), 'utf8'));
      const pack = stylePortrait(id, source, portrait);
      const reports = await evaluate(`(${inspect})(${JSON.stringify(pack)})`);
      assert.equal(reports.length, 5);
      for (const r of reports)
        assert.ok(!r.border && r.area > 5000 && !r.error, id + ' ' + JSON.stringify(r));
    }
    await evaluate("document.querySelector('bot-avatar').remove()");
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.error)\]/.test(line)), []);
    t.diagnostic('43 packs × 5 poses, no clipped borders or WebGL errors');
  });
});

test('Direct and shared WebGL surfaces restore complete frames and retire only unused layers', async () => {
  async function measure() {
    const model = await (await fetch('/avatars/wuwa/denia.json')).json();
    const other = await (await fetch('/avatars/wuwa/camellya.json')).json();
    BotAvatar.define('first', model);
    BotAvatar.define('last', other);
    const surfaces = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
      const ctx = getContext.call(this, type, ...rest);
      if (ctx && (type === 'webgl2' || type === 'webgl')) surfaces.push(ctx);
      return ctx;
    };
    const once = (el, name = 'load') => new Promise(ok => el.addEventListener(name, ok, {once:true}));
    const flush = () => new Promise(ok => setTimeout(ok, 0));
    document.body.innerHTML = '<bot-avatar data-direct-webgl></bot-avatar><bot-avatar></bot-avatar><bot-avatar></bot-avatar>';
    const [a, b, c] = document.querySelectorAll('bot-avatar');
    const baseline = new Map();
    const frame = el => {
      const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently:true});
      ctx.drawImage(el.canvas, 0, 0, 80, 80);
      const pixels = ctx.getImageData(0, 0, 80, 80).data;
      const before = baseline.get(el) || pixels;
      baseline.set(el, pixels);
      let area = 0, color = 0, difference = 0;
      for (let i=0; i<pixels.length; i+=4) {
        if (pixels[i+3] > 64) area++;
        color += pixels[i] + 2*pixels[i+1] + 3*pixels[i+2];
        for (let ch=0; ch<4; ch++) difference += Math.abs(pixels[i+ch] - before[i+ch]);
      }
      return [area, color, difference / pixels.length];
    };
    const firstFrame = el => new Promise(ok => el.addEventListener('load', () => ok(frame(el)), {once:true}));
    const ready = [a,b,c].map(firstFrame);
    for (const el of [a,b,c]) {
      el.style.width = '180px';
      el.idle = '0 0';
      el.blink = 'off';
      el.rig = 'first';
    }
    const initial = await Promise.all(ready);
    const direct = a.surface, gl = direct.gl;
    const shared = surfaces.find(ctx => ctx !== gl);
    const lose = async ctx => {
      const ext = ctx.getExtension('WEBGL_lose_context');
      const lost = once(ctx.canvas, 'webglcontextlost');
      ext.loseContext();
      const event = await lost;
      if (!event.defaultPrevented) throw Error('context loss was not acknowledged');
      await flush();
      return ext;
    };
    const empty = () => !direct.frame && !direct.active.size && !direct.owners.size &&
      !direct.program && !direct.halo && !direct.textures.size && !direct.meshes.size && !direct.shellMaps.size &&
      !direct.floatMaps.size && !direct.eyeGeos.size && !direct.decoding.size && !a.tex;
    const gesture = a.play('happy');
    a.poke(.19);
    const restore = await lose(gl);
    await gesture;
    const lost = empty() && !!a.style.backgroundImage && !!b.tex;
    const recovered = firstFrame(a);
    restore.restoreContext();
    const first = await recovered;
    const clean = !a.style.backgroundImage && !a.layers.action && !!a.ahogeTex && gl.getError() === gl.NO_ERROR;
    const old = b.tex;
    b.remove();
    await flush();
    const sharedAlive = shared.isTexture(old) && c.tex === old;
    const recoverShared = await lose(shared);
    const sharedFrame = firstFrame(c);
    recoverShared.restoreContext();
    const second = await sharedFrame;
    const again = await lose(gl);
    document.documentElement.dataset.windowHidden = '';
    a.rig = 'last';
    const restored = once(gl.canvas, 'webglcontextrestored');
    again.restoreContext();
    await restored;
    const background = empty();
    const swap = firstFrame(a);
    delete document.documentElement.dataset.windowHidden;
    const final = await swap;
    const current = !a.ahogeTex && a.rigName === 'last' && !direct.textures.has(model.layers.face) &&
      direct.textures.has(other.layers.face) && !a.style.backgroundImage;
    const tex = a.tex, program = direct.program, halo = direct.halo;
    const motion = createPetMotion(a, () => {});
    motion.showHistory(true);
    a.remove();
    c.remove();
    await flush();
    const released = empty() && !gl.isTexture(tex) && !gl.isProgram(program) && !a.getAnimations().length &&
      !gl.isTexture(halo.texture) && !gl.isProgram(halo.program);
    return {initial, first, second, final, lost, clean, sharedAlive, background, current, released};
  }
  const r = await inPetPage('motion', measure);
  assert.ok(r.initial.every(([area, color]) => area > 500 && color > 0));
  // Resampling from the compositor can round an individual channel by one.
  for (const [restored, original] of [[r.first,r.initial[0]], [r.second,r.initial[2]]]) {
    assert.ok(Math.abs(restored[0] - original[0]) <= 2 && restored[2] < .05, 'changed first restored frame ' + restored);
  }
  assert.ok(r.final[0] > 500 && r.final[2] > 2);
  for (const key of ['lost','clean','sharedAlive','background','current','released']) assert.ok(r[key], key);
});

test('Concurrent local pack readers share one fetch and cancel only the last obsolete request', async () => {
  async function measure() {
    const pack = await (await fetch('/avatars/wuwa/denia.json')).json();
    const requests = [];
    window.fetch = (url, {signal}) => new Promise(resolve => {
      requests.push({url, signal, finish:() => resolve({ok:true, json:() => pack})});
    });
    const add = () => {
      const el = document.createElement('bot-avatar');
      el.pack = 'shared.json';
      document.body.append(el);
      return el;
    };
    const one = add(), two = add();
    one.remove();
    const shared = requests.length === 1 && !requests[0].signal.aborted;
    const ready = new Promise(ok => two.addEventListener('load', ok, {once:true}));
    requests[0].finish();
    await ready;
    const valid = !!two.tex && !!two.eyesTex;
    two.pack = 'obsolete.json';
    two.remove();
    requests[1].finish();
    await new Promise(ok => setTimeout(ok, 0));
    return {shared, valid, aborted:requests[1].signal.aborted, stale:!!BotAvatar.packs['obsolete.json'] || !!two.tex};
  }
  assert.deepEqual(await inPetPage([], measure), {shared:true, valid:true, aborted:true, stale:false});
});

test('Home coalesces gaze, rejects stale replies and retires the previous character’s gesture', async () => {
  async function measure() {
    const html = await (await fetch('/apps/desktop/src/settings.html')).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const node of doc.querySelectorAll('script,link,style,iframe,source')) node.remove();
    for (const node of doc.querySelectorAll('[src]')) node.removeAttribute('src');
    document.body.replaceChildren(...doc.body.children);
    const $ = id => document.getElementById(id);
    const pet = $('companion'), box = $('petbox'), home = $('tab-home');
    const events = {}, actions = [], replies = [];
    let gaze = 0;
    const look = pet.lookAt.bind(pet);
    pet.lookAt = (...args) => { gaze++; look(...args); };
    window.ShoreKinetics = {isReduced:()=>false, A:(el,f,o)=>el.animate(f,o), E:{out:'ease-out'}};
    window.Shore = {icon:()=>'', install:()=>({identify(){}}), captureScene:()=>null};
    window.Lettering = {render(el,text){el.textContent=text;}};
    window.TideObjects = {install(){}};
    window.SeaParticles = {scene(){}};
    window.installShoreBook = () => ({identify(){}, link:{act:()=>new Promise(ok=>replies.push(ok))}});
    const api = {
      action:async (_,o) => actions.push(o.clip),
      getModel:async id => (await fetch('/avatars/wuwa/'+id+'.json')).json(),
      onVisibility(fn){ events.visible = fn; }, onRenderPause(fn){ events.pause = fn; },
    };
    const app = createCompanion({api, getPortrait:async()=>null});
    const characters = ['denia','camellya'].map(id=>({id, name:id, greet:id, packVersion:1}));
    async function show(character) {
      const ready = new Promise(ok=>pet.addEventListener('load',ok,{once:true}));
      await app.render({current:{character}, characters});
      await ready;
    }
    const frame = () => new Promise(requestAnimationFrame);
    const send = (el,type,x) => el.dispatchEvent(new PointerEvent('pointer'+type,
      {bubbles:true, pointerId:2, isPrimary:true, clientX:x, clientY:30, button:0}));
    await show('denia');
    box.setPointerCapture = () => {};
    for (let i=0; i<80; i++) send(home,'move',i);
    await frame();
    send(home,'move',100);
    send(home,'leave',122);
    await frame();
    const gazeStopped = gaze === 1 && !pet.following;
    for (let i=0; i<2; i++) { send(box,'down',120); send(box,'up',120); }
    send(box,'down',120);
    for (const x of [152,87,152]) send(box,'move',x);
    send(box,'up',152);
    replies[1]({reply:'latest'});
    replies[0]({reply:'late'});
    await frame();
    const response = $('shoreLine').textContent;
    app.quiet(true);
    $('imActs').lastElementChild.click();
    await show('camellya');
    replies.at(-1)({reply:'old character'});
    await frame();
    const switched = !pet.layers.action && $('shoreLine').textContent === 'camellya';
    const root = document.documentElement;
    root.classList.add('journal-open');
    window.dispatchEvent(new Event('pet-page'));
    const portrait = pet.printPortrait()?.startsWith('data:image/png');
    await Promise.resolve();
    const retired = pet.suspended && !pet.tex && !pet.surface.program;
    const reopened = new Promise(ok=>pet.addEventListener('load',ok,{once:true}));
    root.classList.remove('journal-open');
    window.dispatchEvent(new Event('pet-page'));
    await reopened;
    let finish;
    api.getModel = () => new Promise(ok => { finish = ok; });
    const delayed = app.render({current:{character:'denia'}, characters});
    const waiting = pet.suspended && !pet.surface.frame && !pet.blinkTimer;
    await show('camellya');
    finish(null);
    await delayed;
    const latest = !pet.suspended && !!pet.tex && $('shoreLine').textContent === 'camellya';
    events.pause(true);
    const paused = pet.suspended && !pet.surface.frame && !pet.blinkTimer && !pet.breathTimer;
    events.visible(false);
    events.pause(false);
    return {actions, gazeStopped, response, switched, portrait, retired, waiting, latest, paused, hidden:pet.suspended};
  }
  const r = await inPetPage(['motion','companion'], measure);
  assert.deepEqual(r.actions, ['cheek', 'cuddle', 'snack']);
  assert.equal(r.response, 'latest');
  assert.ok(r.gazeStopped && r.switched && r.paused && r.hidden);
  assert.ok(r.portrait && r.retired && r.waiting && r.latest);
});

test('Local speech deduplicates requests and cuts smoothly through attack, sustain and release', async () => {
  async function measureVoice() {
    const cases = [], urls = [];
    for (const cutoff of [0, .005, .06, .092]) {
      const sr = 48000;
      const ctx = new OfflineAudioContext(1, Math.round(sr*.16), sr);
      const buf = ctx.createBuffer(1, sr*.1, sr);
      buf.getChannelData(0).fill(1);
      const player = createVoicePlayer({
        request:async (url, opts) => {
          urls.push([new URL(url).origin, opts.redirect]);
          return {ok:true, arrayBuffer:() => new ArrayBuffer(1)};
        },
        amplitude() {},
        context:() => ({
          get currentTime() { return ctx.currentTime; },
          state:'running', decodeAudioData:() => buf, destination:ctx.destination,
          createBufferSource:() => ctx.createBufferSource(),
          createGain:() => ctx.createGain(), createAnalyser:() => ctx.createAnalyser(),
        }),
      });
      await player.speak('sovits','[happy]Hi');
      await player.speak('sovits','Hi');
      const wait = cutoff ? ctx.suspend(cutoff) : null;
      const rendered = ctx.startRendering();
      if (wait) { await wait; player.stop(); await ctx.resume(); }
      const pcm = (await rendered).getChannelData(0);
      let edge = 0, last = 0;
      for (let i=1; i<pcm.length; i++) {
        edge = Math.max(Math.abs(pcm[i]-pcm[i-1]), edge);
        if (pcm[i] > .001) last = i;
      }
      cases.push({cutoff, peak:Math.max(...pcm), first:pcm[0], last:last/sr, edge});
      player.stop();
    }
    return {cases, urls};
  }
  const {cases, urls} = await inPetPage('voice', measureVoice);
  assert.deepEqual(urls, cases.map(() => ['http://127.0.0.1:9880','error']));
  for (const {cutoff, peak, first, last, edge} of cases) {
    assert.ok(peak > .2 && peak <= 1 && first === 0 && edge < .003, 'click at '+cutoff);
    assert.ok(Math.abs(last - (cutoff ? Math.min(.1, cutoff+.018) : .1)) < .004);
  }
});

test('Superseded speech cannot leak through a late decode, scheduled start or quiet-mode change', async () => {
  async function measure() {
    const rate = 48000, graph = new OfflineAudioContext(1, rate * .25, rate);
    const signals = [], levels = [], nodes = [];
    let release, decoding;
    const pending = new Promise(ok => { decoding = ok; });
    const track = node => {
      const drop = node.disconnect.bind(node);
      node.drops = 0;
      node.disconnect = () => { node.drops++; drop(); };
      nodes.push(node);
      return node;
    };
    const audio = {
      state:'running', destination:graph.destination, get currentTime() { return graph.currentTime; },
      createBufferSource:() => track(graph.createBufferSource()),
      createGain:() => track(graph.createGain()),
      createAnalyser() {
        const node = track(graph.createAnalyser());
        node.getFloatTimeDomainData = samples => samples.fill(.25);
        return node;
      },
      decodeAudioData(name) {
        const buffer = graph.createBuffer(1, rate * .12, rate);
        buffer.getChannelData(0).fill(name === 'latest' ? -.5 : 1);
        if (name !== 'late') return buffer;
        decoding();
        return new Promise(ok => { release = () => ok(buffer); });
      },
    };
    const player = createVoicePlayer({
      context:() => audio, amplitude:x => levels.push(x),
      request:async (url, {signal}) => {
        signals.push(signal);
        return {ok:true, arrayBuffer:() => new URL(url).searchParams.get('text')};
      },
    });
    const speak = text => player.speak('sovits', text);
    const late = speak('late');
    await pending;
    await speak('first');
    release();
    await late;
    const detached = signals[0].aborted && nodes.length === 3 && levels.at(-1) > 0;
    const cut = graph.suspend(.04);
    const rendering = graph.startRendering();
    await cut;
    document.documentElement.dataset.motion = 'off';
    await Promise.resolve();
    const quiet = levels.at(-1) === 0;
    const oldEnd = nodes[0].onended;
    await speak('replaced before start');
    await speak('latest');
    oldEnd();
    const current = signals[1].aborted && signals[2].aborted && !signals[3].aborted;
    await graph.resume();
    const data = (await rendering).getChannelData(0);
    player.stop();
    let edge = 0;
    for (let i=1; i<data.length; i++) edge = Math.max(edge, Math.abs(data[i] - data[i-1]));
    const at = seconds => data[Math.round(rate * seconds)];
    return {detached, quiet, current, edge, first:at(.025), latest:at(.085), tail:at(.2),
      drops:nodes.map(n => n.drops), silence:levels.at(-1)};
  }
  const r = await inPetPage('voice', measure);
  assert.ok(r.detached && r.quiet && r.current);
  assert.ok(r.first > .9 && r.latest < -.45 && r.tail === 0 && r.edge < .003, JSON.stringify(r));
  assert.deepEqual(r.drops, Array(9).fill(1));
  assert.equal(r.silence, 0);
});

function setupScore() {
  document.body.innerHTML = '<div id="openingMusic"><button data-value="off"></button><button data-value="normal"></button><button data-value="soft"></button></div>' +
    '<template id="openingSoundToggle"><button></button></template>' +
    '<div id="v37-opening" class="cape"><i class="boot-progress"></i><button></button></div>';
  localStorage.setItem('shore-opening-music','off');
  window.settingsAPI = { onMusic(fn) { this.radio = fn; } };
}

test('Muted openings stay idle, rapid switches do not stack cues and removing the opening closes its context', async () => {
  async function measureScore() {
    const frames = new Set(), tracks = [];
    let serial = 0, closed = 0, started = 0, disconnected = 0, suspended = 0;
    window.requestAnimationFrame = () => { frames.add(++serial); return serial; };
    window.cancelAnimationFrame = id => frames.delete(id);
    const sr = 48000;
    const offline = new OfflineAudioContext(1, sr / 2, sr);
    const recording = offline.createBuffer(1, sr / 2, sr);
    recording.getChannelData(0).fill(1);
    window.AudioContext = class {
      state = 'running';
      destination = offline.destination;
      get currentTime() { return offline.currentTime; }
      decodeAudioData() { return recording; }
      createGain() { return offline.createGain(); }
      createBufferSource() {
        const src = offline.createBufferSource();
        const disconnect = src.disconnect.bind(src);
        src.disconnect = () => { disconnected++; disconnect(); };
        started++;
        return src;
      }
      async suspend() { this.state = 'suspended'; suspended++; }
      async close() { this.state = 'closed'; closed++; }
    };
    settingsAPI.openingTrack = async id => { tracks.push(id); return new ArrayBuffer(1); };
    const root = document.getElementById('v37-opening');
    const clock = {isPlaying:()=>true, time:0, duration:.5};
    const select = v => document.querySelector('[data-value="'+v+'"]').click();
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));
    ShoreOpeningScore.start(clock);
    ShoreOpeningScore.start(clock);
    const silent = !tracks.length && !frames.size && root.querySelectorAll('button').length === 2;
    select('normal');
    await flush();
    const warming = !frames.size && !started;
    clock.time = .01;
    root.querySelector('.boot-progress').style.transform = 'scaleX(.02)';
    await flush();
    const stop = offline.suspend(.16);
    const rendering = offline.startRendering();
    await stop;
    select('off');
    select('normal');
    select('off');
    const muteFrames = frames.size;
    await offline.resume();
    const pcm = (await rendering).getChannelData(0);
    await flush();
    const suspendedOnMute = suspended;
    root.remove();
    await flush();
    let edge = 0;
    for (let i = 1; i < pcm.length; i++) edge = Math.max(edge, Math.abs(pcm[i] - pcm[i-1]));
    return {silent, warming, tracks, started, disconnected, closed, muteFrames, suspendedOnMute, edge,
      level:pcm[Math.round(sr*.14)], tail:pcm[Math.round(sr*.19)], frames:frames.size};
  }
  const r = await inPetPage('opening-score', measureScore, setupScore);
  assert.ok(r.silent && r.warming && r.muteFrames === 0 && r.frames === 0);
  assert.deepEqual(r.tracks, ['cape']);
  assert.ok(r.level > .8 && r.edge < .002 && r.tail === 0);
  assert.deepEqual([r.started, r.disconnected, r.suspendedOnMute, r.closed], [1, 1, 1, 1]);
});

test('A replay waits for its predecessor, cancels stale decodes and drains a frozen audio clock', async () => {
  async function measure() {
    const contexts = [], nodes = [], sources = [], tracks = [], frames = new Set();
    const flush = () => new Promise(ok => setTimeout(ok, 0));
    let frame = 0, finishDecode;
    window.requestAnimationFrame = () => { frames.add(++frame); return frame; };
    window.cancelAnimationFrame = id => frames.delete(id);
    const node = () => {
      const result = {drops:0, connect:next => next, disconnect() { this.drops++; }};
      nodes.push(result);
      return result;
    };
    window.AudioContext = class {
      state = 'running';
      currentTime = 0;
      closed = 0;
      constructor() { contexts.push(this); }
      decodeAudioData(name) {
        if (name !== 'classic') return {duration:4};
        return new Promise(ok => { finishDecode = () => ok({duration:4}); });
      }
      createGain() {
        return Object.assign(node(), {gain:{setValueAtTime(){}, linearRampToValueAtTime(){},
          cancelScheduledValues(){}, setTargetAtTime(){}}});
      }
      createBufferSource() {
        const source = Object.assign(node(), {
          start(_when, offset) { this.offset = offset; }, stop(end) { this.cut = end; },
        });
        sources.push(source);
        return source;
      }
      async close() { this.closed++; this.state = 'closed'; }
      async suspend() { this.state = 'suspended'; }
      async resume() { this.state = 'running'; }
    };
    settingsAPI.openingTrack = async edit => { tracks.push(edit); return edit; };
    const start = (time, classic = false) => ShoreOpeningScore.start({time, duration:4, isPlaying:()=>true}, {classic});
    document.querySelector('[data-value=normal]').click();
    start(.1, true);
    await flush();
    start(.2);
    await flush();
    finishDecode();
    await flush();
    contexts[1].currentTime = .075;
    start(.3);
    start(.4);
    await flush();
    const waiting = !frames.size && sources.length === 1 && sources[0].cut > .075;
    const finish = sources[0].onended;
    finish();
    finish();
    await flush();
    const latest = sources.length === 2 && sources[1].offset === .4 && frames.size === 1;
    contexts[2].currentTime = .02;
    // A stopped device can lose the ended event altogether.
    document.documentElement.dataset.motion = 'off';
    await new Promise(ok => setTimeout(ok, 190));
    start(.5);
    delete document.documentElement.dataset.motion;
    settingsAPI.radio({playing:true});
    start(.6);
    await flush();
    return {waiting, latest, tracks, frames:frames.size, closed:contexts.map(c=>c.closed),
      drops:nodes.map(n=>n.drops), buttons:document.querySelectorAll('#v37-opening button').length};
  }
  const r = await inPetPage('opening-score', measure, setupScore);
  assert.ok(r.waiting && r.latest);
  assert.deepEqual(r.tracks, ['classic','cape','cape']);
  assert.deepEqual(r.closed, [1,1,1]);
  assert.deepEqual(r.drops, Array(6).fill(1));
  assert.equal(r.frames, 0);
  assert.equal(r.buttons, 1);
});
