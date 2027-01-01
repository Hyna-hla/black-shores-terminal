import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {createHaven, decode, empty, filename, nextDue} from '../apps/desktop/src/haven.cjs';

const renderer=name=>fs.readFileSync(new URL('../apps/desktop/src/'+name,import.meta.url),'utf8');

test('Haven keeps three readable palettes, numeric alignment, keyboard focus and motion opt-outs',()=>{
  const css=renderer('haven.css');
  const luminance=hex=>{
    const [r,g,b]=hex.replace(/^#(.)(.)(.)$/,'#$1$1$2$2$3$3').slice(1).match(/../g).map(value=>{
      const c=parseInt(value,16)/255;
      return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
    });
    return .2126*r+.7152*g+.0722*b;
  };
  const surfaces=new Set();
  for(const [name,selector] of [
    ['qinglan','#tab-haven,#havenDialog'],
    ['paper',':root[data-theme=paper] :is(#tab-haven,#havenDialog)'],
    ['low',':root[data-tone=low]:not([data-theme=paper]) :is(#tab-haven,#havenDialog)']
  ]){
    const block=css.split(selector+' {')[1]?.split('}')[0];
    assert.ok(block,name+' palette');
    const colors=Object.fromEntries([...block.matchAll(/--hv-([\w-]+):\s*(#[\da-f]+);/gi)].map(([,key,value])=>[key,luminance(value)]));
    surfaces.add(colors.surface);
    assert.equal(colors.surface<colors.ink,name==='low');
    for(const bg of ['base','surface','soft','hover'])for(const fg of ['ink','sub']){
      const ratio=(Math.max(colors[bg],colors[fg])+.05)/(Math.min(colors[bg],colors[fg])+.05);
      assert.ok(ratio>=4.5,name+' '+fg+' on '+bg+' contrast '+ratio);
    }
  }
  assert.equal(surfaces.size,3);
  for(const target of ['#hvRemain','.hv-ritual b','#hvTaskCount','#hvNoteCount','#hvWeekText','#hvTokenTotal']){
    assert.ok(css.split('}').some(rule=>rule.includes(target)&&/font-variant-numeric:\s*tabular-nums/.test(rule)),target);
  }
  assert.match(css,/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--hv-ink\)/);
  const calm=renderer('v38-spatial.css').split('@layer shore-calm {')[1];
  assert.match(calm,/#pages > \.tab[\s\S]*#havenDialog[\s\S]*transition-duration: var\(--d-fade-calm\)/);
  assert.doesNotMatch(css,/transition:\s*none\s*!important/);
});

test('Haven keeps the Token summary mount and its detail button in the application card',()=>{
  const ui=renderer('haven-ui.js');
  assert.match(ui,/getElementById\('tab-haven'\)/);
  assert.equal(ui.match(/class="hv-tokens"/g)?.length,1);
  const card=ui.match(/<section class="hv-card hv-apps">([\s\S]*?)<\/section>/)?.[1];
  assert.match(card,/<div class="hv-tokens">\s*<span>今日 Token<\/span>\s*<strong id="hvTokenTotal">[^<]*<\/strong>\s*<button [^>]*data-token-usage[^>]*aria-haspopup="dialog"/);
  assert.match(ui,/window\.refreshHavenTokens\?\.\(\)/);
  assert.match(renderer('haven.css'),/#tab-haven \.hv-apps \.hv-tokens\s*\{[^}]*border-top:1px solid var\(--hv-line\)/);
});

const minute=60_000;
const local=(hour,minutes=0,day=19)=>new Date(2026,9,day,hour,minutes,0,0).getTime();
function fixture(t,now=local(9)){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bst-haven-notes-'));
  const file=path.join(dir,filename),bubbles=[];
  let timer,allow=true,app;
  function open(){
    app?.close();
    app=createHaven({
      directory:()=>dir,clock:()=>now,canPrompt:()=>allow,prompt:b=>bubbles.push(b),
      schedule(cb,delay){timer={cb,at:now+delay};return timer},
      cancel(ref){if(timer===ref)timer=null}
    });
    app.start();
    return app;
  }
  t.after(()=>{app?.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {file,bubbles,open,
    allow(b){allow=b},
    jump(to){now=to;if(timer&&timer.at<=now)timer.cb()},
    get armed(){return !!timer},
    get raw(){return decode(fs.readFileSync(file,'utf8'))}
  };
}

test('legacy tasks and private notes coexist without entering activity reports',t=>{
  const f=fixture(t),old=empty();
  delete old.notes;delete old.lastNote;
  old.tasks.push({id:++old.serial,title:'旧版待办',at:local(10),sent:false});
  old.records={keep:42};
  fs.writeFileSync(f.file,JSON.stringify(old));
  const app=f.open();
  assert.deepEqual(app.view().notes,[]);
  const [{id}]=app.act('note-add',{text:'  记得带伞\r\n<纸条>  ',minutes:0}).notes;
  assert.equal(id,2);
  const restored=f.open();
  const v=restored.view();
  assert.deepEqual(v.tasks,old.tasks);
  assert.equal(v.notes[0].text,'记得带伞\n<纸条>');
  assert.equal(v.notes[0].nextAt,0);
  assert.deepEqual(f.raw.records,old.records);
  assert.equal(JSON.stringify(restored.report()).includes('带伞'),false);
  f.jump(local(10));
  assert.equal(f.bubbles[0].kind,'task');
  restored.respond(f.bubbles[0].ticket,'shown');
  restored.respond(f.bubbles[0].ticket,'done');
  assert.equal(restored.view().tasks.length,0);
  assert.equal(restored.view().notes.length,1);
  assert.equal(f.armed,false);
});

test('recurring notes advance on acknowledgement, survive restart and can be snoozed or finished',t=>{
  const f=fixture(t);
  let app=f.open();
  const [{id}]=app.act('note-add',{text:'给花换水',minutes:15}).notes;
  f.jump(local(9,15));
  assert.equal(f.bubbles.length,1);
  // A hidden/busy renderer does not acknowledge. The note must remain due.
  assert.equal(f.raw.notes[0].due,local(9,15));
  f.jump(local(9,16));
  const retry=f.bubbles.at(-1);
  assert.equal(retry.text,'给花换水');
  assert.throws(()=>app.respond(f.bubbles[0].ticket,'shown'));
  app.respond(retry.ticket,'shown');
  assert.equal(f.raw.notes[0].due,local(9,31));
  app.respond(retry.ticket,'later');
  assert.equal(f.raw.notes[0].due,local(9,26));
  assert.throws(()=>app.respond(retry.ticket,'done'));
  app=f.open();
  f.jump(local(9,26));
  const ticket=f.bubbles.at(-1).ticket;
  app.respond(ticket,'shown');
  app.respond(ticket,'done');
  assert.equal(f.raw.notes[0].done,true);
  assert.equal(f.armed,false);
  assert.deepEqual(app.view().today,[]);
  const restored=app.act('note-toggle',{id,done:false}).notes[0];
  assert.equal(restored.nextAt,local(9,41));
  app.act('note-edit',{id,text:'换水',minutes:0});
  assert.equal(f.armed,false);
  app.act('note-remove',{id});
  assert.deepEqual(f.open().view().notes,[]);
});

test('quiet hours, focus and suspension defer reminders without bursts or a missed-interval backlog',t=>{
  const f=fixture(t,local(22,55));
  const app=f.open();
  app.act('note-add',{text:'A',minutes:15});
  app.act('note-add',{text:'B',minutes:30});
  assert.deepEqual(app.view().notes.map(n=>n.nextAt),[local(7,0,20),local(7,0,20)]);
  app.act('add',{title:'指定时间的事',at:local(23,30)});
  f.jump(local(23,30));
  assert.equal(f.bubbles.at(-1).kind,'task');
  app.respond(f.bubbles.at(-1).ticket,'shown');
  f.jump(local(6,59,20));
  f.allow(false);f.jump(local(7,0,20));
  app.pause(true);
  f.allow(true);f.jump(local(8,45,20));
  assert.equal(f.bubbles.length,1);
  app.pause(false);
  f.jump(local(8,46,20));
  assert.equal(f.bubbles.at(-1).text,'A');
  app.respond(f.bubbles.at(-1).ticket,'shown');
  assert.equal(nextDue(f.raw,local(8,46,20)).at,local(8,51,20));
  f.jump(local(8,50,20));
  assert.equal(f.bubbles.length,2);
  f.jump(local(8,51,20));
  assert.equal(f.bubbles.at(-1).text,'B');
  app.respond(f.bubbles.at(-1).ticket,'shown');
  assert.equal(nextDue(f.raw,local(8,51,20)).at,local(9,1,20));
});

test('edits invalidate stale bubbles, preserve unchanged schedules and reject invalid input atomically',t=>{
  const f=fixture(t),app=f.open();
  const [{id}]=app.act('note-add',{text:'A',minutes:30}).notes;
  f.jump(local(9,12));
  const renamed=app.act('note-edit',{id,text:'B',minutes:30}).notes[0];
  assert.equal(renamed.due,local(9,30));
  const before=fs.readFileSync(f.file,'utf8');
  for(const args of [{text:'   ',minutes:15},{text:'C',minutes:-1},{text:'C',minutes:7},{text:'X'.repeat(97),minutes:60}]){
    assert.throws(()=>app.act('note-edit',{id,...args}));
  }
  assert.equal(fs.readFileSync(f.file,'utf8'),before);
  f.jump(local(9,30));
  const bubble=f.bubbles.at(-1);
  assert.equal(bubble.text,'B');
  app.act('note-edit',{id,text:'C',minutes:120});
  assert.throws(()=>app.respond(bubble.ticket,'shown'));
  assert.equal(f.raw.notes[0].due,local(11,30));
  f.jump(local(11,30));
  const next=f.bubbles.at(-1);
  app.respond(next.ticket,'shown');
  app.act('note-remove',{id});
  assert.throws(()=>app.respond(next.ticket,'later'));
  assert.deepEqual(f.raw.notes,[]);
});
