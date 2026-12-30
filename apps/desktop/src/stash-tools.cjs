'use strict';
const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {writeZip} = require('./stash-zip.cjs');
const {createEdge} = require('./stash-edge.cjs');
const MAX_ITEMS = 500, MAX_FILE = 512*1024*1024, MAX_TEXT = 2*1024*1024, MAX_IMAGE = 32*1024*1024;
const ID_RE = /^[a-f0-9]{24}$/;
const token = () => crypto.randomBytes(12).toString('hex');
const fail = message => {throw Error(message)};
function cleanName(value,fallback='暂存项目'){
  let name = String(value||'').replace(/[\x00-\x1f<>:"/\\|?*]/g,'_').trim().replace(/[. ]+$/,'')||fallback;
  if (/^(con|aux|nul|prn|com\d|lpt\d)(?:\.|$)/i.test(name))name='_'+name;
  const ext=path.extname(name).slice(0,28);
  return name.length>190?name.slice(0,190-ext.length)+ext:name;
}
async function atomic(file,value) {
  const tmp=file+'.'+token()+'.tmp';
  await fs.writeFile(tmp,JSON.stringify(value),'utf8');
  try {await fs.rename(tmp,file)}
  catch(e){await fs.unlink(tmp).catch(()=>{});throw e}
}
function safe(item){
  const {id,kind,name,mime,size,createdAt,favorite,preview}=item;
  return {id,kind,name,mime,size,createdAt,favorite,preview};
}
async function unique(dir,name){
  const original=cleanName(name),{name:stem,ext}=path.parse(original);
  for(let n=0;n<10000;n++){
    const dest=path.join(dir,n?stem+' ('+n+')'+ext:original);
    try{await fs.lstat(dest)}catch(e){if(e.code==='ENOENT')return dest;throw e}
  }
  fail('同名文件过多，请换一个文件夹');
}
function createStashTools({directory,openTool=()=>{},settingsWindow=()=>null,dialog:dialogs}={}) {
  let root,objects,manifest,prefs,entries=[],enabled=false,edge,closed=false,queue=Promise.resolve();
  const host=()=>settingsWindow?.();
  const notify=()=>{const w=host();if(w&&!w.isDestroyed())w.webContents.send('stash:changed')};
  const list=()=>({enabled,items:entries.map(safe)});
  const fileOf=item=>{
    if(!ID_RE.test(item.id)||cleanName(item.name)!==item.name)fail('暂存项目路径无效');
    return path.join(objects,item.id,item.name);
  };
  async function commit(next){
    await atomic(manifest,{version:1,entries:next});
    entries=next;notify();
    return list();
  }
  async function prepare(){
    const home=path.join(path.resolve(directory()),'stash');
    if(home===root)return;
    const target=path.join(home,'stash-objects');
    await fs.mkdir(target,{recursive:true});
    if((await fs.lstat(home)).isSymbolicLink()||(await fs.lstat(target)).isSymbolicLink())fail('暂存目录不可为链接');
    async function read(file,def){
      try{return JSON.parse(await fs.readFile(file,'utf8'))}
      catch(e){if(e.code==='ENOENT')return def;fail('暂存区记录无法读取，原文件已保留')}
    }
    const index=path.join(home,'stash-manifest.json'),settings=path.join(home,'stash-settings.json');
    const data=await read(index,{version:1,entries:[]}),config=await read(settings,{version:1,enabled:false});
    if(data?.version!==1||!Array.isArray(data.entries)||data.entries.length>MAX_ITEMS||
      !data.entries.every(x=>ID_RE.test(x?.id)&&['file','text','image'].includes(x.kind)&&
        typeof x.name==='string'&&x.name===cleanName(x.name)&&Number.isSafeInteger(x.size)&&x.size>=0&&x.size<=MAX_FILE)||
      new Set(data.entries.map(x=>x.id)).size!==data.entries.length)fail('暂存区清单无效，原文件已保留');
    root=home;objects=target;manifest=index;prefs=settings;entries=data.entries;enabled=config.enabled===true;
  }
  async function safeObject(item){
    const file=fileOf(item),dir=path.dirname(file);
    const [parent,info]=await Promise.all([fs.lstat(dir),fs.lstat(file)]);
    if(parent.isSymbolicLink()||info.isSymbolicLink()||!info.isFile()||info.size!==item.size)fail('暂存副本已发生变化，请重新添加');
    return file;
  }
  const select=ids=>{
    if(!Array.isArray(ids)||!ids.length)fail('先选择要处理的项目');
    return [...new Set(ids)].map(id=>entries.find(x=>x.id===id)||fail('暂存项目已移除，请刷新'));
  };
  async function cleanup(x){
    const file=fileOf(x);
    if((await fs.lstat(path.dirname(file))).isSymbolicLink())fail('检测到链接，未清理该副本');
    await fs.unlink(file).catch(e=>{if(e.code!=='ENOENT')throw e});
    await fs.rmdir(path.dirname(file)).catch(()=>{});
  }
  async function add(candidates){
    if(candidates.length+entries.length>MAX_ITEMS)fail('暂存区最多保留 500 项，请先移除旧项目');
    const added=[];
    try {
      for(const {source,data,...meta} of candidates) {
        const x={...meta,id:token(),createdAt:Date.now(),favorite:false};
        const file=fileOf(x);
        await fs.mkdir(path.dirname(file));
        added.push(x);
        if(source){
          await fs.copyFile(source,file,constants.COPYFILE_EXCL);
          const copied=await fs.lstat(file);
          if(copied.size!==x.size)fail('文件正在变化，请稍后重试');
        }else await fs.writeFile(file,data,{flag:'wx'});
      }
      const result=await commit([...added,...entries]);
      return {...result,entry:safe(added[0]),entries:added.map(safe)};
    }catch(e){
      if(!entries.includes(added[0]))await Promise.all(added.map(x=>cleanup(x).catch(()=>{})));
      throw e;
    }
  }
  async function addFiles(paths){
    if(!Array.isArray(paths)||!paths.length||paths.length>100)fail('一次请选择 1 至 100 个文件');
    const batch=[];
    for(const raw of new Set(paths)){
      if(typeof raw!=='string'||!path.isAbsolute(raw))fail('文件路径无效');
      const source=path.resolve(raw),st=await fs.lstat(source);
      if(!st.isFile()||st.isSymbolicLink())fail('只接收普通文件，暂不支持文件夹和链接');
      if(st.size>MAX_FILE)fail('单个文件不能超过 512 MB');
      const name=cleanName(path.basename(source));
      batch.push({source,kind:'file',name,size:st.size});
    }
    return add(batch);
  }
  function addText(text,name){
    if(typeof text!=='string'||!text.trim())fail('剪贴板里没有可暂存的文字或图片');
    const data=Buffer.from(text,'utf8');
    if(data.length>MAX_TEXT)fail('每条文字最多 2 MB');
    const label=cleanName(name,'文字便签.txt');
    return add([{name:/\.txt$/i.test(label)?label:cleanName(label+'.txt'),kind:'text',data,size:data.length,preview:text.slice(0,105)}]);
  }
  function addImage(mime,data,name) {
    const ext={'image/png':'.png','image/jpeg':'.jpg','image/webp':'.webp','image/gif':'.gif','image/bmp':'.bmp'}[mime];
    if(!ext||!data.length||data.length>MAX_IMAGE)fail('请使用 32 MB 以内的 PNG、JPEG、WEBP、GIF 或 BMP 图片');
    const label=cleanName(path.parse(name||'截图').name+ext);
    return add([{kind:'image',mime,name:label,data,size:data.length}]);
  }
  async function toggle(on){
    if(on&&process.versions.electron){
      if(!edge)edge=createEdge({invoke,openTool});
      await edge.show();
    }else edge?.close();
    enabled=on;
  }
  async function remove(items){
    const result=await commit(entries.filter(x=>!items.includes(x)));
    let pending=0;
    for(const x of items)await cleanup(x).catch(()=>pending++);
    return {...result,pending};
  }
  async function choose(op,items,target,name){
    const owner=host();
    if(!target||process.versions.electron){
      const dialog=dialogs||require('electron').dialog;
      const options={title:op==='compress'?'选择 ZIP 保存位置':op==='move'?'移动暂存副本到…':'复制到…',properties:['openDirectory','createDirectory']};
      const res=await dialog.showOpenDialog(owner,options);
      if(res.canceled||!res.filePaths.length)return {cancelled:true};
      target=res.filePaths[0];
      if(op==='move'){
        const review=await dialog.showMessageBox(owner,{type:'question',buttons:['取消','移动暂存副本'],defaultId:0,cancelId:0,
          message:'将 '+items.length+' 个暂存副本移到所选目录？',
          detail:target+'\n\n'+items.slice(0,6).map(x=>x.name).join('\n')+(items.length>6?'\n…':'')+'\n\n成功后从暂存区移除。原始文件保留在原处，同名文件自动编号。'});
        if(review.response!==1)return {cancelled:true};
      }
    }
    if(typeof target!=='string'||!path.isAbsolute(target))fail('请选择目标文件夹的绝对路径');
    const dir=await fs.realpath(target);
    if(!(await fs.stat(dir)).isDirectory())fail('目标不是文件夹');
    const rel=path.relative(await fs.realpath(root),dir);
    if(!rel||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep)))fail('请选择暂存区之外的文件夹');
    const rows=[];
    for(const x of items)rows.push({...x,file:await safeObject(x)});
    if(op==='compress'){
      const label=cleanName(name,'黑海岸暂存区.zip');
      const file=await unique(dir,/\.zip$/i.test(label)?label:label+'.zip');
      await writeZip(file,rows);
      return {...list(),file};
    }
    const files=[];
    for(const row of rows){
      const out=await unique(dir,row.name);
      try {await fs.copyFile(row.file,out,constants.COPYFILE_EXCL)}
      catch(e){fail('已复制 '+files.length+' 项。「'+row.name+'」未能写入，暂存副本保留。'+(e.code==='ENOSPC'?'目标磁盘空间不足。':''))}
      files.push(out);
    }
    return {...(op==='move'?await remove(items):list()),files};
  }
  async function handle(op,p={}){
    if(closed)fail('暂存区已关闭');
    await prepare();
    switch(op){
      case 'start':if(enabled)await toggle(true);return list();
      case 'settings':case 'list':return list();
      case 'set-enabled':{
        const old=enabled;
        await toggle(p.enabled===true);
        try{await atomic(prefs,{version:1,enabled})}catch(e){await toggle(old);throw e}
        notify();return list();
      }
      case 'open':openTool('stash');return {ok:true};
      case 'add-files':return addFiles(p.paths);
      case 'add-text':return addText(p.text,p.name);
      case 'add-image':{
        const match=/^data:(image\/(?:png|jpeg|webp|gif|bmp));base64,([a-z0-9+/=]+)$/i.exec(String(p.data||''));
        if(!match||match[2].length>MAX_IMAGE*1.34)fail('图片格式不支持或超过 32 MB');
        return addImage(match[1].toLowerCase(),Buffer.from(match[2],'base64'),p.name);
      }
      case 'paste':{
        const {clipboard}=require('electron');
        const img=clipboard.readImage();
        if(!img.isEmpty())return addImage('image/png',img.toPNG(),'剪贴板图片.png');
        return addText(clipboard.readText());
      }
      case 'read':{
        const [x]=select([p.id]);
        if(x.kind==='file')fail('请直接复制或拖出文件');
        const bytes=await fs.readFile(await safeObject(x));
        return {entry:safe(x),data:x.kind==='text'?bytes.toString('utf8'):'data:'+x.mime+';base64,'+bytes.toString('base64')};
      }
      case 'reveal':{
        const [x]=select([p.id]);
        const {clipboard,nativeImage,shell}=require('electron'),file=await safeObject(x);
        if(x.kind==='text')clipboard.writeText(await fs.readFile(file,'utf8'));
        else if(x.kind==='image')clipboard.writeImage(nativeImage.createFromPath(file));
        else shell.showItemInFolder(file);
        return {ok:true};
      }
      case 'drag':{
        const items=select(p.ids),paths=await Promise.all(items.map(safeObject));
        const {nativeImage}=require('electron');
        const icon=nativeImage.createFromPath(path.join(__dirname,'../vendor/app-icon.png')).resize({width:32,height:32});
        host().webContents.startDrag({file:paths[0],files:paths,icon});
        return {ok:true};
      }
      case 'remove':return remove(select(p.ids));
      case 'favorite':{
        const [x]=select([p.id]);
        const next={...x,favorite:p.value===undefined?!x.favorite:!!p.value};
        return {...await commit(entries.map(y=>y===x?next:y)),entry:safe(next)};
      }
      case 'copy':case 'move':case 'compress':return choose(op,select(p.ids),p.destination,p.name);
      default:fail('不支持的暂存区操作');
    }
  }
  function invoke(op,p){
    const task=queue.then(()=>handle(op,p));
    queue=task.catch(()=>{});
    return task;
  }
  return {invoke,start(){closed=false;return invoke('start').catch(e=>console.warn('暂存区',e.message))},close(){closed=true;edge?.close()}};
}
module.exports={createStashTools,cleanName};
