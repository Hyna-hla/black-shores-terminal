'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('quickAPI',{call:(op,payload)=>ipcRenderer.invoke('quick:action',op,payload)});
