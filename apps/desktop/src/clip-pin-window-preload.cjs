'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('clipPinAPI', {
  onState: cb => ipcRenderer.on('clip-pin:state', (_e, value) => cb(value)),
  action: (op, payload) => ipcRenderer.invoke('clip-pin:action', op, payload || {}),
});
