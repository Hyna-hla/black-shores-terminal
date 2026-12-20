'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsAPI', {
  getSnapshot: () => ipcRenderer.invoke('settings:get'),
  update: (patch) => ipcRenderer.invoke('settings:update', patch),
  action: (name, payload) => ipcRenderer.invoke('settings:action', name, payload),
  communityAction: (name, payload) => ipcRenderer.invoke('settings:community-action', name, payload),
  testLlm: (config) => ipcRenderer.invoke('settings:test-llm', config),
  onChanged: (cb) => ipcRenderer.on('settings:changed', (_e, snapshot) => cb(snapshot)),
  close: () => ipcRenderer.send('settings:close'),
});

contextBridge.exposeInMainWorld('communityAPI', {
  getSnapshot: () => ipcRenderer.invoke('community:get-snapshot'),
  listAccounts: (adapterId) => ipcRenderer.invoke('community:list-accounts', adapterId),
  addAccount: (payload) => ipcRenderer.invoke('community:add-account', payload),
  removeAccount: (accountId) => ipcRenderer.invoke('community:remove-account', accountId),
  openAuth: (payload) => ipcRenderer.invoke('community:open-auth', payload),
  openHumanVerify: (payload) => ipcRenderer.invoke('community:open-human-verify', payload),
  runAccount: (accountId, options) => ipcRenderer.invoke('community:run-account', { accountId, options }),
  runAll: (options) => ipcRenderer.invoke('community:run-all', options),
  resumeAfterHumanVerify: (accountId, options) =>
    ipcRenderer.invoke('community:resume-after-human-verify', { accountId, options }),
  refreshDailyNotes: (accountId) => ipcRenderer.invoke('community:refresh-daily-notes', accountId),
  saveManualNote: (payload) => ipcRenderer.invoke('community:save-manual-note', payload),
  getPetNotificationState: () => ipcRenderer.invoke('community:get-pet-notification-state'),
  action: (name, payload) => ipcRenderer.invoke('settings:community-action', name, payload),
});
