'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catInput', {
  done:()=>ipcRenderer.send('paper:done'),
  contact:()=>ipcRenderer.send('paper:contact'),
  onPractice:cb=>ipcRenderer.on('cat:practice',(_e,coat)=>cb(coat)),
  practiced:coat=>ipcRenderer.send('cat:practiced',coat),
  onSuspend: cb => ipcRenderer.on('cat:suspended', (_e, value) => cb(value)),
  listen(settings, input) {
    ipcRenderer.on('cat:config', (_e, data) => settings(data));
    ipcRenderer.on('cat:pointer', (_e, data) => input(data));
  },
});
