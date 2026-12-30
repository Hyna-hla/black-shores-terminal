'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {createPinWindows} = require('./pin-window.cjs');
const {windowsIntegration,recognize} = require('./clip-windows.cjs');
const HOTKEY = 'Control+Alt+V';
const STORE = 'clip-tools.json';
const IMAGE_DIR = 'clip-images';
const VERSION = 1;
const MAX_ITEMS = 200;
const MAX_PINS = 32;
const MAX_TEXT = 10000;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MIME_RE = /^image\/(png|jpe?g|webp|gif)$/i;
const safeId = v => typeof v === 'string' && /^[a-z0-9-]{12,80}$/i.test(v);
const safeFile = v => typeof v === 'string' && /^img-[a-f0-9-]{12,80}\.bin$/i.test(v);
const idFor = p => p + '-' + crypto.randomBytes(10).toString('hex');
const now = () => Date.now();
function normalizeText(v) { return typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, MAX_TEXT) : ''; }
function mimeFor(v) { return MIME_RE.test(v || '') ? String(v).toLowerCase() : ''; }
function imageData(raw, mime) {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/^data:(image\/[^;]+);base64,([a-z0-9+/=\s]+)$/i);
  const type = mimeFor(m && m[1] || mime);
  const encoded = (m && m[2] || raw).replace(/\s+/g, '');
  if (!type || !/^[a-z0-9+/=]+$/i.test(encoded) || encoded.length % 4 === 1) return null;
  const bytes = Buffer.from(encoded, 'base64');
  return bytes.length && bytes.length <= MAX_IMAGE_BYTES ? { mime: type, bytes } : null;
}
function atomic(file, value) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(value, null, 2)); fs.renameSync(tmp, file); }
function emptyState() { return { version: VERSION, enabled: false, items: [], pins: [], queue: [], queueIndex: 0, updatedAt: now() }; }
function cleanItem(v) {
  if (!v || !safeId(v.id)) return null;
  if (v.kind === 'text') { const text = typeof v.text === 'string' ? v.text.slice(0,MAX_TEXT) : ''; return text ? { id:v.id, kind:'text', text, createdAt:Number.isSafeInteger(v.createdAt) ? v.createdAt : now(), updatedAt:Number.isSafeInteger(v.updatedAt) ? v.updatedAt : now(), pinned:!!v.pinned, favorite:!!v.favorite } : null; }
  if (v.kind === 'image' && safeFile(v.file) && mimeFor(v.mime)) return { id:v.id, kind:'image', file:v.file, hash:v.hash, manual:v.manual===true, mime:mimeFor(v.mime), bytes:Number.isSafeInteger(v.bytes) ? v.bytes : 0, createdAt:Number.isSafeInteger(v.createdAt) ? v.createdAt : now(), pinned:!!v.pinned, favorite:!!v.favorite };
  return null;
}
function readState(root) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(root, STORE), 'utf8')), s = emptyState();
    s.enabled = v.enabled === true;
    s.items = Array.isArray(v.items) ? v.items.map(cleanItem).filter(Boolean).slice(0, MAX_ITEMS+MAX_PINS) : [];
    s.pins = Array.isArray(v.pins) ? v.pins.filter(p => safeId(p.id) && safeId(p.itemId)).slice(0, MAX_PINS).map(p => ({ id:p.id, itemId:p.itemId, x:Number.isFinite(p.x) ? p.x : 24, y:Number.isFinite(p.y) ? p.y : 24, scale:Number.isFinite(p.scale) ? Math.max(.15, Math.min(5,p.scale)) : 1, opacity:Number.isFinite(p.opacity) ? Math.max(.15, Math.min(1,p.opacity)) : 1, createdAt:Number.isSafeInteger(p.createdAt) ? p.createdAt : now(), alwaysOnTop:p.alwaysOnTop !== false })) : [];
    s.pins = s.pins.filter(p=>s.items.some(i=>i.id===p.itemId && i.kind==='image'));
    return s;
  } catch { return emptyState(); }
}
function createClipboardTools({directory,openTool=()=>{},openExternal,settingsWindow=()=>null,onChange=()=>{},runtime,windows}={}) {
  const root = path.resolve(directory());
  const state = readState(root);
  const electron = runtime || (()=>{try{return require('electron')}catch{return {}}})();
  const native = windows || (electron.clipboard ? windowsIntegration() : null);
  const itemFor = id => state.items.find(item=>item.id===id);
  const getPin = id => state.pins.find(pin=>pin.id===id);
  const fileFor = item => path.join(root,IMAGE_DIR,item.file);
  const thumbnails = new Map();
  let closed=false, timer, lastSequence, hotkey=false, pendingPaste, status='', started=false;
  let captureTimer, captureStart, captureSequence;
  function save() {
    fs.mkdirSync(root,{recursive:true});
    state.updatedAt = now();
    atomic(path.join(root,STORE),{...state,queue:[],queueIndex:0});
  }
  function image(id) {
    const item=itemFor(id);
    if(item?.kind!=='image') return null;
    try{return electron.nativeImage?.createFromBuffer(fs.readFileSync(fileFor(item)));}catch{return null;}
  }
  function preview(item) {
    if (thumbnails.has(item.id)) return thumbnails.get(item.id);
    try {
      let ret;
      if (!electron.nativeImage) ret='data:'+item.mime+';base64,'+fs.readFileSync(fileFor(item)).toString('base64');
      else {
        const img=image(item.id);
        if (!img || img.isEmpty()) return '';
        const {width,height}=img.getSize();
        const ratio=Math.min(1,136/width,112/height);
        ret=img.resize({width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))}).toDataURL();
      }
      thumbnails.set(item.id,ret);
      return ret;
    } catch {return '';}
  }
  function view(withPreview=true) {
    const project=i=>i?.kind==='image'?{id:i.id,kind:i.kind,favorite:i.favorite,createdAt:i.createdAt,bytes:i.bytes,preview:withPreview?preview(i):''}:{...i};
    const items=state.items.filter(i=>!i.manual).map(project);
    return {enabled:state.enabled,count:items.length,items,pins:state.pins.map(p=>({...p,item:project(itemFor(p.itemId))})),
      queue:[...state.queue],queueIndex:state.queueIndex,hotkey,status,capturing:!!captureTimer,maxItems:MAX_ITEMS};
  }
  function notify(op) {
    try {onChange(op);}catch{}
    const w=settingsWindow();
    if (w && !w.isDestroyed()) try{w.webContents.send('clip:changed');}catch{}
  }
  function changed(op) { save();notify(op);return view(false); }
  const pins=createPinWindows({electron,getPin,getImage:image,invoke,
    onMove(id,x,y){const pin=getPin(id);if(pin && (pin.x!==x || pin.y!==y)){pin.x=x;pin.y=y;save();}},
    onClose:id=>{if(!closed)invoke('delete-pin',{id});},
    onError:error=>{status=error;notify('error');}
  });
  function remove(item) {
    state.items=state.items.filter(entry=>entry!==item);
    thumbnails.delete(item.id);
    if (item.kind==='image') try{fs.unlinkSync(fileFor(item));}catch{}
  }
  function used(item) {return state.pins.some(pin=>pin.itemId===item.id);}
  function trim() {
    while (state.items.filter(i=>!i.manual).length>MAX_ITEMS) {
      const expired=[...state.items].reverse().find(i=>!i.manual&&!i.favorite&&!state.queue.includes(i.id));
      if (!expired) break;
      if (used(expired)) expired.manual=true;
      else remove(expired);
    }
  }
  function addText(raw,exact=false) {
    const text=exact?raw:normalizeText(raw);
    if (typeof text!=='string' || !text.trim()) return {error:'剪贴板文字为空'};
    if (text.length>MAX_TEXT) return {error:'超过 1 万字，已跳过本次记录'};
    const old=state.items.find(i=>i.kind==='text'&&i.text===text);
    const item=old||{id:idFor('clip'),kind:'text',text,createdAt:now(),favorite:false};
    item.updatedAt=now();
    state.items=[item,...state.items.filter(i=>i!==item)];
    trim();
    return changed('record-text');
  }
  function storeImage(data,manual) {
    if (!data || data.bytes.length>MAX_IMAGE_BYTES) return {error:'图片格式不支持或超过 20 MB'};
    const hash=crypto.createHash('sha256').update(data.bytes).digest('hex');
    const old=state.items.find(i=>i.kind==='image'&&i.hash===hash);
    if (old) {
      if (!manual) old.manual=false;
      state.items=[old,...state.items.filter(i=>i!==old)];
      return old;
    }
    const img=electron.nativeImage?.createFromBuffer(data.bytes);
    if (img && img.isEmpty()) return {error:'这张图片无法解码，请使用 PNG 或 JPEG'};
    const item={id:idFor('clip'),file:idFor('img')+'.bin',kind:'image',mime:data.mime,bytes:data.bytes.length,hash,createdAt:now(),manual,favorite:false};
    fs.mkdirSync(path.join(root,IMAGE_DIR),{recursive:true});
    fs.writeFileSync(fileFor(item),data.bytes);
    state.items.unshift(item);
    return item;
  }
  function pin(item,p={}) {
    if (item?.kind!=='image') return {error:'请选择图片条目'};
    if (state.pins.length>=MAX_PINS) return {error:'已有 32 张钉图，请先移除一张'};
    const offset=24+state.pins.length%8*24;
    const area=electron.screen?.getPrimaryDisplay().workArea;
    const value={id:idFor('pin'),itemId:item.id,x:p.x??((area?.x||0)+offset),y:p.y??((area?.y||0)+offset),scale:1,opacity:1,createdAt:now(),alwaysOnTop:true};
    state.pins.unshift(value);
    try {pins.open(value);} catch(e) {
      state.pins.shift();
      if (item.manual&&!used(item)) remove(item);
      return {error:e.message};
    }
    trim();
    return changed('pin');
  }
  function ingest(data,asPin,p={}) {
    if(asPin && state.pins.length>=MAX_PINS)return {error:'已有 32 张钉图，请先移除一张'};
    const item=storeImage(data,asPin&&!state.enabled);
    if(item.error)return item;
    if(asPin)return pin(item,p);
    trim();
    return changed('record-image');
  }
  function systemImage() {
    const img=electron.clipboard?.readImage();
    return img&&!img.isEmpty()?{mime:'image/png',bytes:img.toPNG()}:null;
  }
  function write(item) {
    const c=electron.clipboard;
    if(!c)return {error:'当前运行环境没有系统剪贴板接口'};
    if(item.kind==='text') c.writeText(item.text);
    else {
      const img=image(item.id);
      if(!img||img.isEmpty())return {error:'图片内容已损坏'};
      c.writeImage(img);
    }
    lastSequence=native?.sequence();
    return {ok:true,itemId:item.id};
  }
  function stopQueue() {
    if (hotkey) electron.globalShortcut.unregister(HOTKEY);
    hotkey=false;
    clearInterval(pendingPaste);pendingPaste=null;
    state.queue=[]; state.queueIndex=0;
  }
  function next(paste=false) {
    const item=itemFor(state.queue[state.queueIndex]);
    if (!item) {stopQueue();return {done:true};}
    const result=write(item);
    if (result.error) return result;
    if (paste) native.paste();
    const index=++state.queueIndex, done=index>=state.queue.length;
    if (done) {stopQueue();status='已处理完全部粘贴项';}
    notify('queue-next');
    return {...result,done,queueIndex:index};
  }
  function pasteOne() {
    if (pendingPaste || closed) return;
    const target=native.foreground(), start=now();
    pendingPaste=setInterval(()=>{
      if (now()-start<2200 && !native.released()) return;
      clearInterval(pendingPaste);pendingPaste=null;
      if (!target || target!==native.foreground() || !native.released()) {
        status='目标窗口已改变，未粘贴。请重新按快捷键。';notify('queue-paused');return;
      }
      try { const r=next(true); if(r.error){status=r.error;notify('queue-error');} }
      catch {status='粘贴未完成，请检查目标窗口';notify('queue-error');}
    },30);
  }
  function queue(ids) {
    stopQueue();
    const keys=Array.isArray(ids)?[...new Set(ids.filter(id=>itemFor(id)&&!itemFor(id).manual))]:[];
    if (!keys.length)return {error:'请按要粘贴的顺序勾选条目'};
    if (electron.globalShortcut) {
      if (!native) return {error:'当前系统无法模拟粘贴，请逐项复制'};
      try {hotkey=electron.globalShortcut.register(HOTKEY,pasteOne);}catch{}
      if (!hotkey)return {error:'Ctrl + Alt + V 已被占用，请释放该快捷键后重试'};
    }
    state.queue=keys;
    status='切到目标窗口，每按一次 Ctrl + Alt + V 粘贴一项';
    notify('queue-start');return view(false);
  }
  function stopCapture() {clearInterval(captureTimer);captureTimer=null;}
  async function snip() {
    if (!openExternal) return {error:'请按 Win + Shift + S 截图，再点击「钉住剪贴板图片」'};
    stopCapture();
    captureStart=now();
    captureSequence=native?.sequence();
    try { await openExternal('ms-screenclip:'); }
    catch { return {error:'无法启动截图工具，请按 Win + Shift + S 截图后手动钉住'}; }
    if (!native || closed) return {message:'截图完成后，请点击「钉住剪贴板图片」'};
    captureTimer=setInterval(()=>{
      if(now()-captureStart>45000) {
        stopCapture();status='截图等待已结束，也可直接钉住剪贴板图片';notify('capture-timeout');return;
      }
      const seq=native.sequence();
      if (seq===captureSequence) return;
      try {
        const data=systemImage();
        if (!data) {captureSequence=seq;return;}
        stopCapture();
        lastSequence=seq;
        const r=ingest(data,true);
        status=r.error||'截图已钉到桌面';
        notify('capture-end');
      }catch{stopCapture();status='无法读取截图，请手动钉住剪贴板图片';notify('capture-error');}
    },350);
    status='等待新截图，45 秒内复制的第一张图片会钉到桌面';
    notify('capture-start');
    return {ok:true,message:status};
  }
  async function translate(p) {
    const text=normalizeText(p.text);
    if (!text || p.confirm!==true) return {error:'请先核对需要翻译的文字并确认'};
    if (!openExternal)return {error:'无法打开浏览器'};
    if (text.length>2000)return {error:'请分段翻译，每次最多 2000 字'};
    try {await openExternal('https://translate.google.com/?sl=auto&tl=zh-CN&text='+encodeURIComponent(text));return {ok:true};}
    catch{return {error:'无法打开翻译页面'};}
  }
  function invoke(op,p={}) {
    if(closed)return {error:'剪贴板工具已关闭'};
    if(op==='view')return view();
    if(op==='set-enabled'){
      state.enabled=p.enabled===true;
      if(state.enabled)start();else stop();
      return changed('settings');
    }
    if(op==='record-text')return state.enabled?addText(p.text):{error:'剪贴板历史已关闭'};
    if(op==='record-image')return state.enabled?ingest(imageData(p.data,p.mime),false):{error:'剪贴板历史已关闭'};
    if(op==='capture')return ingest(imageData(p.data,p.mime),true,p);
    if(op==='snip')return snip();
    if(op==='cancel-capture'){stopCapture();status='已取消等待截图';notify(op);return {ok:true};}
    if(op==='capture-system'||(op==='pin-current'&&!p.id)) {
      const data=systemImage();
      if(!data)return {error:'剪贴板中没有图片，请先截图或复制图片'};
      stopCapture();return ingest(data,true);
    }
    if(op==='copy-text')return p.text&&typeof p.text==='string'?write({kind:'text',text:p.text}):{error:'没有可复制的文字'};
    const item=itemFor(p.id);
    if(op==='copy')return item?write(item):{error:'剪贴板条目不存在'};
    if(op==='favorite'){
      if(!item)return {error:'剪贴板条目不存在'};
      item.favorite=!item.favorite;
      return changed(op);
    }
    if(op==='delete'||op==='clear') {
      if (op==='delete'&&!item) return {error:'剪贴板条目不存在'};
      for (const target of op==='clear'?[...state.items]:[item]) {
        if (state.queue.includes(target.id)) stopQueue();
        if(used(target)){target.manual=true;target.favorite=false;}else remove(target);
      }
      return changed(op);
    }
    if(op==='queue')return queue(p.ids);
    if(op==='next-queue')return next();
    if(op==='cancel-queue'){stopQueue();status='已结束连续粘贴';notify(op);return view(false);}
    if(op==='pin-current')return pin(item,p);
    const x=getPin(p.id);
    if(['open-pin','update-pin','delete-pin'].includes(op)&&!x)return {error:'钉图不存在'};
    if(op==='open-pin'){try{pins.open(x);return {ok:true};}catch(e){return {error:e.message};}}
    if(op==='update-pin'){
      if(Number.isFinite(p.opacity))x.opacity=Math.max(.15,Math.min(1,p.opacity));
      if(Number.isFinite(p.scale))x.scale=Math.max(.15,Math.min(5,p.scale));
      for(const key of ['x','y']) if(Number.isFinite(p[key]))x[key]=Math.round(p[key]);
      pins.update(x);
      save();notify(op);
      return {ok:true,pins:state.pins.map(pin=>({...pin}))};
    }
    if(op==='delete-pin'){
      pins.close(x.id);
      state.pins=state.pins.filter(pin=>pin!==x);
      const imageItem=itemFor(x.itemId);
      if(imageItem?.manual && !used(imageItem))remove(imageItem);
      return changed(op);
    }
    if(op==='ocr'){
      const target=item||itemFor(getPin(p.pinId)?.itemId);
      if(target?.kind!=='image')return {error:'请选择图片条目'};
      return recognize(fileFor(target)).catch(()=>({error:'无法启动 Windows 本地识别服务'}));
    }
    if(op==='translate') {
      const text=normalizeText(p.text);
      return text?{requiresConfirmation:true,url:'https://translate.google.com/?sl=auto&tl=zh-CN&text='+encodeURIComponent(text)}:{error:'没有可翻译的文字'};
    }
    if(op==='translate-confirm')return translate(p);
    if(op==='open'){openTool(p.page==='pin'?'pin':'clipboard');return {ok:true};}
    return {error:'不支持的剪贴板工具操作'};
  }
  function poll() {
    if(closed||!state.enabled||!electron.clipboard)return;
    try {
      const seq=native?.sequence();
      if (native&&seq===lastSequence) return;
      if (native) lastSequence=seq;
      const c=electron.clipboard;
      const formats=c.availableFormats?.()||[];
      if(formats.some(f=>/ExcludeClipboardContentFromMonitorProcessing|CanIncludeInClipboardHistory|CanUploadToCloudClipboard/i.test(f)))return;
      if (formats.some(f=>/^image\//.test(f))) {
        const data=systemImage();
        if (data) {
          if (!native && state.items[0]?.hash===crypto.createHash('sha256').update(data.bytes).digest('hex'))return;
          ingest(data,false);
          return;
        }
      }
      const text=c.readText();
      if(text && text!==state.items[0]?.text)addText(text,true);
    }catch{}
  }
  function start(){
    if(closed)return;
    if(!started){
      started=true;
      for(const p of state.pins)try{pins.open(p);}catch(e){status=e.message;}
    }
    if(timer||!state.enabled||!electron.clipboard)return;
    lastSequence=native?.sequence();
    timer=setInterval(poll,700);
    timer.unref?.();
  }
  function stop(){clearInterval(timer);timer=null;}
  return {invoke,start,stop,close(){closed=true;stop();stopQueue();stopCapture();pins.dispose();}};
}
module.exports={createClipboardTools,normalizeText,imageData,readState,emptyState,MAX_ITEMS,MAX_PINS};
