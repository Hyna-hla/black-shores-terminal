import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const root=new URL('../apps/desktop/src/cursor-cat/',import.meta.url);
const {normalizeSettings}=require('../apps/desktop/src/settings.cjs');
const {sanitizeSettingsPatch}=require('../apps/desktop/src/control.cjs');
const {palActions,quietFor}=require('../apps/desktop/src/cursor-cat/modes.cjs');
const PalRig=require('../apps/desktop/src/cursor-cat/pals-rig.js');
const {rig,clips,pins,sheet}=PalRig;

function fixture(id,scale,preview=false,calm=false){
  const ctx=vm.createContext({matchMedia:()=>({matches:calm})});
  ctx.window=ctx;
  for(const file of ['cat','yarn','paper','pals-rig','pals','scene']){
    vm.runInContext(readFileSync(new URL(file+'.js',root),'utf8'),ctx,{filename:file+'.js'});
  }
  const scene=new ctx.CursorCatScene(1200,810,id,scale,preview);
  scene.workArea={x:42,y:26,width:1158,height:739};
  let now=0;
  const input=(action,x=515,y=344)=>scene.input({x,y,action,delta:120},now);
  const step=ms=>{
    const until=now+ms;
    while(now<until){
      now=Math.min(now+16,until);scene.step(now);
      const p=scene.pose;
      assert.ok(Number.isFinite(p.x+p.y+p.pose.yaw+p.pose.phase));
      assert.ok(p.x>=42&&p.y>=26&&p.x<=1200&&p.y<=765);
      assert.equal(!!scene.ball,false);
    }
    return scene.state;
  };
  input();step(1950);
  return {scene,input,step,pin:(mode,corner)=>scene.pinTo(mode,corner,now),
    quiet:value=>scene.setQuiet(value,now)};
}

test('Cursor companions persist independently and reject cross-actor or malformed selections',()=>{
  const data={catCoat:'aemeath',catPins:{pig:'flip',aemeath:'console',phoebe:'wish'}};
  assert.deepEqual(sanitizeSettingsPatch(data,[]).clean,data);
  assert.deepEqual(normalizeSettings(data,[]).catPins,data.catPins);
  for(const bad of [{catPins:{pig:'console'}},{catPins:{aemeath:'flop'}},{catCoat:['pig']},{catCoat:'__proto__'}])
    assert.equal(sanitizeSettingsPatch(bad,[]).ok,false);
});

test('Quiet mode is per companion, including profiles with only the old Phoebe preference',()=>{
  const settings={catQuiet:{pig:true,aemeath:false},phoebeQuiet:true,catRightPlay:{aemeath:true,phoebe:true}};
  const saved=sanitizeSettingsPatch(settings,[]).clean;
  for(const coat of ['pig','aemeath','lucille','phoebe']){
    const profile=normalizeSettings({...saved,catCoat:coat},[]);
    assert.equal(quietFor(profile),coat==='pig'||coat==='phoebe');
    assert.equal(!!profile.catRightPlay[coat],coat==='aemeath'||coat==='phoebe');
  }
  assert.equal(quietFor(normalizeSettings({catCoat:'phoebe',phoebeQuiet:true},[])),true);
  for(const value of [true,[],null,{pig:1},{constructor:true},{phoebe:true},{absent:true}]){
    assert.equal(sanitizeSettingsPatch({catQuiet:value},[]).ok,false);
    assert.deepEqual(normalizeSettings({catQuiet:value},[]).catQuiet,{});
    if(!value?.phoebe){
      assert.equal(sanitizeSettingsPatch({catRightPlay:value},[]).ok,false);
      assert.deepEqual(normalizeSettings({catRightPlay:value},[]).catRightPlay,{});
    }
  }
});

for(const id of ['pig','aemeath']){
  test(id+' follows a level pointer sweep without waiting for a head rub',()=>{
    for(const scale of [.56,.78,1]){
      const {scene,input,step}=fixture(id,scale),start=scene.pose.x;
      for(let i=1;i<=12;i++){input(null,515+2.5*i,344);step(16)}
      assert.equal(scene.state,'walk');
      assert.ok(scene.pose.x-start>8);
    }
  });
  test(id+' accepts a deliberate rub from rest, rejects noise and releases on click, travel and timeout',()=>{
    for(const scale of [.56,.78,1]){
      const {scene,input,step,quiet}=fixture(id,scale);
      const x=scene.pose.x-(id==='pig'?13:0)*scale,y=scene.pose.y-32*scale;
      const sweep=dx=>{input(null,x+dx*scale,y);return step(75)};
      for(const dx of [-19,-9,4,12,21,19,22,18])assert.notEqual(sweep(dx),'pet');
      assert.equal(sweep(-13),'pet');
      step(235);assert.ok(scene.pose.pose.rub>.85);
      assert.ok(Math.abs(scene.pose.x-x)<14*scale);
      input('left',x,y);assert.equal(step(100),'touch');input('up',x,y);step(57);
      input('left',x,y);input('up',x,y);assert.equal(step(130),'catch');
      input('left',x,y);input('up',x,y);assert.equal(step(130),'touch');
      step(1700);input(null,515,344);step(1700);
      for(const dx of [-19,21,-19])sweep(dx);
      assert.equal(scene.state,'pet');
      input(null,342,215);assert.equal(step(80),'walk');
      assert.equal(scene.cat.pet,null);
      assert.equal(step(600),'idle');
      assert.ok(Math.abs(scene.pose.x-342-(id==='pig'?76:63)*scale)<1);
      input(null,515,344);step(1600);
      for(const dx of [-19,21,-19])sweep(dx);
      assert.equal(scene.state,'pet');
      step(1870);assert.equal(scene.cat.pet,null);
      quiet(true);input(null,515,344);step(1600);
      for(const dx of [-19,21,-19])assert.notEqual(sweep(dx),'pet');
      input('right');assert.ok(!scene.cat.special);
      input(id==='pig'?'hungry':'cool');assert.equal(step(220),id==='pig'?'hungry':'cool');
    }
  });
  test(id+' changes sides around the cursor, keeps a stable edge and respects reduced motion',()=>{
    for(const calm of [false,true]){
      const {scene,input,step}=fixture(id,1,false,calm);
      const edge=scene.cat.bounds().r-78;
      input(null,edge-6,340);step(720);input(null,edge+2,340);
      for(let i=0;i<17;i++){
        input(null,edge+(i%2?3:-3),340);step(16);
        assert.equal(scene.cat.side,-1);
        if(calm)assert.ok(!scene.cat.cross);
        else assert.ok(Math.hypot(scene.pose.x-edge,scene.pose.y-340)>52);
      }
      step(1500);
      const {x,y}=scene.pose;
      for(const dx of [-16,18,-16]){input(null,x+dx,y-31);step(90)}
      assert.equal(scene.state==='pet',!calm);
      input('left');input(null,740,224);step(190);
      assert.equal(scene.state,'drag');assert.ok(!scene.cat.cross&&!scene.cat.pet);
    }
  });
  test(id+' responds to clicks, drag, wheel and right click, then releases control at every size',()=>{
    for(const scale of [.56,.78,1]){
      const {scene,input,step}=fixture(id,scale);
      assert.equal(scene.pose.rest,1);
      input('left');assert.equal(step(105),'touch');input('up');step(50);
      input('left');assert.equal(step(110),'catch');
      input(null,623,377);assert.equal(step(110),'drag');
      input('up',623,377);assert.equal(step(600),'idle');
      input('right');assert.equal(step(160),id==='pig'?'flop':'console');
      input('wheel');assert.equal(step(315),id==='pig'?'flip':'leap');
      input('left');assert.equal(step(120),'touch');input('up');
      for(const [x,y] of [[0,0],[1200,810],[0,810],[1200,0]]){
        input(null,x,y);step(800);
        const p=scene.pose;
        assert.ok(p.x>=42+54*scale&&p.x<=1200-54*scale);
        assert.ok(p.y>=26+68*scale&&p.y<=765-68*scale);
      }
    }
  });
  test(id+' previews each one-shot and pins only its own actions, without retaining a held paw',()=>{
    const {scene,input,step,pin}=fixture(id,.78,true);
    assert.deepEqual(palActions(id),Object.keys(clips[id]));
    for(const [action,d] of Object.entries(clips[id])){
      input(action);assert.equal(step(90),action);assert.equal(step(d*1000+260),'idle');
    }
    for(const action of pins[id]){
      input('left');pin(action,'right');step(450);
      const {x,y}=scene.pose;
      input('right',960,641);input('wheel',912,253);input('left',0,0);
      step(clips[id][action]*1000+730);
      assert.equal(scene.state,action);assert.equal(scene.cat.motion.stroke,null);
      assert.ok(Math.hypot(x-scene.pose.x,y-scene.pose.y)<1.5);
      pin('','right');input(null);assert.equal(step(680),'idle');
    }
    scene.coat=id==='pig'?'aemeath':'pig';step(170);
    assert.equal(scene.cat.id,scene.coat);
    scene.coat='black';assert.equal(scene.cat.motion,undefined);
  });
  test(id+' keeps the supporting feet of the skinned mesh on the ground through a stride',()=>{
    const ctx=vm.createContext({document:{currentScript:{src:''}},PalRig});
    ctx.window=ctx;
    vm.runInContext(readFileSync(new URL('pals-render.js',root),'utf8'),ctx);
    const {p,get,pos}=require('../tools/phoebe/read.cjs')(new URL(id+'.glb',root));
    const joints=get(p.attributes.JOINTS_0),weights=get(p.attributes.WEIGHTS_0);
    const feet=new Map();
    for(let i=0;i<pos.length/3;i++){
      const name=rig[id][joints[4*i]][0];
      if(!/^(Fore|Hind|Foot)/.test(name))continue;
      if(!feet.has(name))feet.set(name,[]);
      feet.get(name).push(i);
    }
    assert.equal(feet.size,id==='pig'?4:2);
    for(const run of [0,1])for(let step=0;step<32;step++){
      const f=PalRig.sample(id,'',step/32,{walk:1,run,phase:Math.PI*step/16,
        travel:run?(id==='pig'?.465:.39):.296});
      f.elevation=f.yaw=0;
      const m=ctx.PalRenderer.project(id,f);
      // Bone origins can look planted even when a weighted sole is floating.
      const soles=Array.from(feet.values(),vertices=>{
        let lowest=Infinity;
        for(const i of vertices){
          let y=0;
          for(let k=4*i;k<4*i+4;k++){
            const j=16*joints[k];
            y+=weights[k]*(m[j+1]*pos[3*i]+m[j+5]*pos[3*i+1]+m[j+9]*pos[3*i+2]+m[j+13]);
          }
          lowest=Math.min(lowest,y);
        }
        return (lowest+rig[id][0][3])*f.size;
      }).sort((a,b)=>a-b);
      const support=soles.slice(0,id==='pig'?2:1);
      assert.ok(support.every(y=>Math.abs(y)<.8),`run=${run} step=${step} offsets=${support}`);
    }
  });
  test(id+' ships coherent GLB skin, named performance tracks and a complete offline fallback',()=>{
    const data=readFileSync(new URL(id+'.glb',root));
    const doc=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
    assert.equal(data.readUInt32LE(8),data.length);
    const p=doc.meshes[0].primitives[0],a=doc.accessors;
    assert.ok(a[p.indices].count/3<70000);
    assert.deepEqual(doc.skins[0].joints.map(k=>doc.nodes[k].name),rig[id].map(b=>b[0]));
    for(const key of ['idle','walk',...Object.keys(clips[id])])
      assert.ok(doc.animations.some(c=>c.name===key&&c.channels.length>4),key);
    const {get}=require('../tools/phoebe/read.cjs')(new URL(id+'.glb',root));
    const weights=get(p.attributes.WEIGHTS_0),joints=get(p.attributes.JOINTS_0);
    for(let j=0;j<weights.length;j+=4){
      const sum=weights[j]+weights[j+1]+weights[j+2]+weights[j+3];
      assert.ok(Math.abs(sum-1)<1e-5&&joints[j]<rig[id].length);
    }
    for(const page of ['fallback','actions']){
      const webp=readFileSync(new URL(id+'-'+page+'.webp',root));
      let frames=0;
      for(const entry of Object.values(sheet.frames[id])){
        if(entry.page!==page)continue;
        assert.equal(entry.first,frames);
        frames+=entry.count;
      }
      assert.equal(webp.toString('ascii',12,16),'VP8X');
      assert.deepEqual([webp.readUIntLE(24,3)+1,webp.readUIntLE(27,3)+1],
        [sheet.columns*sheet.cell,Math.ceil(frames/sheet.columns)*sheet.cell]);
    }
  });
}
