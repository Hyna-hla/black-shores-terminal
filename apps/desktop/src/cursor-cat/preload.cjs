'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catInput', {
  listen(settings, input) {
    ipcRenderer.on('cat:config', (_e, data) => settings(data));
    ipcRenderer.on('cat:pointer', (_e, data) => input(data));
  },
});
