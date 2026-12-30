import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function scene(name, size=1, calm=false, nativeMenu=false){
  const env=vm.createContext({matchMedia:()=>({matches:calm})});
  env.window=env;
  for(const file of ['cat','yarn','maodie','yaya-cloth','yaya-tracks','yaya','lucille-clips','lucille','paper','pals-rig','pals','scene']){
    const src=new URL('../apps/desktop/src/cursor-cat/'+file+'.js',import.meta.url);
    vm.runInContext(readFileSync(src,'utf8'),env,{filename:file+'.js'});
  }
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
test('Wheel packets preserve the held grip, and quiet mode releases it without re-arming',()=>{
  for(const coat of companions){
    const {c,at,advance}=scene(coat,.78);
    advance(500);
    at('left');at(null,480,515);advance(180);
    at('wheel');advance(80);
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

for(const name of ['lucille','yaya']){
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
