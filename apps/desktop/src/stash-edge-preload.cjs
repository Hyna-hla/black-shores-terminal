'use strict';
const {contextBridge, ipcRenderer, webUtils}=require('electron');
contextBridge.exposeInMainWorld('edgeStash',{
  call:(op,data)=>ipcRenderer.invoke('stash:edge',op,data),
  paths:files=>Array.from(files,f=>webUtils.getPathForFile(f)),
  expanded:fn=>ipcRenderer.on('stash:expanded',(_ev,on)=>fn(on))
});
