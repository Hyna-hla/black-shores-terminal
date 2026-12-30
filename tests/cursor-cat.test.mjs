import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { dispatchPacket } from '../apps/desktop/src/input-windows.cjs';
import { createInputCounts } from '../apps/desktop/src/input-counts.cjs';
import { sanitizeSettingsPatch } from '../apps/desktop/src/control.cjs';
import { normalizeSettings } from '../apps/desktop/src/settings.cjs';

test('pointer and counter are opt-in, independently selectable and validated', () => {
  const defaults = normalizeSettings({ cursorCat: 1, inputCounter: 'false', catSize: -1 }, []);
  assert.equal(defaults.cursorCat, false);
  assert.equal(defaults.inputCounter, false);
  assert.equal(defaults.catSize, 78);
  for (const catCoat of ['maodie', 'orange', 'black']) {
    const patch = { catSize: 100, catCoat, inputCounter: true, cursorCat: false };
    assert.deepEqual(sanitizeSettingsPatch(patch, []).clean, patch);
  }
  assert.equal(sanitizeSettingsPatch({ catCoat: 'untrusted' }, []).ok, false);
});

test('key repeat counts once, side buttons count, wheel is a gesture, totals survive midnight', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bst-count-'));
  let day = '2026-12-24';
  const create = () => createInputCounts({ directory: () => dir, today: () => day, publish() {} });
  const counts = create();
  t.after(() => {
    counts.enable(false);
    fs.rmSync(dir, { force: true, recursive: true });
  });
  counts.enable(true);
  const gestures = [];
  const packet = (type, flags, delta = 0) => {
    const b = Buffer.alloc(48);
    b.writeUInt32LE(type);
    b.writeUInt16LE(flags, type === 1 ? 26 : 28);
    b.writeInt16LE(delta, 30);
    dispatchPacket(b, counts.add, (event, n) => gestures.push([event, n]));
  };
  for (let i = 0; i < 50; i++) packet(1, 0);
  packet(1, 1);
  packet(1, 2);
  packet(1, 3);
  for (const flag of [1, 2, 4, 8, 16, 32, 64, 256]) packet(0, flag);
  packet(0, 1024, -120);
  assert.deepEqual(gestures.map(([name]) => name), ['left', 'up', 'right', 'both', 'wheel']);
  assert.equal(gestures.at(-1)[1], -120);
  counts.enable(false);
  const saved = { day, keys: 2, clicks: 5, totalKeys: 2, totalClicks: 5 };
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'pet-input-counts.json'))), saved);
  assert.deepEqual(create().snapshot(), saved);
  day = '2026-12-25';
  assert.deepEqual(counts.snapshot(), { ...saved, day, keys: 0, clicks: 0 });
  counts.add(1,0);
  assert.equal(counts.snapshot().totalKeys, 3);
  assert.equal(counts.clear(), true);
  assert.deepEqual(create().snapshot(), { day, keys: 0, clicks: 0, totalKeys: 0, totalClicks: 0 });
});

function loadRig() {
  const sandbox = vm.createContext({});
  sandbox.window = sandbox;
  for (const file of ['cat', 'maodie', 'yarn', 'scene']) {
    const url = new URL('../apps/desktop/src/cursor-cat/' + file + '.js', import.meta.url);
    vm.runInContext(fs.readFileSync(url, 'utf8'), sandbox, { filename: file + '.js' });
  }
  return sandbox.CursorCatScene;
}

test('releasing yarn preserves the edge offset once and the cat cannot tow it away', () => {
  const Scene=loadRig();
  for(const size of [.56,1])for(const edge of ['left','top']){
    const c=new Scene(880,550,'orange',size,false,true);
    c.workArea={x:46,y:32,width:834,height:478};
    const input=(x,y,action,t)=>c.input({x,y,action},t);
    input(250,250,'left',0);
    for(let i=0;i<100;i++){
      const n=Math.max(2,250-i*8);
      input(edge==='left'?n:285,edge==='top'?n:260,null,i*16);
      c.step(i*16);
    }
    assert.ok(c.holding&&c.grabbed&&Math.hypot(c.dx,c.dy)>20);
    const from=c.ballCenter(),tailX=c.ball.b.tail[0].x+c.dx;
    input(c.x,c.y,'up',1600);
    const released=c.ballCenter();
    assert.ok(Math.hypot(released.x-from.x,released.y-from.y)<.01);
    assert.equal(c.ball.b.tail[0].x,tailX);
    assert.ok(c.ball.box.x0>46);
    for(let i=100;i<126;i++){
      input(530,315,null,i*16);c.step(i*16);
      const b=c.ballCenter();
      assert.ok(b.x>=46&&b.y>=32,'ball stays in the usable desktop');
      assert.ok(Math.hypot(b.x-from.x,b.y-from.y)<15,'walking away must not translate released yarn');
    }
    assert.ok(c.pose.x>425);
  }
});

test('cat action buttons work in quiet mode and yield to a pin without holding any key', () => {
  const Scene=loadRig();
  for(const coat of ['black','orange','maodie']){
    for(const action of ['stretch','roll','purr360','pawBoth',...(coat==='maodie'?['hiss']:[])]){
      const c=new Scene(740,500,coat,1,false,true);
      const at=(action,t)=>c.input({x:355,y:250,action},t);
      at(null,0);c.setQuiet(true,5);
      for(let i=0;i<36;i++)c.step(i*16);
      at(action,576);
      const seen=new Set();
      for(let t=576;t<1550;t+=16)seen.add(c.step(t));
      assert.ok(seen.has(action),coat+' '+action+' '+[...seen]);
      assert.ok(!c.down&&!c.holding&&!c.ball);
      c.pinTo('knead','right',1550);at(action,1560);
      assert.equal(c.step(1650),'knead');
    }
  }
});

test('live rig at 30/60/120 Hz transitions from pursuit through play, rest and wake', () => {
  const Scene = loadRig();
  for (const hz of [30,60,120]) {
    const c = new Scene(800, 500, 'maodie', .78);
    const seen = new Set();
    let now = 0;
    const move = (x,action,delta) => c.input({x,y:260,action,delta},now);
    const advance = (seconds, animate) => {
      const count = Math.round(seconds * hz);
      for(let i=1;i<=count;i++){
        now += 1000/hz;
        animate?.(i/count);
        seen.add(c.step(now));
        assert.ok(Number.isFinite(c.pose.x + c.pose.y + c.pose.pose.head.roll));
      }
    };
    move(200);
    advance(.8, t => move(200 + 475*t));
    advance(.4);
    move(675, 'left');
    advance(.1, () => move(674));
    assert.ok(!c.ball);
    move(674, 'up');
    move(674, 'left');
    advance(.15);
    move(674, 'up');
    advance(.45);
    move(674, 'right');
    advance(.28);
    assert.ok(c.pose.pose.hiss > .92);
    advance(.65);
    assert.equal(c.pose.pose.hiss, 0);
    move(674, 'left');
    advance(1, t=>move(674 - t*350));
    assert.ok(c.holding && c.grabbed && c.ball);
    move(324,'up');
    advance(.75);
    assert.ok(c.alpha > 0 && c.alpha < 1);
    advance(.2);
    assert.equal(c.ball,null);
    advance(.2, () => move(324,'wheel',120));
    advance(5.8);
    assert.equal(c.state, 'sleep');
    advance(.6, t => move(324+t*410));
    assert.notEqual(c.state,'sleep');
    for (const name of ['run','pawLeft','hiss','pawBoth','push','roll','sit','lieDown','sleep']) {
      assert.ok(seen.has(name), hz + ' Hz missing ' + name);
    }
  }
});

test('only Maodie braces, glares before the hiss and releases the jaw before the eyes', () => {
  const Scene = loadRig();
  for (const coat of ['black','orange','maodie']) {
    const scene = new Scene(800, 580, coat, .78);
    const at = (ms, action) => scene.input({ x:400, y:300, action }, ms);
    at(0);
    for (let t=0; t<5400; t+=10) scene.step(t);
    assert.equal(scene.state, 'sleep');
    at(5400, 'right');
    const poses = new Map(), states = new Set();
    for (let dt=0; dt<=1400; dt+=10) {
      if (dt===260) at(5400+dt, 'right');
      states.add(scene.step(5400+dt));
      poses.set(dt,scene.pose.pose);
    }
    if (coat !== 'maodie') {
      assert.ok(states.has('pawRight') && !states.has('hiss'));
      continue;
    }
    assert.ok(states.has('hiss') && !states.has('pawRight'));
    assert.ok(poses.get(100).glare > .95 && poses.get(100).hiss === 0);
    const peak = poses.get(300);
    assert.equal(peak.fx.zzz,0);
    assert.ok(peak.head.pitch < -.55 && peak.hiss > .95 && peak.glare === 1);
    for (const leg of ['legFR','legFL']) {
      assert.equal(peak[leg].y,0);
      assert.deepEqual(peak[leg],poses.get(460)[leg]);
    }
    assert.ok(poses.get(680).glare > .9 && poses.get(680).hiss === 0);
    assert.equal(poses.get(880).glare,0);
  }
});

test('a new chase releases the stare and jaw without restarting the hiss', () => {
  const Scene = loadRig();
  const c = new Scene(1000,550,'maodie',1);
  c.input({ x:460,y:250,action:'right' },0);
  for(let t=0;t<=270;t+=10) c.step(t);
  assert.equal(c.pose.pose.hiss,1);
  for(let t=280;t<=650;t+=10) {
    c.input({x:460+t*.7,y:250},t);
    c.step(t);
    if(t>=410) assert.equal(c.pose.pose.hiss + c.pose.pose.glare,0);
  }
  assert.ok(['walk','run'].includes(c.state));
});
