import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createClipboardTools, imageData, normalizeText } = require('../apps/desktop/src/clip-tools.cjs');

test('剪贴板与独立钉图共用晴岚、纸墨和低亮配色，键盘与减弱动效均可用', () => {
  const tokensCss = fs.readFileSync(new URL('../apps/desktop/src/shore-tokens.css', import.meta.url), 'utf8');
  const pinHtml = fs.readFileSync(new URL('../apps/desktop/src/clip-pin-window.html', import.meta.url), 'utf8');
  assert.match(pinHtml, /<html[^>]*data-shore-window/);
  assert.match(pinHtml, /<link[^>]*href="shore-tokens\.css"/);
  assert.match(tokensCss, /@layer\s+shore-calm[\s\S]*animation:\s*none\s*!important[\s\S]*transition-property:\s*opacity/);
  assert.match(tokensCss, /html\[data-motion=off\]\s*\{\s*--d-fade-calm:\s*80ms/);
  const sharedThemes = [...tokensCss.matchAll(/([^{}]+)\{([^{}]*--surface-0:[^{}]*)\}/g)];
  assert.equal(sharedThemes.length, 3, 'shore-tokens themes');
  assert.match(sharedThemes[1][1], /\[data-theme=paper\]/);
  assert.match(sharedThemes[2][1], /\[data-tone=low\]:not\(\[data-theme=paper\]\)/);

  for (const name of ['clip-tools', 'clip-pin-window']) {
    const css = fs.readFileSync(new URL('../apps/desktop/src/' + name + '.css', import.meta.url), 'utf8');
    if (name === 'clip-tools') {
      const themes = [...css.matchAll(/([^{}]+)\{([^{}]*--(?:q-)?canvas:[^{}]*)\}/g)];
      assert.equal(themes.length, 3, name);
      const [qinglan, paper, low] = themes;
      assert.match(qinglan[2], /color-scheme:\s*light/);
      assert.match(paper[1], /\[data-theme="paper"\]/);
      assert.match(low[1], /\[data-tone="low"\]:not\(\[data-theme="paper"\]\)/);
      assert.match(low[2], /color-scheme:\s*dark/);
      const colors = themes.map(([, , body]) => {
        const tokens = Object.fromEntries([...body.matchAll(/--(?:q-)?(canvas|paper|ink|note|focus):\s*(#[\da-f]+)/gi)]
          .map(([, key, value]) => [key, value]));
        assert.equal(Object.keys(tokens).length, 5, name);
        assert.notEqual(tokens.ink, tokens.paper);
        return tokens;
      });
      assert.equal(new Set(colors.map(c => c.canvas)).size, 3);
      const calm = fs.readFileSync(new URL('../apps/desktop/src/v38-spatial.css', import.meta.url), 'utf8').split('@layer shore-calm {')[1];
      assert.match(calm, /\.clip-tool[\s\S]*transition-duration: var\(--d-fade-calm\)/);
      assert.doesNotMatch(css, /transition:\s*none\s*!important/);
    } else {
      assert.match(css, /:root\s*\{\s*color-scheme:\s*light\s*\}/);
      assert.match(css, /:root\[data-tone=low\]:not\(\[data-theme=paper\]\)\s*\{\s*color-scheme:\s*dark\s*\}/);
      assert.doesNotMatch(css, /[: ,\(]#[0-9a-f]{3,8}\b/i, 'clip-pin-window should use shore-tokens colors only');
    }
    assert.match(css, /:focus-visible[^{]*\{[^}]*outline:\s*2px solid var\(--(?:q-)?focus\)/);
    assert.doesNotMatch(css, /(?:linear|radial)-gradient\(|(?:box|text)-shadow:\s*(?!none\b)\S/);
    const numeric = name === 'clip-tools' ? ['.clip-count', '.clip-copy small', '.pin-info b', '.pin-row output'] : ['#zoom', '#opacity span', '#count'];
    for (const selector of numeric) {
      const rule = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].find(([, s, body]) =>
        s.split(',').some(part => part.trim() === selector) && /font-variant-numeric:\s*tabular-nums/.test(body));
      assert.ok(rule, name + ' ' + selector);
    }
  }
});

test('钉图保留原生拖动条、可交互按钮及键盘显隐路径', () => {
  const css = fs.readFileSync(new URL('../apps/desktop/src/clip-pin-window.css', import.meta.url), 'utf8');
  assert.match(css, /header\s*\{[^}]*height:\s*38px[^}]*-webkit-app-region:\s*drag/);
  assert.match(css, /header button\s*\{[^}]*-webkit-app-region:\s*no-drag/);
  assert.match(css, /:not\(:hover,\s*:has\(:focus-visible,[^{]+\.pin-actions[^{]+\{[^}]*pointer-events:\s*none/);
});

test('clipboard tools normalize, persist, search-safe text and favorites', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-tools-'));
  try {
    assert.equal(normalizeText('  a\r\nb\0  '), 'a\nb');
    const tools = createClipboardTools({ directory: () => dir });
    assert.equal(tools.invoke('record-text', { text: 'one' }).error, '剪贴板历史已关闭');
    tools.invoke('set-enabled', { enabled: true });
    let view = tools.invoke('record-text', { text: '  first note  ' });
    assert.equal(view.items[0].text, 'first note');
    const id = view.items[0].id;
    view = tools.invoke('favorite', { id });
    assert.equal(view.items[0].favorite, true);
    tools.close();
    const reopened = createClipboardTools({ directory: () => dir });
    view = reopened.invoke('view');
    assert.equal(view.items[0].text, 'first note');
    assert.equal(view.items[0].favorite, true);
    reopened.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('image records stay local, pin state survives, and invalid payloads reject', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-tools-img-'));
  try {
    const tools = createClipboardTools({ directory: () => dir });
    tools.invoke('set-enabled', { enabled: true });
    const data = 'data:image/png;base64,iVBORw0KGgo=';
    assert.equal(imageData(data).mime, 'image/png');
    assert.equal(tools.invoke('record-image', { data }).error, undefined);
    let view = tools.invoke('view');
    const item = view.items.find(x => x.kind === 'image');
    assert.match(item.preview, /^data:image\/png;base64,/);
    view = tools.invoke('pin-current', { id: item.id });
    assert.equal(view.pins.length, 1);
    const pin = view.pins[0];
    view = tools.invoke('update-pin', { id: pin.id, opacity: .5, scale: 1.8 });
    assert.equal(view.pins[0].opacity, .5);
    assert.equal(view.pins[0].scale, 1.8);
    assert.match(tools.invoke('record-image', { data: 'data:image/svg+xml;base64,AA==' }).error, /图片/);
    tools.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('queue and translation require explicit visible confirmation', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-tools-queue-'));
  try {
    const tools = createClipboardTools({ directory: () => dir });
    tools.invoke('set-enabled', { enabled: true });
    const a = tools.invoke('record-text', { text: 'A' }).items[0];
    const b = tools.invoke('record-text', { text: 'B' }).items[0];
    const queued = tools.invoke('queue', { ids: [a.id, b.id] });
    assert.equal(queued.queue.length, 2);
    assert.equal(tools.invoke('next-queue').error, '当前运行环境没有系统剪贴板接口');
    const translated = tools.invoke('translate', { text: 'hello' });
    assert.equal(translated.requiresConfirmation, true);
    assert.match(translated.url, /^https:\/\/translate\.google\.com/);
    tools.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
import { EventEmitter } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

test('manual capture stays outside disabled history and survives restart as a usable .bin file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-manual-'));
  try {
    const data='data:image/png;base64,iVBORw0KGgo=';
    const first=createClipboardTools({directory:()=>dir});
    const capture=first.invoke('capture',{data});
    assert.equal(capture.items.length,0);
    assert.equal(capture.pins.length,1);
    first.close();
    const second=createClipboardTools({directory:()=>dir});
    const restored=second.invoke('view');
    assert.equal(restored.pins[0].item.preview,data);
    assert.equal(restored.items.length,0);
    assert.equal(second.invoke('clear').pins.length,1);
    second.invoke('delete-pin',{id:restored.pins[0].id});
    assert.deepEqual(fs.readdirSync(path.join(dir,'clip-images')),[]);
    second.close();
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('sequential hotkey respects selection order, releases itself and avoids changed foreground windows',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clip-seq-'));
  const wrote=[],keys=[],urls=[];
  let foreground=123,handler=null;
  const runtime={
    clipboard:{writeText:text=>wrote.push(text)},
    globalShortcut:{
      register(key,callback){keys.push(key);handler=callback;return true;},
      unregister(key){keys.push('unregister '+key);handler=null;}
    }
  };
  const windows={sequence:()=>123,foreground:()=>foreground,released:()=>true,paste:()=>wrote.push('paste')};
  const tools=createClipboardTools({directory:()=>dir,runtime,windows,openExternal:url=>urls.push(url)});
  try {
    tools.invoke('set-enabled',{enabled:true});
    const a=tools.invoke('record-text',{text:'A'}).items[0],b=tools.invoke('record-text',{text:'B'}).items[0];
    tools.invoke('queue',{ids:[a.id,b.id]});
    handler(); foreground=321;await delay(65);
    assert.deepEqual(wrote,[]);
    handler();await delay(65);handler();await delay(65);
    assert.deepEqual(wrote,['A','paste','B','paste']);
    assert.deepEqual(keys,['Control+Alt+V','unregister Control+Alt+V']);
    assert.equal(tools.invoke('view').queue.length,0);
    assert.ok((await tools.invoke('translate-confirm',{text:'茶'})).error);
    assert.equal(urls.length,0);
    await tools.invoke('translate-confirm',{text:'茶 & x',confirm:true,url:'https://bad.example'});
    assert.equal(new URL(urls[0]).hostname,'translate.google.com');
    assert.equal(new URL(urls[0]).searchParams.get('text'),'茶 & x');
  } finally {tools.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('pin windows receive only their own image, resize and sync moves or native close',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clip-window-'));
  const made=[],events=[];
  const display={workArea:{x:0,y:0,width:1920,height:1080}};
  let bridge;
  class FakeWindow extends EventEmitter {
    constructor(options){
      super();this.options=options;this.sent=[];this.gone=false;made.push(this);
      this.webContents={send:(...args)=>this.sent.push(args),on(){},setWindowOpenHandler(){}};
    }
    setOpacity(v){this.opacity=v;}
    setBounds(v){this.bounds=v;}
    getPosition(){return [45,67];}
    setAlwaysOnTop(v){this.top=v;}
    isDestroyed(){return this.gone;}
    destroy(){this.gone=true;this.emit('closed');}
    loadFile(){return Promise.resolve();}
    show(){this.shown=true;}
  }
  const runtime={BrowserWindow:FakeWindow,
    screen:{getDisplayNearestPoint:()=>display,getPrimaryDisplay:()=>display},
    ipcMain:{handle(name,cb){bridge=cb;},removeHandler(){bridge=null;}},
    nativeImage:{createFromBuffer:buf=>({getSize:()=>({width:600,height:460}),isEmpty:()=>false,
      toDataURL:()=>'data:image/png;base64,'+buf.toString('base64'),resize(){return this;}})}
  };
  const tools=createClipboardTools({directory:()=>dir,runtime,settingsWindow:()=>({isDestroyed:()=>false,webContents:{send:(...args)=>events.push(args)}})});
  try{
    tools.invoke('capture',{data:'data:image/png;base64,aW1nMQ=='});
    tools.invoke('capture',{data:'data:image/png;base64,aW1nMg=='});
    await delay(0);
    const [first,second]=made;
    assert.ok(first.shown&&second.shown&&first.top&&second.top);
    assert.ok(first.options.webPreferences.sandbox);
    assert.ok(first.options.webPreferences.contextIsolation);
    assert.equal(first.sent[0][1].image,'data:image/png;base64,aW1nMQ==');
    assert.equal(second.sent[0][1].image,'data:image/png;base64,aW1nMg==');
    const oldWidth=first.bounds.width;
    const ev={sender:first.webContents};
    assert.ok(bridge(ev,'clear',{}).error);
    assert.ok(bridge({sender:{}},'delete-pin',{}).error);
    bridge(ev,'update-pin',{scale:1.3,opacity:.6,id:tools.invoke('view').pins[0].id});
    assert.equal(first.opacity,.6);
    assert.ok(first.bounds.width>oldWidth);
    assert.equal(second.opacity,1);
    assert.equal(second.sent.length,1);
    assert.equal(first.sent.at(-1)[1].image,undefined);
    first.emit('moved');
    assert.equal(tools.invoke('view').pins[1].x,45);
    first.destroy();
    assert.equal(tools.invoke('view').pins.length,1);
    assert.ok(events.every(args=>args.length===1&&args[0]==='clip:changed'));
  }finally{tools.close();fs.rmSync(dir,{recursive:true,force:true});}
  assert.equal(bridge,null);
});
