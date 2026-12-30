import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const root=new URL('../apps/desktop/src/cursor-cat/',import.meta.url);
const sources=['cat','yarn','paper','phoebe-light','phoebe-games','phoebe','scene'].map(name=>new vm.Script(
  readFileSync(new URL(name+'.js',root),'utf8'),{filename:name+'.js'}));

function session({scale=.78,hz=60,preview=false,calm=false,quiet=false,auto=true,x=521,y=350}={}){
  const env=vm.createContext({Image:class{},URL,matchMedia:()=>({matches:calm}),
    document:{currentScript:{src:new URL('phoebe.js',root).href},createElement:()=>({}),head:{append(){}}}});
  env.window=env;
  for(const s of sources)s.runInContext(env);
  const c=new env.CursorCatScene(1280,720,'phoebe',scale,preview);
  c.workArea={x:15,y:0,width:1265,height:676};c.phoebeQuiet=quiet;c.phoebeSit=auto;
  let now=0;
  const input=(action,px=c.x,py=c.y,delta=120)=>c.input({x:px,y:py,action,delta},now);
  input(null,x,y);c.step(0);
  const advance=(ms,fn)=>{
    const begin=now,end=begin+ms;
    while(now<end){
      now=Math.min(now+1000/hz,end);
      fn?.((now-begin)/ms,input);
      c.step(now);
      assert.ok(Number.isFinite(c.pose.x+c.pose.y));
      if(c.coat==='phoebe')assert.ok(Number.isFinite(c.pose.pose.hit.yaw+c.pose.pose.time));
    }
    return c.pose;
  };
  const circle=(rad,dir=1,duration=820)=>advance(duration,(f,move)=>{
    const a=2*Math.PI*f*dir;
    move(null,x+rad*(Math.cos(a)-1),y+rad*Math.sin(a));
  });
  return {c,advance,input,circle,now:()=>now};
}

test('Phoebe recognizes a closed loop at different sampling rates, both directions, and only once',()=>{
  for(const hz of [30,60,144,240])for(const dir of [-1,1]){
    const a=session({hz});
    a.advance(550);
    a.circle(57,dir);
    assert.equal(a.c.state,'wish',hz+' Hz');
    const start=a.c.cat.special.start;
    a.circle(62,dir);
    assert.equal(a.c.cat.special.start,start);
    a.advance(2450);
    assert.equal(a.c.state,'idle');
  }
  for(const [hz,radius,ms] of [[144,104,1010],[120,151,1550],[240,166,1180]]){
    const a=session({hz});a.advance(510);
    a.circle(radius,-1,ms);
    assert.equal(a.c.state,'wish',hz+' Hz, diameter '+radius*2);
  }
});

test('Small tremors, an open arc, a drag, and scrolling noise cannot launch a performance',()=>{
  const a=session();
  a.circle(9);
  a.advance(700,(f,move)=>move(null,420+82*Math.cos(f*4.4),350+62*Math.sin(f*4.4)));
  assert.equal(a.c.cat.special,undefined);
  a.input('left');a.circle(73);assert.equal(a.c.state,'drag');
  for(let j=0;j<9;j++)a.input('wheel');
  assert.equal(a.c.cat.motion.stroke.held,true);
  a.input('up');a.advance(820);
  for(let j=0;j<35;j++)a.input('wheel',undefined,undefined,j%2?120:-120);
  a.advance(1200);
  for(let j=0;j<40;j++)a.input('wheel',undefined,undefined,3);
  a.advance(70);
  assert.equal(a.c.state,'idle');
  for(let j=0;j<7;j++)a.input('wheel');
  assert.equal(a.advance(200).state,'shoo');
  a.input('left');a.input('up');a.advance(640);
  a.advance(620);
  for(const dx of [0,80,-30,110,-60,80]){
    a.input(null,520+dx,350);a.advance(60);
  }
  assert.equal(a.c.state,'rainbow');
});

test('The hand meets the pointer, a double tap cups both hands and dragging pulls a short thread',()=>{
  for(const scale of [.56,.78,1]){
    const a=session({scale});a.advance(800);
    a.input('left');a.advance(35);a.input('up');
    let p=a.advance(122);
    assert.equal(p.state,'touch');
    assert.ok(Math.abs(p.pose.hit.aimX+34)<1&&Math.abs(p.pose.hit.aimY-4.4)<1.2);
    assert.ok(p.pose.hit.wink<-.85);
    a.input('left');a.advance(40);a.input('up');
    p=a.advance(121);
    assert.equal(p.state,'catch');
    assert.ok(Math.abs(p.pose.hit.aimX)<1.1&&Math.abs(p.pose.hit.aimY-16)<1.3);
    a.advance(720);a.input('left');
    p=a.advance(710,(f,move)=>move(null,521+130*f,350+60*f));
    assert.equal(p.state,'drag');assert.ok(Math.abs(p.pose.hit.aimX)>46);
    a.input('up');assert.ok(a.advance(133).pose.hit.fly?.u>0);
    a.advance(570);assert.equal(a.c.pose.pose.hit.fly,undefined);
    assert.equal(a.c.cat.motion.stroke,null);assert.equal(a.c.state,'idle');
  }
});

test('A seated companion allows the approach and rub, then releases the chair after leaving',()=>{
  const a=session({hz:30});
  const p=a.advance(19700);
  assert.equal(p.state,'sit');assert.ok(a.c.cat.special.auto);
  const {x,y,scale:s}=p;
  a.advance(250,(f,move)=>move(null,521+(x-521)*f,350+(y-40*s-350)*f));
  a.advance(450,(f,move)=>move(null,x+s*25*Math.sin(f*6.28),y-40*s));
  assert.equal(a.c.state,'pat');assert.ok(a.c.pose.pose.hit.pat>.95);
  assert.ok(Math.hypot(a.c.pose.x-x,a.c.pose.y-y)<1);
  a.advance(1600);assert.equal(a.c.state,'sit');
  a.input(null,960,525);a.advance(480);
  assert.equal(a.c.pose.pose.clip,'Idle');assert.equal(a.c.cat.special,null);
  const b=session({auto:false,hz:30});b.advance(21100);assert.equal(b.c.state,'idle');
});

test('The hat is reachable from both bottom corners and a shake can begin while standing up',()=>{
  for(const x of [0,1279])for(const scale of [.56,1]){
    const a=session({x,y:719,scale,hz:30});
    const p=a.advance(19600);
    a.advance(400,(u,move)=>move(null,x+(p.x-x)*u,719+(p.y-37*scale-719)*u));
    a.advance(275,(u,move)=>move(null,p.x+scale*26*u,p.y-37*scale));
    assert.equal(a.c.state,'pat');
  }
  const a=session({scale:1,hz:60});a.advance(19500);
  a.input(null,521,376);a.advance(34);
  assert.equal(a.c.cat.special?.seated,undefined);
  a.advance(535,(u,move)=>move(null,521+49*Math.sin(4.3*Math.PI*u),376));
  assert.equal(a.c.state,'rainbow');
});

test('Quiet following, motion preference and explicitly requested actions are independent',()=>{
  for(const options of [{quiet:true},{calm:true}]){
    const a=session(options);
    a.circle(72);a.advance(620);
    for(let i=0;i<9;i++)a.input('wheel');
    a.advance(100);assert.equal(a.c.state,'idle');
    a.input('left');a.input('up');a.advance(140);
    if(options.quiet)assert.equal(a.c.state,'idle');
    else assert.equal(Math.abs(a.c.pose.pose.hit.wink),0);
    a.input('wish');assert.equal(a.advance(500).state,'wish');
    a.input('right');const p=a.advance(330);
    assert.equal(p.state,'dodge');assert.ok(p.opacity<.43);
    a.input(null,820,576);const q=a.advance(320);
    assert.ok(Math.hypot(q.x-p.x,q.y-p.y)<2);
    a.advance(2500);assert.equal(a.c.state,'idle');assert.ok(a.c.pose.opacity>.98);
  }
});

test('Corners stay inside the display work area. Pin, unpin, size changes and actor changes reset input',()=>{
  for(const [x,y] of [[0,0],[1279,0],[1279,719],[0,719]]){
    const a=session({x,y,scale:1});
    for(const action of ['left','up','right','wish','rainbow','shoo','sit']){
      a.input(action);
      const p=a.advance(380);
      assert.ok(p.x>=69&&p.x<=1226&&p.y>=68&&p.y<=608,action);
      if(action==='rainbow')assert.ok(p.x<=1168);
    }
    a.c.pinTo('wish','right',a.now());a.advance(1300);const p=a.c.pose;
    a.input('left',40,20);a.input('right',400,250);a.advance(4400);
    assert.equal(a.c.state,'wish');assert.ok(Math.abs(p.x-a.c.pose.x)<1.5);
    a.c.pinTo('','left',a.now());a.input(null,320,260);a.advance(850);
    assert.equal(a.c.state,'idle');a.input('left');a.c.resize(1280,720,.56);
    a.advance(620);assert.equal(a.c.cat.motion.stroke,null);
    a.c.coat='black';a.advance(40);assert.equal(a.c.cat.motion,undefined);
  }
});

test('Settings accept only the correct actor and boolean. GLB and software atlas carry the new performance',()=>{
  const settings=require('../apps/desktop/src/settings.cjs'),control=require('../apps/desktop/src/control.cjs');
  assert.equal(settings.normalizeSettings({},[]).phoebeQuiet,false);
  assert.equal(settings.normalizeSettings({phoebeQuiet:'true'},[]).phoebeQuiet,false);
  assert.equal(settings.normalizeSettings({phoebeQuiet:true},[]).phoebeQuiet,true);
  assert.equal(control.sanitizeSettingsPatch({phoebeQuiet:1},[]).ok,false);
  assert.equal(control.sanitizeSettingsPatch({catPins:{phoebe:'wish'},phoebeQuiet:false},[]).ok,true);
  assert.equal(control.sanitizeSettingsPatch({catPins:{lucille:'wish'}},[]).ok,false);
  const glb=readFileSync(new URL('phoebe.glb',root));
  const model=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  assert.equal(model.skins[0].joints.length,23);
  assert.equal(model.animations.find(clip=>clip.name==='Wish').channels.length,47);
  // Inspect every authored key, including the generated tracks of new actions.
  const bin=28+glb.readUInt32LE(12);
  for(const a of model.animations){
    const channel=a.channels.find(c=>model.nodes[c.target.node].name==='Squint'&&c.target.path==='scale');
    const accessor=model.accessors[a.samplers[channel.sampler].output],v=model.bufferViews[accessor.bufferView];
    const at=bin+(v.byteOffset||0)+(accessor.byteOffset||0);
    const max=Math.max(...Array.from({length:accessor.count},(_,i)=>glb.readFloatLE(at+12*i)));
    assert.equal(max>.30,a.name==='Rainbow',a.name+' squint track');
  }
  for(const key of ['Bubble','BubblePop','Peek','PeekFound'])
    assert.equal(model.animations.find(a=>a.name===key).channels.length,47);
  const games=readFileSync(new URL('phoebe-games.webp',root));
  assert.deepEqual([games.readUIntLE(24,3)+1,games.readUIntLE(27,3)+1],[3510,1980]);
  const atlas=readFileSync(new URL('phoebe-fallback.webp',root));
  assert.equal(atlas.toString('ascii',12,16),'VP8X');
  assert.deepEqual([atlas.readUIntLE(24,3)+1,atlas.readUIntLE(27,3)+1],[3510,3600]);
  const ctx={window:{}};
  vm.runInNewContext(readFileSync(new URL('phoebe-anchors.js',root),'utf8'),ctx);
  assert.equal(ctx.window.PhoebeAnchors.length,396);
  for(const row of ctx.window.PhoebeAnchors){
    assert.equal(row.length,12);assert.ok(row.every(x=>Number.isFinite(x)&&Math.abs(x)<750));
  }
});

test('Games use real positions, resolve hits, time out, and release the cursor',()=>{
  for(const [action,win,miss,end] of [['bubble','pop','escape',5400],['peek','found','miss',7200]]){
    for(const scale of [.56,.78,1,2.15]){
      const a=session({scale,preview:scale>1,quiet:scale===.78,x:1210,y:2});
      a.input(action);const p=a.advance(1860),target=p.pose.hit.game.target;
      assert.equal(p.state,action);
      const x=p.x+scale*target.x,y=p.y+scale*target.y;
      assert.ok(x>=15&&x<=1280&&y>0&&y<676);
      a.input('left',20,450);a.input('up',20,450);a.advance(16);
      assert.equal(a.c.state,action);assert.ok(!a.c.cat.motion.stroke);
      a.input(scale===1?'left':null,x,y);
      assert.equal(a.advance(150).state,win);
      assert.ok(!a.c.down);
      a.advance(2390);assert.ok(!a.c.cat.game);
      a.input(action);assert.equal(a.advance(end-495).state,miss);
      a.advance(520);assert.ok(!a.c.cat.game);
      a.input(action);a.advance(500);a.input('right');a.advance(60);assert.ok(!a.c.cat.game);
    }
  }
});

test('Sitting can be interrupted during entrance, rest or standing without orphaned contact or props',()=>{
  for(const time of [180,870,1460,2940,4930]){
    const a=session();a.advance(790);a.input('sit');a.advance(time);
    a.input('left');a.advance(38);a.input('up');
    const p=a.advance(106);
    assert.ok(p.pose.hit.amount>.9);
    assert.ok(p.pose.clip==='Idle'||p.pose.hit.exiting);
    a.advance(719);assert.equal(a.c.state,'idle');assert.equal(a.c.cat.special,null);
    assert.equal(a.c.cat.motion.stroke,null);
  }
});

test('Touch replaces the hat hint on the first frame and adjacent double taps use disjoint pairs',()=>{
  const a=session({scale:1});
  a.input('sit');const p=a.advance(1520);
  a.input(null,p.x-18,p.y-35);a.advance(35);
  a.input(null,p.x+18,p.y-35);assert.equal(a.advance(117).state,'pat');
  const tap=()=>{a.input('left');a.input('up');return a.advance(17).state};
  assert.equal(tap(),'touch');
  a.advance(305);assert.equal(tap(),'catch');
  a.advance(135);assert.equal(tap(),'touch');
  a.advance(150);assert.equal(tap(),'catch');
  a.advance(530);assert.equal(tap(),'touch');
  a.advance(390);assert.equal(tap(),'touch');
});

test('Typing choreography takes precedence over cursor sparks and interrupted props are released',()=>{
  const a=session();a.advance(1100);
  const {c}=a;
  c.input({x:c.x,y:c.y,action:'type',paper:{origin:{x:585,y:302,w:13,h:13,pw:13,ph:13,bg:0xffffff,rgba:new Uint8Array(676)}}},a.now());
  a.advance(c.show.catchAt+187);assert.ok(c.show.caught);assert.equal(c.pose.pose.hit.paper,true);
  assert.ok(!c.pose.pose.hit.fly&&!c.ball);
  a.input('left',443,387);a.input('up');a.advance(733);
  assert.equal(c.show,null);assert.ok(!c.cat.motion.stroke&&!c.pose.pose.hit.fly);
});

test('Phoebe can perform on a desktop right press without overriding quiet mode or the held star',()=>{
  const {c,input,advance,now}=session();
  c.nativeMenu=c.rightPlay=true;
  input('right');assert.equal(advance(130).state,'rainbow');
  input('left');input(null,552,385);input('right');assert.equal(advance(160).state,'drag');
  input('up');c.setQuiet(true,now());input('right');
  assert.equal(advance(190).state,'dodge');
});

test('A non-interactive preview can be pinned, released and played without desktop inputs',()=>{
  const a=session({preview:true,auto:false});a.advance(480);
  a.input('right');assert.equal(a.advance(85).state,'rainbow');
  a.input('wheel');assert.equal(a.advance(95).state,'shoo');
  a.input('wish');assert.equal(a.advance(413).state,'wish');
  a.c.pinTo('sit','right',a.now());a.advance(1780);
  a.input('left');a.input('up');assert.equal(a.advance(900).state,'sit');
  a.c.pinTo('','right',a.now());a.advance(780);assert.equal(a.c.state,'idle');
});
