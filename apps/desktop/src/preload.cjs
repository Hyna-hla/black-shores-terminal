'use strict';

const { contextBridge, ipcRenderer, webFrame } = require('electron');

// Pack switching can leave hundreds of MiB of disposable decoded images in Blink.
// Coalesce a burst of switches and trim only this pet's renderer once it settles.
let lastRevision = null;
let switched = 0;
let trimTimer;
function publishMask(data) {
  if (data?.mask && data.revision !== lastRevision) {
    if (lastRevision !== null) switched++;
    lastRevision = data.revision;
    if (switched >= 3) {
      clearTimeout(trimTimer);
      // Bound cache growth even if the user keeps cycling without pausing.
      trimTimer = setTimeout(() => {
        switched = 0;
        webFrame.clearCache();
      }, switched >= 12 ? 0 : 1200);
    }
  }
  ipcRenderer.send('pet:alpha-mask', data);
}

contextBridge.exposeInMainWorld('petAPI', {
  journal: (op, data, id) => ipcRenderer.invoke('pet:journal', op, data, id),
  onJournal: cb => ipcRenderer.on('pet:journal-change', (_ev, action) => cb(action)),
  onMusic: cb => ipcRenderer.on('music:command', (_ev, op, value) => cb(op, value)),
  reportMusic: state => ipcRenderer.send('music:state', state),
  onAmbient: cb => ipcRenderer.on('ambient:command', (_ev, op, value) => cb(op, value)),
  reportAmbient: state => ipcRenderer.send('ambient:state', state),
  onState: (cb) => ipcRenderer.on('pet:state', (_e, state) => cb(state)),
  onInputCounts: cb => ipcRenderer.on('pet:input-counts', (_e, data) => cb(data)),
  onCursor: (cb) => ipcRenderer.on('pet:cursor', (_e, pt) => cb(pt)),
  paperReady: (ticket,width) => ipcRenderer.send('paper:ready',ticket,width),
  onPlayAction: (cb) => ipcRenderer.on('pet:play', (_e, action, crop) => cb(action, crop)),
  onToast: (cb) => ipcRenderer.on('pet:toast', (_e, text) => cb(text)),
  onSay: (cb) => ipcRenderer.on('pet:say', (_e, text) => cb(text)),
  onActionToast: (cb) => ipcRenderer.on('pet:action-toast', (_e, data) => cb(data)),
  onHavenPrompt: cb => ipcRenderer.on('pet:haven-prompt',(_ev,notice)=>cb(notice)),
  answerHaven: (id,op) => ipcRenderer.invoke('pet:haven-answer',id,op),
  onHud: (cb) => ipcRenderer.on('pet:hud', (_e, hud) => cb(hud)),
  onBridgeCmd: (cb) => ipcRenderer.on('pet:bridge-cmd', (_e, cmd) => cb(cmd)),
  setHitZones: (zones) => ipcRenderer.send('pet:hit', zones),
  graphicsLost: () => ipcRenderer.send('pet:graphics-lost'),
  sendAlphaMask: publishMask,
  startDrag: (x, y) => ipcRenderer.send('pet:drag-start', { x, y }),
  stopDrag: action => ipcRenderer.send('pet:drag-stop', action),
  moveMask: rect => ipcRenderer.send('pet:mask-rect', rect),
  resizeStep: (delta) => ipcRenderer.send('pet:resize-step', delta),
  showContextMenu: native => ipcRenderer.send('pet:context-menu', native),
  onDial: cb => ipcRenderer.on('pet:show-dial', (_ev, edgeSnap, basket, offset) => cb(edgeSnap, basket, offset)),
  feedCrop: crop => ipcRenderer.send('pet:feed-crop', crop),
  dialAction: action => ipcRenderer.send('pet:dial-action', action),
  requestState: () => ipcRenderer.invoke('pet:get-state'),
  loadPack: async (id) => JSON.parse(await ipcRenderer.invoke('pet:load-pack', id)),
  loadSfx: (cue) => ipcRenderer.invoke('pet:load-sfx', cue),
  onTouchSound: cb => ipcRenderer.on('pet:touch-audio-changed', () => cb()),
  importPackJson: (fileName, rawJson) => ipcRenderer.invoke('pet:import-pack-json', { fileName, rawJson }),
  cycleCharacter: (delta) => ipcRenderer.send('pet:cycle-char', delta),
  // Phase 7: AI 共鸣对话胶囊 + SillyTavern 角色卡
  askChat: (msg) => ipcRenderer.invoke('pet:chat-ask', msg),
  importCharaCard: (fileName, base64Bytes) => ipcRenderer.invoke('pet:import-chara-card', fileName, base64Bytes),
  onToggleChat: (callback) => ipcRenderer.on('pet:toggle-chat', () => callback()),
  onChatReset: cb => ipcRenderer.on('pet:chat-reset', () => cb()),
  chatClosed: () => ipcRenderer.send('pet:chat-closed'),
  clearChat: () => ipcRenderer.send('pet:chat-clear'),
  openSettings: tab => ipcRenderer.send('pet:open-settings', tab),
  // Phase 15: 双共鸣者贴贴对视
  onBuddyResonance: (cb) => ipcRenderer.on('pet:buddy-resonance', (_e, data) => cb(data)),
});
