'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsAPI', {
  accounts: (op,payload) => ipcRenderer.invoke('accounts:invoke',op,payload),
  onAccountChange: cb => ipcRenderer.on('accounts:change',()=>cb()),
  journal: (op, data, id) => ipcRenderer.invoke('pet:journal', op, data, id),
  onJournal: cb => ipcRenderer.on('pet:journal-change', (_ev, action) => cb(action)),
  getSnapshot: () => ipcRenderer.invoke('settings:get'),
  music: (op, value) => ipcRenderer.send('music:command', op, value),
  onMusic: cb => ipcRenderer.on('music:state', (_ev, info) => cb(info)),
  ambient: (op, value) => ipcRenderer.send('ambient:command', op, value),
  onAmbient: cb => ipcRenderer.on('ambient:state', (_ev, info) => cb(info)),
  getRetention: () => ipcRenderer.invoke('retention:get'),
  saveRetention: (data) => ipcRenderer.invoke('retention:save', data),
  onRetentionChanged: cb => ipcRenderer.on('retention:changed', (_ev, data) => cb(data)),
  getPortrait: id => ipcRenderer.invoke('settings:portrait', id),
  getHomeMesh: id => ipcRenderer.invoke('settings:home-mesh', id),
  getModel: id => ipcRenderer.invoke('settings:model', id),
  garden: (op, slot, crop) => ipcRenderer.invoke('settings:garden', op, slot, crop),
  onGardenChange: cb => ipcRenderer.on('settings:garden-changed', () => cb()),
  setTouchSound: bytes => ipcRenderer.invoke('settings:touch-audio', bytes),
  previewSound: (custom, cue = 'cuddle') => ipcRenderer.invoke('pet:load-sfx', custom ? 'custom' : cue),
  saveSection: () => ipcRenderer.invoke('settings:save-section'),
  onVisibility: cb => ipcRenderer.on('settings:visibility', (_ev, visible) => cb(visible)),
  onPage: cb => ipcRenderer.on('settings:page', (_ev, tab) => cb(tab)),
  update: (patch) => ipcRenderer.invoke('settings:update', patch),
  action: (name, payload) => ipcRenderer.invoke('settings:action', name, payload),
  communityAction: (name, payload) => ipcRenderer.invoke('settings:community-action', name, payload),
  testLlm: (config) => ipcRenderer.invoke('settings:test-llm', config),
  onChanged: (cb) => ipcRenderer.on('settings:changed', (_e, snapshot) => cb(snapshot)),
  onInputCounts: cb => ipcRenderer.on('pet:input-counts', (_e, data) => cb(data)),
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
  removeDailyNote: (payload) => ipcRenderer.invoke('community:remove-daily-note', payload),
  getPetNotificationState: () => ipcRenderer.invoke('community:get-pet-notification-state'),
  action: (name, payload) => ipcRenderer.invoke('settings:community-action', name, payload),
});
