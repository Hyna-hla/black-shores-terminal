'use strict';
const {ipcMain,dialog,shell,clipboard,app}=require('electron');
const {createAccountCenter}=require('./account-center.cjs');

function attachAccounts(windowForSettings,refreshTray) {
  const pick=async options=>{
    const w=windowForSettings();
    if (!w || w.isDestroyed()) return '';
    const r=await dialog.showOpenDialog(w,options);
    return r.canceled?'':r.filePaths[0];
  };
  const service=createAccountCenter({
    local:process.env.LOCALAPPDATA,
    ui:{
      icon:async exe=>{
        const image=await app.getFileIcon(exe,{size:'normal'});
        return image.isEmpty()?'':image.resize({width:32,height:32}).toDataURL();
      },
      program:m=>pick({title:'选择 '+m.names.join(' / ')+' 的官方程序',properties:['openFile'],
        filters:[{name:'Windows 应用程序',extensions:['exe']}]}),
      folder:()=>pick({title:'选择本机工作目录',properties:['openDirectory']}),
      copy:text=>clipboard.writeText(text),
      confirm:async a=>{
        const w=windowForSettings();
        if (!w||w.isDestroyed())return false;
        const r=await dialog.showMessageBox(w,{type:'warning',title:'移除独立账号',
          message:'移除「'+a.name+'」的本地资料？',
          detail:'请先关闭这个账号的窗口。独立目录内的登录信息、设置、缓存和本地会话记录将移到回收站。保留工作目录、其他账号和原客户端。此操作不会注销在线账户。',
          buttons:['取消','移到回收站'],cancelId:0,defaultId:0,noLink:true});
        return r.response===1;
      },
      trash:dir=>shell.trashItem(dir)
    },
    notify:()=>{
      const w=windowForSettings();
      if (w && !w.isDestroyed()) w.webContents.send('accounts:change');
      refreshTray();
    }
  });
  ipcMain.handle('accounts:invoke',(e,op,payload)=>{
    const w=windowForSettings();
    if (!w || w.isDestroyed() || e.sender!==w.webContents ||
        e.senderFrame!==w.webContents.mainFrame) return {ok:false,msg:'不可用'};
    return service.invoke(op,payload);
  });
  app.on('before-quit',service.cancel);
  return {
    recent:service.recent,
    cancel:service.cancel,
    async quick(id) {
      if (!service.recent().some(a=>a.id===id))return '列表已更新，请重新打开。';
      const r=await service.invoke('open',{id,fromTray:true});
      return r.ok?'已启动独立账号。':r.msg;
    }
  };
}
module.exports={attachAccounts};
