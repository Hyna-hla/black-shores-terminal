'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catInput', {
  done:()=>ipcRenderer.send('paper:done'),
  contact:()=>ipcRenderer.send('paper:contact'),
  onSuspend: cb => ipcRenderer.on('cat:suspended', (_e, value) => cb(value)),
  listen(settings, input) {
    ipcRenderer.on('cat:config', (_e, data) => settings(data));
    ipcRenderer.on('cat:pointer', (_e, data) => input(data));
  },
});
