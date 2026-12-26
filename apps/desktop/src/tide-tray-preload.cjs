'use strict';
const {ipcRenderer,contextBridge}=require('electron');
contextBridge.exposeInMainWorld('tide',{
  onOpen:f=>ipcRenderer.on('tide:open',(_,v)=>f(v)),
  onStatus:f=>ipcRenderer.on('tide:status',(_,v)=>f(v)),
  portrait:()=>ipcRenderer.invoke('tide:art'),
  action:name=>ipcRenderer.invoke('tide:click',name)
});
