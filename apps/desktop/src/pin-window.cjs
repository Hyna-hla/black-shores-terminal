'use strict';
const path = require('node:path');

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function createPinWindows({ electron, getPin, getImage, invoke, onMove, onClose, onError }) {
  const windows = new Map();
  const channel = 'clip-pin:action';
  let listening = false;
  function bind() {
    if (listening) return;
    electron.ipcMain.handle(channel, (event, op, data = {}) => {
      const entry = [...windows.values()].find(({win}) => win.webContents === event.sender);
      if (!entry || !getPin(entry.id) || event.senderFrame !== event.sender.mainFrame) return {error:'钉图已关闭'};
      const id = entry.id;
      if (op === 'update-pin' || op === 'delete-pin') {
        const result=invoke(op,{id,scale:data.scale,opacity:data.opacity});
        return result.error ? {error:result.error} : {ok:true};
      }
      if (op === 'ocr') return invoke(op,{pinId:id});
      if (op === 'copy') return invoke(op,{id:getPin(id).itemId});
      if (op === 'copy-text') return invoke(op,{text:data.text});
      if (op === 'translate-confirm') return invoke(op,{text:data.text,confirm:data.confirm});
      return {error:'钉图不支持此操作'};
    });
    listening = true;
  }
  function bounds(pin, entry) {
    const area = electron.screen.getDisplayNearestPoint({x:Math.round(pin.x),y:Math.round(pin.y)}).workArea;
    const {width:w,height:h} = entry;
    const factor = Math.min(pin.scale * Math.min(1,720/w,500/h), area.width/w, (area.height-38)/h);
    const width = clamp(Math.round(w*factor)+2,270,area.width);
    const height = clamp(Math.round(h*factor)+38,120,area.height);
    return {x:clamp(Math.round(pin.x),area.x,area.x+area.width-width),
      y:clamp(Math.round(pin.y),area.y,area.y+area.height-height),width,height};
  }
  function update(pin, initial = false) {
    const entry = windows.get(pin.id);
    if (!entry || entry.win.isDestroyed()) return;
    const {win} = entry;
    win.setOpacity(pin.opacity);
    win.setBounds(bounds(pin,entry));
    const factor=pin.scale*Math.min(1,720/entry.width,500/entry.height);
    const view = {scale:pin.scale,opacity:pin.opacity,
      width:Math.max(1,Math.round(entry.width*factor)),height:Math.max(1,Math.round(entry.height*factor))};
    if (initial) view.image = getImage(pin.itemId).toDataURL();
    win.webContents.send('clip-pin:state',view);
  }
  function close(id) {
    const entry = windows.get(id);
    if (!entry) return;
    windows.delete(id);
    if (!entry.win.isDestroyed()) entry.win.destroy();
  }
  function open(pin) {
    if (!electron.BrowserWindow) return;
    const previous = windows.get(pin.id)?.win;
    if (previous && !previous.isDestroyed()) { previous.show(); previous.focus(); return; }
    const img = getImage(pin.itemId);
    if (!img || img.isEmpty()) throw new Error('钉图文件已损坏或丢失');
    bind();
    const entry = {id:pin.id,...img.getSize()};
    const win = entry.win = new electron.BrowserWindow({
      ...bounds(pin,entry), show:false, frame:false, resizable:false, movable:true, alwaysOnTop:true,
      skipTaskbar:true, minimizable:false, maximizable:false, fullscreenable:false, title:'黑海岸终端 · 钉图',
      webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,
        preload:path.join(__dirname,'clip-pin-window-preload.cjs')}
    });
    windows.set(pin.id,entry);
    win.setAlwaysOnTop(true,'floating');
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',event=>event.preventDefault());
    win.on('moved',()=>{
      if (win.isDestroyed() || !windows.has(pin.id)) return;
      const [x,y] = win.getPosition();
      onMove(pin.id,x,y);
    });
    win.on('closed',()=>{ if(windows.delete(pin.id)) onClose(pin.id); });
    win.loadFile(path.join(__dirname,'clip-pin-window.html')).then(()=>{
      if (!win.isDestroyed() && getPin(pin.id)) { update(getPin(pin.id),true); win.show(); }
    }).catch(()=>{ close(pin.id); onError('桌面钉图窗口加载失败，请重新打开'); });
  }
  return {open,update,close,dispose(){
    for (const id of windows.keys()) close(id);
    if (listening) electron.ipcMain.removeHandler(channel);
    listening = false;
  }};
}
module.exports={createPinWindows};
