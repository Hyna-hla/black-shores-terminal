'use strict';
const path = require('node:path');
function edgeBounds(area, expanded) {
  const width = Math.min(area.width,expanded ? 288 : 32), height = Math.min(area.height,expanded ? 196 : 106);
  return {x:area.x+area.width-width,y:area.y+Math.round((area.height-height)/2),width,height};
}
function createEdge({invoke,openTool}, {BrowserWindow,screen,ipcMain}=require('electron')) {
  let panel, loaded, expanded = false;
  const arrange = () => {
    if (!panel || panel.isDestroyed()) return;
    panel.setBounds(edgeBounds(screen.getPrimaryDisplay().workArea,expanded));
    panel.webContents.send('stash:expanded',expanded);
  };
  const close = () => {
    screen.removeListener('display-metrics-changed',arrange);
    screen.removeListener('display-removed',arrange);
    ipcMain.removeHandler('stash:edge');
    const previous=panel;
    panel=null;loaded=null;expanded=false;
    if (previous&&!previous.isDestroyed()) previous.destroy();
  };
  const show = async () => {
    if (panel&&!panel.isDestroyed()) return loaded;
    const window = panel = new BrowserWindow({
      ...edgeBounds(screen.getPrimaryDisplay().workArea,false), show:false,
      frame:false, transparent:true, resizable:false, movable:false, minimizable:false,
      maximizable:false, skipTaskbar:true, alwaysOnTop:true, hasShadow:false,
      fullscreenable:false, title:'黑海岸 · 边缘暂存', backgroundColor:'#00000000',
      webPreferences:{preload:path.join(__dirname,'stash-edge-preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}
    });
    window.setMenu(null);
    window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    window.webContents.on('will-navigate',e=>e.preventDefault());
    window.on('closed',()=>{if(panel===window){panel=null;close()}});
    screen.on('display-metrics-changed',arrange);
    screen.on('display-removed',arrange);
    ipcMain.handle('stash:edge',async (e,op,data)=>{
      if (!panel||e.sender!==panel.webContents||e.senderFrame!==panel.webContents.mainFrame) return {error:'请从边缘暂存区操作'};
      if (op==='expand'||op==='collapse'){expanded=op==='expand';arrange();return {ok:true}}
      if (op==='open'){expanded=false;arrange();openTool('stash');return {ok:true}}
      if(!['add-files','add-text','add-image','paste','list'].includes(op))return {error:'此操作不可用'};
      try {
        const result=await invoke(op,data);
        return {count:result.items.length};
      }catch(err){return {error:err.message||'暂存失败'}}
    });
    loaded=window.loadFile(path.join(__dirname,'stash-edge.html')).then(()=>{
      if(panel===window&&!window.isDestroyed())window.showInactive();
    }).catch(err=>{if(panel===window)close();throw err});
    return loaded;
  };
  return {show,close};
}
module.exports={createEdge,edgeBounds};
