'use strict';

const path=require('node:path');
const fs=require('node:fs');
const {calculate,convert}=require('./quick-math.cjs');

const commands={
  search:'快捷搜索',games:'游戏库',notes:'桌宠便签',stash:'暂存区',clipboard:'剪贴板',pin:'截图钉图',
  disk:'磁盘空间',residue:'软件残留',resources:'资源侦探',tools:'效率工具',home:'陪伴主页',haven:'潮间小站',community:'社区签到',chat:'桌宠轻聊'
};
const defaults=['search','games','notes','pin','clipboard','stash','resources','chat'];
const formats=/\.(?:pdf|txt|rtf|md|docx?|xlsx?|pptx?|csv|png|jpe?g|webp|gif|bmp|wav|mp[34]|mkv|flac|avi|webm)$/i;
const appFile=/\.(?:exe|lnk)$/i;
const keyOf=p=>path.resolve(p).toLowerCase();
const below=(r,f)=>{const s=path.relative(r,f);return s&&!s.startsWith('..'+path.sep)&&s!=='..'&&!path.isAbsolute(s)};
async function indexFolders(dirs,applications=false,stopped=()=>false){
  const entries=[],seen=new Set(),pending=dirs.map(dir=>[dir,0]);
  const start=Date.now(),limit=applications?5000:30000;
  let count=0,partial=false;
  scan:for(let i=0;i<pending.length;i++){
    if(stopped())return {entries:[],partial:true};
    if(i>=2400||Date.now()-start>3800){partial=true;break}
    const [dir,depth]=pending[i];
    if(seen.has(keyOf(dir)))continue;
    seen.add(keyOf(dir));
    let list;
    try{list=await fs.promises.readdir(dir,{withFileTypes:true})}catch{continue}
    for(const item of list){
      if(++count>limit){partial=true;break scan}
      if(item.isSymbolicLink()||item.name.startsWith('.')||/^(?:node_modules|System Volume Information|\$Recycle.Bin|desktop\.ini|thumbs\.db|AppData|Windows|ProgramData)$/i.test(item.name))continue;
      const file=path.join(dir,item.name);
      if(item.isDirectory()){if(depth<7)pending.push([file,depth+1]);else partial=true;continue}
      if(!item.isFile() || (applications&&!appFile.test(file)))continue;
      const name=applications?item.name.replace(appFile,''):item.name;
      entries.push({file,name,type:applications?'app':'file',match:name.normalize('NFKC').toLowerCase()});
    }
  }
  return {entries,partial};
}
function classify(input) {
  const q=String(input||'').slice(0,140).trim();
  const result=convert(q)??(/[+\-×*/÷%()=]/.test(q)||/\dx\d/i.test(q)?calculate(q):null);
  return {q,result:result===null?null:String(result)};
}
function createQuickTools({directory,settingsWindow,openAction,paused=()=>false}){
  const {app,BrowserWindow,screen,ipcMain,globalShortcut,dialog,shell,clipboard}=require('electron');
  const configFile=()=>path.join(directory(),'quick-tools.json');
  let prefs={side:0,extra:[],slots:defaults.map(action=>({action}))},panel=null,mode='',epoch=0,timer,pressed=0,down=false,disposed=false;
  try{
    const s=JSON.parse(fs.readFileSync(configFile(),'utf8'));
    if([5,6].includes(s.side))prefs.side=s.side;
    prefs.extra=(Array.isArray(s.extra)?s.extra:[]).filter(p=>typeof p==='string'&&path.isAbsolute(p)).slice(0,6);
    prefs.slots=prefs.slots.map((d,i)=>{
      const item=s.slots?.[i];
      if(item && Object.hasOwn(commands,item.action))return {action:item.action};
      if(typeof item?.file==='string'&&path.isAbsolute(item.file)&&appFile.test(item.file))return {file:item.file};
      return d;
    });
  }catch{}
  function save(){const f=configFile();fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f+'.tmp',JSON.stringify(prefs));fs.renameSync(f+'.tmp',f)}
  const userDirs=()=>[...new Set([...prefs.extra,...['desktop','documents','downloads','pictures'].map(k=>app.getPath(k))])];
  const startDirs=()=>[app.getPath('appData'),process.env.ProgramData].filter(Boolean).map(dir=>path.join(dir,'Microsoft','Windows','Start Menu','Programs'));
  let keyState=null,hotkey='',wheelkey='';
  let files,apps,refreshed=0,revision=0;
  const hits=new Map();
  function invalidate(){files=apps=null;revision++;hits.clear()}
  async function search(q){
    const {result,q:query}=classify(q);
    if(!query||result!==null)return {result,items:[]};
    if(Date.now()-refreshed>90000){invalidate();refreshed=Date.now()}
    const generation=revision;
    const stop=()=>disposed||generation!==revision;
    apps??=indexFolders(startDirs(),true,stop);
    files??=indexFolders(userDirs(),false,stop);
    const [a,b]=await Promise.all([apps,files]);
    if(stop())return {items:[]};
    const words=query.normalize('NFKC').toLowerCase().split(/\s+/);
    const select=({entries},max)=>entries.filter(row=>words.every(w=>row.match.includes(w))).sort((a,b)=>Number(b.match.startsWith(words[0]))-Number(a.match.startsWith(words[0]))||a.name.length-b.name.length).slice(0,max);
    const items=[...select(a,10),...select(b,25)].map(row=>{
      const id=row.type+'-'+require('node:crypto').randomUUID();
      hits.set(id,row);
      return {id,type:row.type,name:row.name,path:row.file,reveal:row.type==='file'&&!formats.test(row.file)};
    });
    while(hits.size>200)hits.delete(hits.keys().next().value);
    return {items,partial:a.partial||b.partial};
  }
  async function activate(id,reveal){
    const r=hits.get(id);
    if(!r||!(r.type==='app'?startDirs():userDirs()).some(root=>below(root,r.file)))return {error:'请刷新搜索结果后重试'};
    const stat=await fs.promises.lstat(r.file).catch(()=>null);
    if(!stat?.isFile()||stat.isSymbolicLink())return {error:'该文件已移动或不可用'};
    if(reveal||(r.type==='file'&&!formats.test(r.file)))shell.showItemInFolder(r.file);
    else{const err=await shell.openPath(r.file);if(err)return {error:err}}
    return {ok:true};
  }
  const snapshot=()=>({hotkey,wheelkey,mouse:!!keyState,side:prefs.side,extra:prefs.extra,commands,slots:prefs.slots.map(s=>({action:s.action,label:s.file?path.basename(s.file).replace(appFile,''):commands[s.action]}))});
  function dismiss(){epoch++;mode='';if(panel&&!panel.isDestroyed())panel.destroy();panel=null}
  function place(type){
    const point=screen.getCursorScreenPoint(),area=screen.getDisplayNearestPoint(point).workArea;
    const ring=type==='wheel',width=Math.min(area.width,ring?430:660),height=Math.min(area.height,ring?430:265);
    const clamp=(v,m,t)=>Math.min(t,Math.max(m,Math.round(v)));
    return {width,height,x:clamp(ring?point.x-width/2:area.x+(area.width-width)/2,area.x,area.x+area.width-width),
      y:clamp(ring?point.y-height/2:area.y+(area.height-height)*.32,area.y,area.y+area.height-height)};
  }
  async function show(type){
    if(disposed)return;
    if(panel&&!panel.isDestroyed()&&mode===type){if(panel.isVisible())dismiss();return}
    dismiss();
    const serial=epoch;mode=type;
    const w=panel=new BrowserWindow({...place(type),frame:false,show:false,transparent:true,alwaysOnTop:true,hasShadow:false,
      resizable:false,skipTaskbar:true,maximizable:false,minimizable:false,fullscreenable:false,title:'黑海岸 · '+(type==='wheel'?'快捷轮盘':'快捷搜索'),
      webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(__dirname,'quick-preload.cjs')}});
    w.setMenu(null);w.setAlwaysOnTop(true,'pop-up-menu');
    w.webContents.setWindowOpenHandler(()=>({action:'deny'}));w.webContents.on('will-navigate',e=>e.preventDefault());
    w.on('blur',()=>{if(w===panel)setImmediate(()=>{if(panel===w&&!w.isDestroyed()&&!w.isFocused())dismiss()})});
    w.on('closed',()=>{if(w===panel){panel=null;mode=''}});
    try{
      await w.loadFile(path.join(__dirname,'quick-panel.html'),{hash:type});
      if(epoch!==serial||w.isDestroyed())return;
      w.show();w.focus();
    }catch{if(w===panel)dismiss()}
  }
  async function runSlot(i){
    const s=prefs.slots[i];
    if(!s)return {error:'此快捷位置未设置'};
    if(s.file){const error=await shell.openPath(s.file);return error?{error}:{ok:true}}
    if(s.action==='search')void show('search');else openAction(s.action);
    return {ok:true};
  }
  function watch(){
    clearInterval(timer);pressed=0;down=false;
    if(!prefs.side||!keyState)return;
    timer=setInterval(()=>{
      if(paused()||!(keyState(prefs.side)&0x8000)){pressed=0;down=false;return}
      if(!pressed)pressed=Date.now();
      if(!down&&Date.now()-pressed>=420){down=true;void show('wheel')}
    },45);
    timer.unref();
  }
  async function invoke(op,p={}){
    if(op==='app-network')return require('./app-network.cjs').readAppNetwork();
    if(op==='state')return snapshot();
    if(op==='search')return search(p.query);
    if(op==='refresh'){invalidate();return snapshot()}
    if(op==='open')return activate(p.id,p.reveal);
    if(op==='copy'){const {result}=classify(p.query);if(result===null)return {error:'请输入算式或换算式'};clipboard.writeText(result);return {ok:true}}
    if(op==='show'){void show(p.page==='wheel'?'wheel':'search');return {ok:true}}
    if(op==='add-folder'){
      if(prefs.extra.length>=6)return {error:'最多再添加六个目录'};
      const picked=await dialog.showOpenDialog(settingsWindow(),{title:'添加本地搜索目录',properties:['openDirectory']});
      const dir=picked.filePaths[0];
      if(dir&&!userDirs().some(p=>keyOf(p)===keyOf(dir))){prefs.extra.push(dir);save();invalidate()}
      return snapshot();
    }
    if(op==='remove-folder'&&Number.isInteger(p.index)&&prefs.extra[p.index]){prefs.extra.splice(p.index,1);save();invalidate();return snapshot()}
    if(op==='side'&&[0,5,6].includes(p.side)){if(p.side&&!keyState)return {error:'本机无法读取侧键'};prefs.side=p.side;save();watch();return snapshot()}
    if(op==='reset'){prefs.slots=defaults.map(action=>({action}));save();return snapshot()}
    if(op==='slot'&&Number.isInteger(p.index)&&p.index>=0&&p.index<8){
      if(p.action==='choose'){
        const picked=await dialog.showOpenDialog(settingsWindow(),{title:'选择常用软件',properties:['openFile'],filters:[{name:'应用程序或快捷方式',extensions:['exe','lnk']}]});
        const file=picked.filePaths[0];
        if(file&&appFile.test(file))prefs.slots[p.index]={file};
      }else if(Object.hasOwn(commands,p.action))prefs.slots[p.index]={action:p.action};else return {error:'无效的快捷操作'};
      save();return snapshot();
    }
    return {error:'不支持的快捷操作'};
  }
  const channel='quick:action';
  ipcMain.handle(channel,async(ev,op,p={})=>{
    if(ev.sender!==panel?.webContents||ev.senderFrame!==ev.sender.mainFrame)return {error:'窗口已关闭'};
    try{
      if(op==='close'){dismiss();return {ok:true}}
      if(op==='fit'&&mode==='search'&&Number.isFinite(p.height)){
        const area=screen.getDisplayMatching(panel.getBounds()).workArea;
        const b=panel.getBounds(),height=Math.min(area.height,Math.max(218,Math.min(490,Math.ceil(p.height))));
        if(b.height!==height)panel.setBounds({...b,y:Math.min(b.y,area.y+area.height-height),height});
        return {ok:true};
      }
      if(op==='slot'&&mode==='wheel'&&Number.isInteger(p.index)&&p.index>=0&&p.index<8){
        const s=prefs.slots[p.index];
        if(!s.file){dismiss();return runSlot(p.index)}
        const r=await runSlot(p.index);if(r.ok)dismiss();return r;
      }
      if(!['state','search','open','copy'].includes(op))return {error:'无效操作'};
      const target=panel,r=await invoke(op,p);
      if(target===panel&&r.ok)dismiss();
      return r;
    }catch(e){return {error:e.message}}
  });
  function start(){
    try{keyState=require('koffi').load('user32.dll').func('short __stdcall GetAsyncKeyState(int vKey)')}catch{}
    watch();
    function register(keys,task){for(const k of keys)try{if(globalShortcut.register(k,task))return k}catch{}return ''}
    hotkey=register(['Alt+Space','Ctrl+Alt+Space'],()=>void show('search'));
    wheelkey=register(['Ctrl+Alt+Q'],()=>void show('wheel'));
    return {hotkey,wheelkey};
  }
  function close(){if(disposed)return;disposed=true;clearInterval(timer);dismiss();invalidate();ipcMain.removeHandler(channel);for(const k of [hotkey,wheelkey])if(k)globalShortcut.unregister(k)}
  return {invoke,start,close};
}
module.exports={createQuickTools,indexFolders,classify};
