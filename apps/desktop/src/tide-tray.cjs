'use strict';
const { BrowserWindow, screen, ipcMain, Menu }=require('electron');
const path=require('node:path');

const panelSize={width:374,height:558};
// The native menu stays available for the original advanced actions and for recovery.
function boundsNear(point,area){
  const w=Math.min(panelSize.width,area.width), h=Math.min(panelSize.height,area.height);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const x=clamp(Math.round(point.x-w/2),area.x,area.x+area.width-w);
  const y=clamp(Math.round(point.y>area.y+area.height/2?point.y-h-2:point.y+2),area.y,area.y+area.height-h);
  return {x,y,width:w,height:h};
}
function createPanel({tray,read,perform,portrait,nativeItems}){
  let panel=null, pending=null, revision=0,release,desired=false;
  function hide(){
    desired=false;revision++;
    if(!panel||panel.isDestroyed())return;
    panel.hide();clearTimeout(release);
    release=setTimeout(()=>{if(panel&&!panel.isDestroyed()&&!panel.isVisible())panel.destroy()},45000);
  }
  function classic(){
    hide();
    tray.popUpContextMenu(Menu.buildFromTemplate(nativeItems()));
  }
  function ensurePanel(){
    if(pending)return pending;
    if(panel&&!panel.isDestroyed())return Promise.resolve(panel);
    const target=panel=new BrowserWindow({
      ...panelSize,show:false,frame:false,transparent:true,backgroundColor:'#00000000',
      hasShadow:false,skipTaskbar:true,resizable:false,movable:false,maximizable:false,minimizable:false,
      fullscreenable:false,alwaysOnTop:true,autoHideMenuBar:true,title:'黑海岸 · 快捷面板',
      webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,preload:path.join(__dirname,'tide-tray-preload.cjs')}
    });
    target.setMenu(null);
    target.setAlwaysOnTop(true,'pop-up-menu');
    target.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    target.webContents.on('will-navigate',e=>e.preventDefault());
    target.on('blur',()=>{if(target===panel)hide()});
    target.on('closed',()=>{if(panel===target){panel=null;pending=null;clearTimeout(release)}});
    target.webContents.on('render-process-gone',()=>{if(!target.isDestroyed())target.destroy()});
    pending=target.loadFile(path.join(__dirname,'tide-tray.html')).then(()=>target).finally(()=>{if(target===panel)pending=null});
    return pending;
  }
  function refresh(){
    if(panel&&!panel.isDestroyed()&&!pending&&desired)panel.webContents.send('tide:status',read());
  }
  async function open(){
    if(desired&&panel?.isVisible()){hide();return}
    clearTimeout(release);
    const serial=++revision;desired=true;
    const cursor=screen.getCursorScreenPoint(),area=screen.getDisplayNearestPoint(cursor).workArea;
    try{
      const p=await ensurePanel();
      if(!desired||serial!==revision||p.isDestroyed())return;
      p.setBounds(boundsNear(cursor,area),false);
      p.webContents.send('tide:open',read());
      p.show();p.focus();
    }catch(err){
      if(serial!==revision)return;
      if(panel&&!panel.isDestroyed())panel.destroy();
      classic();
    }
  }
  ipcMain.handle('tide:art',async(e)=>{
    if(!panel||e.sender!==panel.webContents||!desired)return null;
    try{return await portrait()}catch{return null}
  });
  ipcMain.handle('tide:click',async(e,action)=>{
    if(!panel||e.sender!==panel.webContents||!desired||typeof action!=='string')return;
    if(action==='dismiss'){hide();return}
    if(action==='advanced'){classic();return}
    if(['home','games','notes','map','community','appearance','garden','accounts','videos','roster','journal','journal-focus','haven','github','chat','quit'].includes(action))hide();
    try{
      const error=await perform(action);
      if(desired)refresh();
      return error||'';
    }catch{return '暂时无法执行，请重试'}
  });
  tray.on('right-click',event=>{if(event?.shiftKey)classic();else open().catch(classic)});
  return {hide,refresh,open};
}
module.exports={createPanel,boundsNear};
