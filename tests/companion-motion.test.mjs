import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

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
