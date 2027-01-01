import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {inflateRawSync,crc32} from 'node:zlib';
import {createStashTools} from '../apps/desktop/src/stash-tools.cjs';
import {createEdge,edgeBounds} from '../apps/desktop/src/stash-edge.cjs';
import {EventEmitter} from 'node:events';
import {writeZip} from '../apps/desktop/src/stash-zip.cjs';

test('收纳箱和边缘窗的三主题、焦点、等宽数字和减弱动效契约',async()=>{
  const [panel,edge,tokensCss,edgeHtml]=await Promise.all([
    fs.readFile(new URL('../apps/desktop/src/stash-tools.css',import.meta.url),'utf8'),
    fs.readFile(new URL('../apps/desktop/src/stash-edge.css',import.meta.url),'utf8'),
    fs.readFile(new URL('../apps/desktop/src/shore-tokens.css',import.meta.url),'utf8'),
    fs.readFile(new URL('../apps/desktop/src/stash-edge.html',import.meta.url),'utf8'),
  ]);
  const themes=[...panel.matchAll(/([^{}]+)\{([^{}]*--(?:q-)?canvas:[^{}]*)\}/g)];
  assert.equal(themes.length,3);
  const [qinglan,paper,low]=themes;
  assert.match(qinglan[2],/color-scheme:\s*light/);
  assert.match(paper[1],/\[data-theme="paper"\]/);
  assert.match(low[1],/\[data-tone="low"\]:not\(\[data-theme="paper"\]\)/);
  assert.match(low[2],/color-scheme:\s*dark/);
  assert.match(panel,/:focus-visible[^{]*\{[^}]*outline:\s*2px solid var\(--(?:q-)?focus\)/);
  const calm=(await fs.readFile(new URL('../apps/desktop/src/v38-spatial.css',import.meta.url),'utf8')).split('@layer shore-calm {')[1];
  assert.match(calm,/\.stash-tool[\s\S]*transition-duration: var\(--d-fade-calm\)/);
  assert.doesNotMatch(panel,/transition:\s*none\s*!important/);
  assert.doesNotMatch(panel,/(?:linear|radial)-gradient\(|(?:box|text)-shadow:\s*(?!none\b)\S/);
  const panelColors=themes.map(([, ,body])=>Object.fromEntries(
    [...body.matchAll(/--(?:q-)?(canvas|paper|ink|note|focus|good|error):\s*(#[\da-f]+)/gi)]
      .map(([,key,value])=>[key,value])));
  assert.equal(new Set(panelColors.map(c=>c.canvas)).size,3);
  for(const theme of panelColors)assert.equal(Object.keys(theme).length,7);

  assert.match(edgeHtml,/<html[^>]*data-shore-window/);
  assert.match(edgeHtml,/<link[^>]*href="shore-tokens\.css"/);
  assert.match(tokensCss,/@layer\s+shore-calm[\s\S]*animation:\s*none\s*!important[\s\S]*transition-property:\s*opacity/);
  assert.match(tokensCss,/html\[data-motion=off\]\s*\{\s*--d-fade-calm:\s*80ms/);
  assert.match(edge,/:root\s*\{\s*color-scheme:\s*light\s*\}/);
  assert.match(edge,/:root\[data-tone=low\]:not\(\[data-theme=paper\]\)\s*\{\s*color-scheme:\s*dark\s*\}/);
  assert.match(edge,/:focus-visible[^{]*\{[^}]*outline:\s*2px solid var\(--focus\)/);
  assert.doesNotMatch(edge,/[: ,\(]#[0-9a-f]{3,8}\b/i,'stash-edge should use shore-tokens colors only');
  assert.doesNotMatch(edge,/(?:linear|radial)-gradient\(|(?:box|text)-shadow:\s*(?!none\b)\S/);

  assert.match(panel,/\.stash-bar\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
  assert.match(panel,/\.stash-size\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
  assert.match(edge,/#status\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
  assert.match(edge,/html,\s*body\s*\{[^}]*background:\s*transparent/);
  assert.match(edge,/#tab:focus-visible\s*\{[^}]*outline-offset:\s*-/);
  assert.match(edge,/#drop > \*\s*\{[^}]*pointer-events:\s*none/);
  assert.match(edge,/body\.hot #drop\s*\{[^}]*border-style:\s*solid/);
});

async function fixture(t) {
  const temp=await fs.mkdtemp(path.join(path.dirname(fileURLToPath(import.meta.url)),'stash-sample-'));
  const create=()=>createStashTools({directory:()=>path.join(temp,'data')});
  const out=path.join(temp,'out');await fs.mkdir(out);
  const tool=create();
  t.after(async()=>{tool.close();await fs.rm(temp,{recursive:true,force:true})});
  return {temp,out,create,tool,invoke:tool.invoke};
}
async function unzip(file){
  const bytes=await fs.readFile(file), end=bytes.length-22;
  assert.equal(bytes.readUInt32LE(end),0x06054b50);
  const count=bytes.readUInt16LE(end+10);
  let at=bytes.readUInt32LE(end+16);
  const rows=[];
  for(let i=0;i<count;i++){
    assert.equal(bytes.readUInt32LE(at),0x02014b50);
    assert.equal(bytes.readUInt16LE(at+8)&0x800,0x800);
    const size=bytes.readUInt32LE(at+20),nameLength=bytes.readUInt16LE(at+28);
    const name=bytes.toString('utf8',at+46,at+46+nameLength);
    const local=bytes.readUInt32LE(at+42);
    assert.equal(bytes.readUInt32LE(local),0x04034b50);
    const start=local+30+bytes.readUInt16LE(local+26);
    const data=inflateRawSync(bytes.subarray(start,start+size));
    assert.equal(data.length,bytes.readUInt32LE(at+24));
    assert.equal(crc32(data),bytes.readUInt32LE(at+16));
    rows.push([name,data.toString('utf8')]);
    at+=46+nameLength;
  }
  assert.equal(at,end);
  return rows;
}

test('批量导入、持久化、复制和移动均保留原文件，同名和无扩展名不覆盖',async t=>{
  const {temp,out,create,tool,invoke}=await fixture(t);
  const files=['README','段落.txt'].map(x=>path.join(temp,x));
  await Promise.all(files.map((x,i)=>fs.writeFile(x,'原始'+i)));
  const {entries}=await invoke('add-files',{paths:files});
  const ids=entries.map(x=>x.id);
  assert.deepEqual(entries.map(x=>x.name),['README','段落.txt']);
  await invoke('favorite',{id:ids[0]});
  await invoke('set-enabled',{enabled:true});
  tool.close();
  const next=create();t.after(()=>next.close());
  const data=await next.invoke('list');
  assert.equal(data.enabled,true);assert.equal(data.items[0].favorite,true);
  await next.invoke('set-enabled',{enabled:false});
  await fs.writeFile(path.join(out,'README'),'旧文件');
  const copies=await next.invoke('copy',{ids,destination:out});
  assert.deepEqual(copies.files.map(x=>path.basename(x)),['README (1)','段落.txt']);
  assert.equal(await fs.readFile(path.join(out,'README'),'utf8'),'旧文件');
  const moved=await next.invoke('move',{ids,destination:out});
  assert.equal(moved.items.length,0);
  assert.deepEqual(moved.files.map(x=>path.basename(x)),['README (2)','段落 (1).txt']);
  for(const [i,file] of files.entries()){
    assert.equal(await fs.readFile(file,'utf8'),'原始'+i);
    assert.equal(await fs.readFile(moved.files[i],'utf8'),'原始'+i);
  }
});
test('ZIP 可解压，保留中文、空文件和无扩展名，同名自动编号，重名 ZIP 保留',async t=>{
  const {temp,out,invoke}=await fixture(t);
  const file=path.join(temp,'README');await fs.writeFile(file,'');
  const entries=await Promise.all([invoke('add-files',{paths:[file]}),invoke('add-text',{text:'你好'.repeat(5000),name:'资料.txt'}),invoke('add-text',{text:'版本二',name:'资料.txt'})]);
  const ids=entries.map(v=>v.entry.id);
  await fs.writeFile(path.join(out,'测试.zip'),'保留');
  const zip=await invoke('compress',{ids,destination:out,name:'测试.zip'});
  assert.equal(path.basename(zip.file),'测试 (1).zip');
  assert.equal(await fs.readFile(path.join(out,'测试.zip'),'utf8'),'保留');
  assert.deepEqual(await unzip(zip.file),[['README',''],['资料.txt','你好'.repeat(5000)],['资料 (1).txt','版本二']]);
  const bad=path.join(out,'失败.zip');
  await assert.rejects(writeZip(bad,[{file,name:'README',size:10}]),/大小/);
  await assert.rejects(fs.stat(bad),{code:'ENOENT'});
});
test('图片和文字可往返，异常输入和目标目录不影响暂存清单',async t=>{
  const {temp,invoke}=await fixture(t);
  const data='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bQAAAABJRU5ErkJggg==';
  const {entry}=await invoke('add-image',{data,name:'图.png'});
  assert.equal((await invoke('read',{id:entry.id})).data,data);
  const text=await invoke('add-text',{text:'a\nb'});
  assert.equal((await invoke('read',{id:text.entry.id})).data,'a\nb');
  await assert.rejects(invoke('add-files',{paths:[temp]}),/普通文件/);
  await assert.rejects(invoke('move',{destination:path.join(temp,'data','stash'),ids:[entry.id]}),/之外/);
  await assert.rejects(invoke('remove',{ids:[entry.id,'missing']}),/移除/);
  assert.equal((await invoke('list')).items.length,2);
  await invoke('remove',{ids:[entry.id,text.entry.id]});
  assert.equal((await invoke('list')).items.length,0);
});
test('边缘窗收起、展开均贴主屏工作区右边，适配负坐标和小桌面',()=>{
  const area={x:-1920,y:10,width:1920,height:1000};
  for (const expanded of [false,true]) {
    const b=edgeBounds(area,expanded);
    assert.equal(b.x+b.width,0);assert.equal(b.y+b.height/2,510);
  }
  assert.deepEqual(edgeBounds({x:0,y:0,width:120,height:140},true),{x:0,y:0,width:120,height:140});
});

test('选择目标和移动确认均可取消，取消时没有写入或移除任何副本',async t=>{
  const {temp,out}=await fixture(t);
  let cancelPicker=true;
  const dialog={
    showOpenDialog:async()=>({canceled:cancelPicker,filePaths:cancelPicker?[]:[out]}),
    showMessageBox:async(_parent,options)=>{
      assert.equal(options.defaultId,0);assert.match(options.detail,/原始文件保留/);
      return {response:0};
    }
  };
  const tool=createStashTools({directory:()=>path.join(temp,'review'),dialog});t.after(()=>tool.close());
  const {entry}=await tool.invoke('add-text',{text:'只用于测试'});
  for(const op of ['copy','compress','move'])assert.equal((await tool.invoke(op,{ids:[entry.id]})).cancelled,true);
  cancelPicker=false;
  assert.equal((await tool.invoke('move',{ids:[entry.id]})).cancelled,true);
  assert.deepEqual(await fs.readdir(out),[]);
  assert.equal((await tool.invoke('list')).items.length,1);
});

test('模拟边缘窗生命周期，验证展开、传入、限制其他窗口和关闭清理',async()=>{
  let win,handler,page;
  const screen=Object.assign(new EventEmitter(),{getPrimaryDisplay:()=>({workArea:{x:0,y:0,width:1280,height:720}})});
  const ipcMain={handle:(_ch,fn)=>{assert.equal(handler,undefined);handler=fn},removeHandler:()=>{handler=undefined}};
  class BrowserWindow extends EventEmitter{
    constructor(options){
      super();win=this;this.bounds=options;
      this.webContents=Object.assign(new EventEmitter(),{mainFrame:{},send:()=>{},setWindowOpenHandler:()=>{}});
    }
    setMenu(){} setBounds(b){this.bounds=b} showInactive(){this.shown=true}
    async loadFile(name){assert.equal(path.basename(name),'stash-edge.html')}
    destroy(){this.destroyed=true;this.emit('closed')} isDestroyed(){return !!this.destroyed}
  }
  const edge=createEdge({invoke:async op=>{assert.equal(op,'add-text');return {items:[1]}},openTool:value=>{page=value}},{BrowserWindow,screen,ipcMain});
  await edge.show();await edge.show();
  assert.ok(win.shown);assert.equal(win.bounds.width,32);assert.equal(win.bounds.webPreferences.sandbox,true);
  const ev={sender:win.webContents,senderFrame:win.webContents.mainFrame};
  assert.ok((await handler({},'expand')).error);
  assert.ok((await handler({...ev,senderFrame:{}},'add-files')).error);
  assert.ok((await handler(ev,'remove')).error);
  await handler(ev,'expand');assert.equal(win.bounds.width,288);
  assert.equal((await handler(ev,'add-text',{text:'暂存'})).count,1);
  await handler(ev,'open');assert.equal(page,'stash');assert.equal(win.bounds.width,32);
  edge.close();assert.ok(win.destroyed);assert.equal(handler,undefined);
  assert.equal(screen.listenerCount('display-metrics-changed'),0);
  await edge.show();assert.ok(win.shown);edge.close();
});
