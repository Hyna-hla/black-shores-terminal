'use strict';

const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  screen,
  globalShortcut,
  powerMonitor,
  nativeImage,
  dialog,
  shell,
  session,
  safeStorage,
} = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
// Separate desktop preferences, login partitions, cache and instance lock for this build.
if (process.platform === 'win32') {
  app.setAppUserModelId('Hyna.BlackShoresTerminal');
  const localProfile = path.join(process.env.LOCALAPPDATA, 'BlackShoresTerminal', 'Desktop-Accounts-v1');
  fs.mkdirSync(localProfile, {recursive:true});
  app.setPath('userData',localProfile);
  app.setPath('sessionData',localProfile);
}

const { isStrictlyLocalPetUrl, isAllowedBridgeOrigin } = require('./network-guard.cjs');
const { startWorkshopServer } = require('./workshop-server.cjs');
const { loadUnifiedRoster, createBuiltinPacks } = require('./roster.cjs');
const { exportSanitizedBackup } = require('./backup.cjs');
const { createCommunityIpcController } = require('./community-ipc.cjs');
const { createCalendar, FILE: CALENDAR_FILE } = require('./community-calendar.cjs');
const {
  sanitizeSettingsPatch,
  validateLlmConfig,
  describePomodoro,
} = require('./control.cjs');
const { dockAt, dockLayout, slideDock } = require('./edge.cjs');
const { presets, sameEndpoint } = require('./providers.cjs');
const { createSettingsStore, normalizeSettings } = require('./settings.cjs');
const { createGameWatch } = require('./game-watch.cjs');
const { createChat } = require('./chat.cjs');
const { createCursorRouter } = require('./cursor.cjs');
const { createInputCounts } = require('./input-counts.cjs');
const digitalReport = require('./digital-report.cjs');
const usage = require('./app-usage.cjs');
const { keyDay:localDateKey } = require('./local-day.js');
const { createCursorCat } = require('./cursor-cat/host.cjs');
const { quietFor } = require('./cursor-cat/modes.cjs');
const { createRecovery } = require('./recovery.cjs');
const { ALLOWED_SFX_CUES, resolveAllowedSfxPath, customSoundPath, readTouchSound, saveTouchSound } = require('./sfx.cjs');
const { createRetentionCore } = require('./retention.js');
const { createHaven, filename: havenFile } = require('./haven.cjs');

let sessionKey = '';
let chatRevision = 0;
let connectionTest;

// Load games & unified characters dynamically from staged vendor/roster.json (zero hardcoded roster).
const vendorDir = path.join(__dirname, '../vendor');
const ROSTER = loadUnifiedRoster(vendorDir);
const BUILTIN_GAMES = ROSTER.games;
const BUILTIN_CHARACTERS = ROSTER.characters;
const relativeExe = path.relative(require('node:os').tmpdir(), process.execPath);
const temporaryLaunch = app.isPackaged && !path.isAbsolute(relativeExe) && !relativeExe.startsWith('..');
const builtinPacks = createBuiltinPacks(vendorDir, BUILTIN_CHARACTERS, temporaryLaunch);
const DEFAULT_MAIN_ID = BUILTIN_CHARACTERS[0]?.id || 'default';
const DEFAULT_BUDDY_ID = BUILTIN_CHARACTERS[1]?.id || DEFAULT_MAIN_ID;

const SIZE_PRESETS = [
  { label: '小巧 (160px)', size: 160 },
  { label: '标准 (220px)', size: 220 },
  { label: '大号 (290px)', size: 290 },
  { label: '特大 (360px)', size: 360 },
];

const SETTINGS_FILENAME = 'omni-pet-settings.json';

let cachedAppVersion;
function appVersion() {
  if (cachedAppVersion) return cachedAppVersion;
  try {
    cachedAppVersion = String(require('../package.json').version || '');
  } catch {}
  if (!cachedAppVersion) cachedAppVersion = app.getVersion();
  return cachedAppVersion;
}

const winSpanFor = (petSize) => Math.round(petSize * 1.92);

function installPureLocalNetworkGuard() {
  if (!session || !session.defaultSession) return;
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isStrictlyLocalPetUrl(details.url) });
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let win = null;
let tray = null, trayPanel = null, trayMusicOn = false, traySong = '';
let dragTimer = null;
let companionTimer = null;
let pomodoroTickTimer = null;
let dragOffset = null;
let dragTarget = null;
let lastActivityAt = Date.now();
let pomodoroEndsAt = 0;
let pomodoroRestored = false;
let customCharacters = [];
let petHidden = false;
const activeShortcuts = { chat: null, cycle: 'Ctrl+Shift+K', ghost: 'Ctrl+Shift+M', hide: 'Ctrl+Shift+H' };

// Strip Windows 11 DWM border/corner frame (koffi fast path + PowerShell fallback).
let cachedDwmSetAttr = undefined;
function getKoffiDwmSetter() {
  if (cachedDwmSetAttr !== undefined) return cachedDwmSetAttr;
  try {
    const koffi = require('koffi');
    const dwmapi = koffi.load('dwmapi.dll');
    cachedDwmSetAttr = dwmapi.func('int __stdcall DwmSetWindowAttribute(void *hwnd, uint32_t dwAttribute, const void *pvAttribute, uint32_t cbAttribute)');
  } catch {
    cachedDwmSetAttr = null;
  }
  return cachedDwmSetAttr;
}

function stripWin11DwmBorder(browserWin) {
  if (process.platform !== 'win32' || !browserWin || browserWin.isDestroyed()) return;
  const dwmSet = getKoffiDwmSetter();
  if (dwmSet) {
    try {
      const hwndBuf = browserWin.getNativeWindowHandle();
      const hwndAddr = hwndBuf.length >= 8 ? Number(hwndBuf.readBigUInt64LE(0)) : hwndBuf.readUInt32LE(0);
      const borderNone = Buffer.alloc(4);
      borderNone.writeUInt32LE(0xFFFFFFFE, 0);
      const cornerDoNotRound = Buffer.alloc(4);
      cornerDoNotRound.writeInt32LE(1, 0);
      const ncDisabled = Buffer.alloc(4);
      ncDisabled.writeInt32LE(1, 0);
      dwmSet(hwndAddr, 34, borderNone, 4);
      dwmSet(hwndAddr, 33, cornerDoNotRound, 4);
      dwmSet(hwndAddr, 2, ncDisabled, 4);
      return;
    } catch {}
  }
  try {
    const buf = browserWin.getNativeWindowHandle();
    const hwnd = buf.length >= 8 ? buf.readBigUInt64LE(0).toString() : buf.readUInt32LE(0).toString();
    const ps = [
      'Add-Type -TypeDefinition @"',
      'using System;',
      'using System.Runtime.InteropServices;',
      'public static class Win11Dwm {',
      '  [DllImport("dwmapi.dll")]',
      '  public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref uint val, int size);',
      '}',
      '"@;',
      `$h = [IntPtr]::new([Int64]::Parse('${hwnd}'));`,
      '$noBorder = [uint32]4294967294; [Win11Dwm]::DwmSetWindowAttribute($h, 34, [ref]$noBorder, 4) | Out-Null;',
      '$noRound  = [uint32]1;          [Win11Dwm]::DwmSetWindowAttribute($h, 33, [ref]$noRound,  4) | Out-Null;',
      '$ncOff    = [uint32]1;          [Win11Dwm]::DwmSetWindowAttribute($h, 2,  [ref]$ncOff,    4) | Out-Null;',
    ].join('\n');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps],
      { windowsHide: true, timeout: 5000 },
      () => {},
    );
  } catch {}
}

const installedBuild = process.platform === 'win32' && app.isPackaged &&
  fs.existsSync(path.join(path.dirname(process.execPath), 'black-shores.install'));

function getExeSiblingDataDir() {
  // The installer atomically swaps the app subdirectory. Keep portable data outside it.
  if (installedBuild) return path.resolve(path.dirname(process.execPath), '../data');
  const baseDir = app.isPackaged ? path.dirname(process.execPath) : path.resolve(__dirname, '..');
  return path.join(baseDir, 'data');
}

function resolveStorageRoot() {
  const portableDir = getExeSiblingDataDir();
  const portableFlag = path.join(path.dirname(portableDir), 'portable.flag');
  if (process.argv.includes('--portable') || fs.existsSync(portableDir) || fs.existsSync(portableFlag)) {
    fs.mkdirSync(portableDir, { recursive: true });
    return portableDir;
  }
  return app.getPath('userData');
}

const { gardenPath, readBasket } = require('./garden.cjs');
const { journalHost, documentAction } = require('./journal.cjs');
const book = (...args) => journalHost(resolveStorageRoot())(...args);
function notifyBook(op) {
  for(const target of [win,buddyWin,settingsWin]){
    if(target && !target.isDestroyed()) target.webContents.send('pet:journal-change',op);
  }
}

function settingsPath() {
  return path.join(resolveStorageRoot(), SETTINGS_FILENAME);
}

function customPacksDir() {
  const d = path.join(resolveStorageRoot(), 'custom-packs');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function isPortableModeActive() {
  return resolveStorageRoot() === getExeSiblingDataDir();
}

const RETENTION_FILENAME = 'omni-retention.json';
const CHAT_HISTORY_FILENAME = 'omni-chat-history.json';

function retentionFilePath(root = resolveStorageRoot()) {
  return path.join(root, RETENTION_FILENAME);
}

function readRetentionDisk(root = resolveStorageRoot()) {
  const fp = retentionFilePath(root);
  if (!fs.existsSync(fp)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeRetentionDisk(payload, root = resolveStorageRoot()) {
  if (!payload || typeof payload !== 'object') return false;
  try {
    fs.mkdirSync(root, { recursive: true });
    const fp = retentionFilePath(root);
    const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, fp);
    return true;
  } catch {
    return false;
  }
}

function creditDesktopRetentionEvent(kind, extra = {}) {
  try {
    let latestState = null;
    const core = createRetentionCore({
      storage: {
        getItem() {
          const d = readRetentionDisk();
          return d ? JSON.stringify(d) : null;
        },
        setItem(_k, raw) {
          latestState = JSON.parse(raw);
          writeRetentionDisk(latestState);
        },
      },
    });
    if (kind === 'interact') {
      core.recordInteraction(extra.charId || state?.character || '');
    } else if (kind === 'checkin') {
      core.recordCheckinRun(extra.accounts);
    } else if (kind === 'focus' && Number(extra.minutes) > 0) {
      core.recordFocusComplete(Math.round(Number(extra.minutes)), state?.character || '');
    }
    const synced = latestState || core.getState();
    writeRetentionDisk(synced);
    if (settingsWin && !settingsWin.isDestroyed()) {
      settingsWin.webContents.send('retention:changed', synced);
    }
    pushStateToRenderer();
    pushBuddyState();
  } catch {}
}

let cachedChatHistories = null;
function loadCharChatHistory(charId) {
  if (!charId) return [];
  if (!cachedChatHistories) {
    const fp = path.join(resolveStorageRoot(), CHAT_HISTORY_FILENAME);
    try {
      cachedChatHistories = fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : {};
    } catch {
      cachedChatHistories = {};
    }
  }
  return Array.isArray(cachedChatHistories?.[charId]) ? cachedChatHistories[charId] : [];
}

function saveCharChatHistory(charId, hist) {
  if (!charId) return;
  loadCharChatHistory(charId);
  cachedChatHistories[charId] = Array.isArray(hist) ? hist.slice(-20) : [];
  try {
    const root = resolveStorageRoot();
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, CHAT_HISTORY_FILENAME), JSON.stringify(cachedChatHistories, null, 2), 'utf8');
  } catch {}
}

function enablePortableModeAndMigrate() {
  if (isPortableModeActive()) return;
  settings.flush();
  const oldRoot = resolveStorageRoot();
  const oldSettings = settingsPath();
  const oldGarden = gardenPath(oldRoot);
  const oldSound = customSoundPath(oldRoot);
  const oldPacks = customPacksDir();
  const oldCommState = path.join(oldRoot, 'community-state.json');
  const oldCalendar = path.join(oldRoot, CALENDAR_FILE);
  const oldCommVault = path.join(oldRoot, 'community-vault');
  const oldRetention = retentionFilePath(oldRoot);
  inputCounts.flush();
  reportGames.flush();
  appUsage.flush();
  const oldChatHist = path.join(oldRoot, CHAT_HISTORY_FILENAME);
  const targetRoot = getExeSiblingDataDir();
  const targetPacks = path.join(targetRoot, 'custom-packs');
  fs.mkdirSync(targetPacks, { recursive: true });
  const previousTools = path.join(oldRoot, 'efficiency');
  if (fs.existsSync(previousTools)) fs.cpSync(previousTools, path.join(targetRoot, 'efficiency'), { recursive:true, force:false });
  if (desktopTools) { closeDesktopTools(); startDesktopTools(); }
  for (const entry of [havenFile,havenFile+'.bak','pet-input-counts.json',digitalReport.filename,usage.filename,'arcade-sync.json','arcade-before-restore.json']) {
    if (fs.existsSync(path.join(oldRoot,entry))) fs.copyFileSync(path.join(oldRoot,entry),path.join(targetRoot,entry));
  }
  if (fs.existsSync(oldGarden + '.before')) fs.copyFileSync(oldGarden + '.before', gardenPath(targetRoot) + '.before');
  if (fs.existsSync(oldGarden)) fs.copyFileSync(oldGarden, gardenPath(targetRoot));
  if (fs.existsSync(oldSound)) fs.copyFileSync(oldSound, customSoundPath(targetRoot));
  if (fs.existsSync(oldSettings)) {
    fs.copyFileSync(oldSettings, path.join(targetRoot, SETTINGS_FILENAME));
  }
  if (fs.existsSync(oldCommState)) {
    fs.copyFileSync(oldCommState, path.join(targetRoot, 'community-state.json'));
  }
  if (fs.existsSync(oldCalendar)) fs.copyFileSync(oldCalendar, path.join(targetRoot, CALENDAR_FILE));
  if (fs.existsSync(oldRetention)) {
    fs.copyFileSync(oldRetention, retentionFilePath(targetRoot));
  }
  if (fs.existsSync(oldChatHist)) {
    fs.copyFileSync(oldChatHist, path.join(targetRoot, CHAT_HISTORY_FILENAME));
  }
  if (fs.existsSync(oldCommVault)) {
    const targetVault = path.join(targetRoot, 'community-vault');
    fs.mkdirSync(targetVault, { recursive: true });
    for (const f of fs.readdirSync(oldCommVault)) {
      if (f.endsWith('.enc') || f.endsWith('.json')) {
        fs.copyFileSync(path.join(oldCommVault, f), path.join(targetVault, f));
      }
    }
  }
  if (fs.existsSync(oldPacks)) {
    for (const f of fs.readdirSync(oldPacks)) {
      if (f.endsWith('.json')) fs.copyFileSync(path.join(oldPacks, f), path.join(targetPacks, f));
    }
  }
  // Re-bind community singleton to the migrated portable directory immediately
  community = null;
  initCommunity();
  scanCustomCharacters();
  sendSettingsSnapshot();
  win?.webContents.send('pet:toast', '已切换为绿色便携模式，账号凭证与陪伴存档均已迁移至 ./data 目录！');
}

function customMetadata(file, raw) {
  if (!raw?.rig || !raw.layers?.face) throw new Error('不是有效的 BotAvatar 角色包 (.json)');
  const slug = file.replace(/\.json$/i, '');
  const id = slug.startsWith('custom-') ? slug : 'custom-' + slug;
  const displayName = raw.name || slug.replace(/^custom-/, '');
  return {
    id,
    file,
    gameId: 'custom',
    gameName: '自定义角色包',
    accentColor: '#f5b041',
    name: displayName,
    nameEn: displayName,
    greet: displayName + ' 就位，随时待命！',
    builtin: false,
  };
}

function scanCustomCharacters() {
  const dir = customPacksDir();
  const list = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    try {
      list.push(customMetadata(file, JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))));
    } catch (error) {
      console.warn('Skipping invalid character', file, error.message);
    }
  }
  customCharacters = list;
}

function allCharacters() {
  return [...BUILTIN_CHARACTERS, ...customCharacters];
}

function defaultPersonaFor(meta) {
  if (!meta) return '你是悬浮在桌面上的 Q 版灵动桌宠，性格温柔俏皮，简短自然地陪伴用户。';
  return `你是来自《${meta.gameName}》的角色「${meta.name}」，现在是一只悬浮在用户桌面上的灵动 Q 版桌宠，保持原角色口吻简短自然地陪伴用户。`;
}

let state = null;
const settings = createSettingsStore(settingsPath, () => state);
const saveSettings = settings.schedule;
let community = null;

const GAME_LABELS_ZH = {
  wuwa: '鸣潮',
  genshin: '原神',
  hsr: '星穹铁道',
  zzz: '绝区零',
  arknights: '明日方舟',
  endfield: '终末地',
  nte: '异环',
};
const ALERT_COOLDOWN_MS = 30 * 60 * 1000;
const BG_NOTES_REFRESH_MS = 30 * 60 * 1000;
let lastCelebratedLocalDate = '';
let lastVerifyAlertAt = 0;
let checkinCalendar = null;
let lastBgNoteRefreshAt = 0;
let startupCommunityNoticeShown = false;
const staminaAlertAt = new Map();


function notifyDesktopOrTray(title, text, actionMeta = null) {
  const isSuppressedOnDesktop = !win || win.isDestroyed() || petHidden || Boolean(state?.dock);
  if (isSuppressedOnDesktop) {
    try {
      tray?.displayBalloon({ title, content: text });
    } catch {}
    return;
  }
  if (actionMeta) {
    win.webContents.send('pet:action-toast', { text, ...actionMeta });
  } else {
    win.webContents.send('pet:toast', text);
  }
}

function handleCommunityNotification(notification) {
  if (!notification) return;
  const now = Date.now();
  const today = localDateKey(now);

  if (notification.shouldCelebrate === true && lastCelebratedLocalDate !== today) {
    lastCelebratedLocalDate = today;
    if (win && !win.isDestroyed() && !petHidden) {
      win.webContents.send('pet:play', 'cheer');
      if (buddyWin && !buddyWin.isDestroyed()) {
        buddyWin.webContents.send('pet:play', 'starry');
      }
      win.webContents.send('pet:toast', '全部社区签到和日常任务都完成啦~ ♪');
    }
  }

  for (const note of Array.isArray(notification.nearCapGames) ? notification.nearCapGames : []) {
    const key = `${note.accountId}:${note.gameId}`;
    if (now - (staminaAlertAt.get(key) || 0) >= ALERT_COOLDOWN_MS) {
      staminaAlertAt.set(key, now);
      const gameName = GAME_LABELS_ZH[note.gameId] || note.gameId;
      const staminaLabel = note.stamina?.label || '体力';
      const msg = `体力提醒：${gameName} ${staminaLabel} 已达 ${note.projectedCurrent}/${note.stamina.max}，记得及时清理哦~`;
      if (win && !win.isDestroyed() && !petHidden && !state?.dock) {
        win.webContents.send('pet:play', 'curious');
      }
      notifyDesktopOrTray('黑海岸终端 · 体力满溢提醒', msg, {
        actionLabel: '查看便笺 ↗',
        tab: 'community',
      });
    }
  }

  if (notification.needsHumanVerifyCount > 0 && now - lastVerifyAlertAt >= ALERT_COOLDOWN_MS) {
    lastVerifyAlertAt = now;
    const msg = `有 ${notification.needsHumanVerifyCount} 个社区账号需要人工安全验证，请打开控制中心完成验证哦~`;
    notifyDesktopOrTray('黑海岸终端 · 需人工验证', msg, {
      actionLabel: '去完成验证 ↗',
      tab: 'community',
    });
  }
}

function notifyCheckin(body) {
  const title = '黑海岸终端 · 自动签到';
  const fallback = () => notifyDesktopOrTray(title, body, { actionLabel: '查看签到 ↗', tab: 'community' });
  try {
    const { Notification } = require('electron');
    if (!Notification.isSupported()) return fallback();
    const notice = new Notification({ title, body, icon: path.join(__dirname, '../vendor/app-icon.png') });
    notice.once('click', () => openSettingsWindow('community'));
    notice.once('failed', fallback);
    notice.show();
  } catch { fallback(); }
}

function maybeRunScheduledCommunity({ isStartup = false } = {}) {
  if (!community || !state || pauses.size) return;
  const now = Date.now();
  const snap = community.snapshot();
  if (snap.accounts.length > 0 && checkinCalendar.due(now)) {
    lastBgNoteRefreshAt = now;
    checkinCalendar.tick().catch(() => console.warn('[community] 无法保存自动签到结果'));
    return;
  }
  if (
    !isStartup &&
    now - lastBgNoteRefreshAt >= BG_NOTES_REFRESH_MS &&
    snap.accounts.some((a) => a.hasCredential && a.enableDailyNote !== false)
  ) {
    lastBgNoteRefreshAt = now;
    community.handle('refreshDailyNotes').catch(() => {});
    return;
  }
  if (isStartup && !startupCommunityNoticeShown) {
    startupCommunityNoticeShown = true;
    const notify = snap.notification;
    if (notify?.nearCapGames?.length > 0 || notify?.needsHumanVerifyCount > 0) {
      handleCommunityNotification(notify);
    } else if (notify?.uncheckedCount > 0 && checkinCalendar.summary().config.mode === 'manual') {
      notifyDesktopOrTray(
        '黑海岸终端 · 待签到提醒',
        `今日还有 ${notify.uncheckedCount} 个社区账号待签到，点击即可前往一键完成~`,
        { actionLabel: '一键签到 ↗', tab: 'community' },
      );
    }
  }
}

function initCommunity() {
  if (community) return community;
  community = createCommunityIpcController({
    userDataDir: resolveStorageRoot(),
    safeStorage,
    initialState: state?.communityState || null,
    onPetStateChange: (notification) => {
      pushHudToRenderer();
      sendSettingsSnapshot();
      handleCommunityNotification(notification);
    },
  });
  checkinCalendar = createCalendar({
    root: resolveStorageRoot(), community, startup: state?.autoRunCommunityOnStart === true,
    getRetention: () => readRetentionDisk(),
    reward: accounts => creditDesktopRetentionEvent('checkin', { accounts }),
    notify: notifyCheckin,
    changed: () => {
      if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('community:calendar-changed');
    },
  });
  return community;
}

let focusPaused = false, pauseLeft = 0;
let lastPomodoroTotalMinutes = 25;
function mirrorClock(view,force=false) {
  const end=view.timer?.end||0, paused=!!view.timer?.left;
  if (Number(view.timer?.minutes) > 0) lastPomodoroTotalMinutes = Math.round(Number(view.timer.minutes));
  if (!force && end===pomodoroEndsAt && paused===focusPaused && !view.completed) return;
  clearInterval(pomodoroTickTimer);
  pomodoroEndsAt=end;
  focusPaused=paused;
  if(end||paused)cursorCat.cancelShow();
  pauseLeft=paused?view.timer.left:0;
  state.pomodoroEndsAt=end;
  saveSettings();
  if(end&&!pauses.size) pomodoroTickTimer=setInterval(tickPomodoro,1000);
  rebuildTrayMenu();
  pushHudToRenderer();
  sendSettingsSnapshot();
  if(view.completed) {
    const doneMins = Math.max(1, Number(view.completedMinutes || view.minutes || lastPomodoroTotalMinutes || 25));
    creditDesktopRetentionEvent('focus', { minutes: doneMins });
    try { haven?.act('focus',{minutes:doneMins,at:view.completedAt}); } catch (err) { console.warn('Haven:',err.message); }
    win?.webContents.send('pet:play','cheer');
    win?.webContents.send('pet:toast','专注完成，伸个懒腰吧 ✦');
  }
}
function startPomodoro(minutes) {
  try{
    if (Number(minutes) > 0) lastPomodoroTotalMinutes = Math.round(Number(minutes));
    const result=book(state.character,minutes?'start':'stop',{minutes});
    mirrorClock(result);
    notifyBook('clock');
    win?.webContents.send('pet:toast',result.error||(minutes?'开始陪你专注 '+minutes+' 分钟。':'已结束专注计时'));
    return result;
  }catch{return {error:'无法写入专注记录'};}
}

function tickPomodoro() {
  if (pomodoroEndsAt && Date.now() >= pomodoroEndsAt) {
    try{mirrorClock(book(state.character));notifyBook('clock');}catch{}
  } else pushHudToRenderer();
}
function restorePomodoro() {
  if(!state || pomodoroRestored)return;
  pomodoroRestored=true;
  try{
    const v=book(state.character,'legacy',{end:Number(state.pomodoroEndsAt)});
    mirrorClock(v,true);
    if(v.timer)win?.webContents.send('pet:toast',v.timer.left?'已保留暂停的专注':'欢迎回来，继续专注吧。');
  } catch {win?.webContents.send('pet:toast','未能读取同行存档，原文件已保留');}
}

function pushHudToRenderer() {
  if (!win || win.isDestroyed() || !state) return;
  const pomo = describePomodoro(pomodoroEndsAt);
  const pomoText = !state.showHudPill ? '' : pomo.active ? '专注 ' + pomo.text : focusPaused ? '专注暂停' : '';
  let noteText = '';
  if (state.showHudPill && community) {
    const notes = [...(community.snapshot().notes || [])];
    if (notes.length > 0) {
      notes.sort((a, b) => {
        const ra = (Number(a.projectedCurrent) || 0) / Math.max(1, Number(a.stamina?.max) || 1);
        const rb = (Number(b.projectedCurrent) || 0) / Math.max(1, Number(b.stamina?.max) || 1);
        return rb - ra;
      });
      const top = notes[0];
      const gName = GAME_LABELS_ZH[top.gameId] || top.gameId;
      noteText = `⚡ ${gName} ${top.projectedCurrent}/${top.stamina.max}`;
    }
  }
  const clock=focusPaused?'paused':pomo.active?'running':'idle';
  win.webContents.send('pet:hud', { wpText: noteText, pomoText, clock });
  if(buddyWin&&!buddyWin.isDestroyed())buddyWin.webContents.send('pet:hud',{wpText:'',pomoText:'',clock});
}

// Loopback-only local bridge bus (127.0.0.1:18765) for external triggers and Workbench hot-push.
let bridgeServer = null;
let gameRunning = false, fullscreenGame = false;
const appUsage = usage.createAppUsage({directory:resolveStorageRoot});
const tokenUsage = require('./token-usage.cjs').createTokenUsage({ directory: resolveStorageRoot });
ipcMain.handle('settings:token-usage', async ev => {
  if (ev.sender !== settingsWin?.webContents || ev.senderFrame !== ev.sender.mainFrame) return { error: '请从控制中心打开统计' };
  try { return await tokenUsage.scan(); }
  catch { return { error: '暂时无法读取本机 Token 统计' }; }
});
const gameWatch = createGameWatch(setGameRunning, () => state?.autoGhostInGame, undefined, appUsage.sample);
function gamePaused() { return Boolean(fullscreenGame && state?.pauseFullscreen); }
const pauses = new Set();
const reportGames = digitalReport.createGameClock({ directory: resolveStorageRoot });
const inputCounts = createInputCounts({
  directory: resolveStorageRoot,
  today: localDateKey,
  publish(snapshot) {
    for (const target of [win, settingsWin]) {
      if (target && !target.isDestroyed()) target.webContents.send('pet:input-counts', snapshot);
    }
  },
});
let life,travel,haven;
function syncSettingsGameFocus() {
  const focused = Boolean(
    settingsWin && !settingsWin.isDestroyed() &&
    settingsWin.isVisible() && !settingsWin.isMinimized() &&
    (settingsWin.isFocused() || BrowserWindow.getFocusedWindow() === settingsWin)
  );
  reportGames.focus(focused);
}
ipcMain.on('settings:playing', (ev, source, active) => {
  if (ev.sender === settingsWin?.webContents && source === 'arcade' && typeof active === 'boolean') {
    if (active) syncSettingsGameFocus();
    reportGames.set(source, active);
    if (!active) {
      reportGames.flush();
      appUsage.flush();
    }
  }
});
ipcMain.handle('settings:report', async (ev, op, payload) => {
  if (ev.sender !== settingsWin?.webContents || ev.senderFrame !== ev.sender.mainFrame) return {error:'请从控制中心打开报告'};
  try {
    if (op === 'apps') return digitalReport.usageView(appUsage.snapshot(), payload);
    if (op === 'view') return digitalReport.reportView({
      root:resolveStorageRoot(), inputs:inputCounts.history(), games:reportGames.snapshot(),
      apps:appUsage.snapshot(), haven:haven?.report(), counter:state?.inputCounter,
    });
    if (op === 'export') return await digitalReport.exportImage(settingsWin, dialog, payload);
    return {error:'未知的报告操作'};
  } catch { return {error:op === 'export' ? '导出失败，请检查保存位置和可用空间' : '暂时无法读取生活记录'}; }
});
function startHaven(){
  reportGames.start();
  appUsage.enable(process.platform==='win32' && state.trackAppUsage);
  haven=createHaven({
    directory:resolveStorageRoot,
    canPrompt:(kind)=>win && !win.isDestroyed() && win.isVisible() && !win.webContents.isLoading() &&
      (kind!=='note'||(!fullscreenGame&&!reportGames.isPlaying())) &&
      !petHidden && !pauses.size && !gameGhostOverride && !isGhost() && !dragTarget &&
      !state.dock && !focusPaused && !pomodoroEndsAt && pomodoroRestored,
    prompt:notice=>win.webContents.send('pet:haven-prompt',notice),
    changed(view,op){
      trayPanel?.refresh();
      if(settingsWin && !settingsWin.isDestroyed())settingsWin.webContents.send('settings:haven-changed',view,op);
      if((op==='log'||op==='finish')&&win&&!win.isDestroyed()&&win.isVisible()&&
          !pauses.size&&!dragTarget&&!pomodoroEndsAt&&!focusPaused&&!state.dock&&!gameGhostOverride){
        win.webContents.send('pet:play','happy');
      }
    }
  });
  haven.start();
}
ipcMain.handle('settings:haven',(ev,op,payload)=>{
  if(!haven || ev.sender!==settingsWin?.webContents ||
    !['view','plan','log','add','edit','finish','remove','undo','later','snooze',
      'note-add','note-edit','note-remove','note-toggle','note-later'].includes(op))
    return {error:'请从潮间小站操作'};
  try{return haven.act(op,payload||{})}catch(err){return {error:err.message}}
});
ipcMain.handle('pet:haven-answer',(ev,id,op)=>{
  if(ev.sender!==win?.webContents||!haven)return false;
  try {haven.respond(id,op);return true} catch{return false}
});
function startLife(){
  const {createLife}=require('./life.cjs');
  const {createScreen}=require('./life-screen.cjs');
  const available=()=>win&&!win.isDestroyed()&&!petHidden&&!pauses.size&&!gameGhostOverride;
  travel=createScreen({
    current:()=>available()&&BUILTIN_CHARACTERS.find(c=>c.id===state.character),
    pack:id=>builtinPacks.read(id),
    away(active){
      if(!win||win.isDestroyed())return;
      if(active){
        if(dragTarget===win)finishDrag();
        win.hide();
      }else if(!petHidden){
        win.showInactive();
        if(!pauses.size)win.webContents.send('pet:play','greet');
      }
    }
  });
  life=createLife({
    root:resolveStorageRoot(),safeStorage,power:powerMonitor,paused:()=>!!pauses.size,
    say({clip,text},automatic){
      if(!available()||(automatic&&(dragTarget||state.dock||pomodoroEndsAt>Date.now()||focusPaused)))return false;
      if(!travel.gesture(clip)){
        win.webContents.send('pet:play',clip);
        win.webContents.send('pet:say',text);
      }
      return true;
    }
  });
  life.start();
}
ipcMain.handle('settings:life',async(ev,op,data)=>{
  if(ev.sender!==settingsWin?.webContents||!life)return {error:'请从控制中心打开生活联动'};
  try{
    if(op==='screen')await travel.start(data);
    if(op==='recall')travel.stop();
    const view=await life.handle(op==='screen'||op==='recall'?'view':op,data);
    return {view,...travel.view()};
  }catch(e){return {error:e.message}}
});
let companionNear=false, lastCompanionHello=-Infinity;
const cursorCat = createCursorCat({
  onPracticed(coat){
    if(settingsWin&&!settingsWin.isDestroyed()&&settingsWin.isVisible())
      settingsWin.webContents.send('settings:cursor-practiced',coat);
  },
  onApproach(point,now){
    if(!win||win.isDestroyed()||!state.cursorCat||state.catPins?.[state.catCoat]||
       petHidden||pauses.size||isGhost()||dragTarget||focusPaused||pomodoroEndsAt>now||travel?.active||state.dock)return false;
    const b=win.getBounds(), x=point.x-b.x, y=point.y-b.y;
    const d=Math.hypot(x-b.width/2,y-b.height/2);
    if(d>state.size*1.1)companionNear=false;
    if(companionNear||d>=state.size*.95)return false;
    companionNear=true;
    if(now-lastCompanionHello<25000||!win.isVisible())return false;
    lastCompanionHello=now;
    win.webContents.send('pet:play','happy',{companion:true,x,y});
    return true;
  },
  BrowserWindow, screen, onCounts: inputCounts.add,
  allowed(pointer){
    return !!win&&!win.isDestroyed()&&!petHidden&&!gameGhostOverride&&!gamePaused()&&!pauses.size&&!travel?.active&&
      pomodoroEndsAt<=Date.now()&&!focusPaused&&!dragTarget&&(pointer||!state.dock);
  },
  onFailure(message) {
    state.cursorCat = false;
    saveSettings();
    pushStateToRenderer();
    sendSettingsSnapshot();
    rebuildTrayMenu();
    notifyDesktopOrTray('指针伙伴', message);
  },
});

ipcMain.on('settings:cursor-practice',(ev,coat)=>{
  if(ev.sender===settingsWin?.webContents&&ev.senderFrame===ev.sender.mainFrame)
    cursorCat.watchPractice(coat);
});

function syncInput() {
  if (process.platform !== 'win32' || !win || win.isDestroyed()) return;
  const active = !pauses.size && !petHidden && !gameGhostOverride;
  const count = active && state.inputCounter;
  try {
    cursorCat.configure(win, active && state.cursorCat, count,
      { suspended: gamePaused(), coat: state.catCoat, phoebeSit: state.phoebeSit, quiet: quietFor(state),
        rightPlay: state.catRightPlay?.[state.catCoat] === true,
        pin: state.catPins?.[state.catCoat] || '', corner:state.catCorner, typing:active && !gamePaused() && state.typingShow, style:state.typingStyle,
        rate:state.typingRate,place:state.typingPlace, size: state.catSize, fps: state.maxFps, loop: state.catCoat === 'lucille' ? state.lucilleLoop : state.yayaLoop, fish: state.catCoat === 'lucille' ? state.lucilleNap : state.yayaFish });
    inputCounts.enable(count);
  } catch (error) {
    cursorCat.close();
    inputCounts.enable(false);
    state.cursorCat = state.inputCounter = state.typingShow = false;
    saveSettings();
    notifyDesktopOrTray('桌面互动', '无法启用键鼠互动，请使用完整的 Windows 桌面包');
    console.warn('[desktop] Input unavailable:', error.message);
  }
}
let gameGhostOverride = null;
function isGhost() {
  return gameGhostOverride ?? state.lockedClickThrough;
}

const EMOTION_MAP = {
  happy: { clip: 'happy', agent: 'idle' },
  joy: { clip: 'happy', agent: 'idle' },
  love: { clip: 'shy', agent: 'idle' },
  shy: { clip: 'shy', agent: 'idle' },
  sad: { clip: 'doze', agent: 'idle' },
  sleepy: { clip: 'doze', agent: 'idle' },
  thinking: { clip: null, agent: 'thinking' },
  speaking: { clip: null, agent: 'speaking' },
  idle: { clip: null, agent: 'idle' },
  alert: { clip: 'surprised', agent: 'idle' },
  surprised: { clip: 'surprised', agent: 'idle' },
  angry: { clip: 'angry', agent: 'idle' },
  dizzy: { clip: 'dizzy', agent: 'idle' },
  cheer: { clip: 'cheer', agent: 'idle' },
  greet: { clip: 'greet', agent: 'idle' },
  wink: { clip: 'wink', agent: 'idle' },
  curious: { clip: 'curious', agent: 'idle' },
};

function dispatchBridgeCommand(cmd, target = win) {
  if (!target || target.isDestroyed() || !state || !cmd || typeof cmd !== 'object') return;
  const emotion = typeof cmd.emotion === 'string' ? cmd.emotion.toLowerCase().trim() : '';
  const mapped = EMOTION_MAP[emotion];
  const clip = typeof cmd.clip === 'string' && cmd.clip ? cmd.clip : mapped?.clip || null;
  const agent = mapped?.agent || (typeof cmd.agent === 'string' ? cmd.agent : null);
  if (agent === 'idle' || agent === 'thinking' || agent === 'speaking') {
    target.webContents.send('pet:bridge-cmd', { type: 'agent', state: agent });
  }
  if (clip) target.webContents.send('pet:play', clip);
  const sayText = typeof cmd.say === 'string' && cmd.say.trim() ? cmd.say : typeof cmd.text === 'string' ? cmd.text : '';
  if (sayText.trim()) target.webContents.send('pet:say', sayText.trim().slice(0, 120));
  if (typeof cmd.poke === 'number' && cmd.poke > 0) {
    target.webContents.send('pet:bridge-cmd', { type: 'poke', strength: Math.min(0.3, cmd.poke) });
  }
  if (typeof cmd.voice === 'number') {
    target.webContents.send('pet:bridge-cmd', { type: 'voice', amp: Math.max(0, Math.min(1, cmd.voice)) });
  }
  if (typeof cmd.groove === 'number') {
    target.webContents.send('pet:bridge-cmd', { type: 'groove', bpm: Math.max(0, Math.min(200, cmd.groove)) });
  }
  if (typeof cmd.sfxMute === 'boolean') {
    target.webContents.send('pet:bridge-cmd', { type: 'sfx-mute', mute: cmd.sfxMute });
  }
  if (typeof cmd.ttsMode === 'string') {
    const mode = ['off', 'system', 'sovits'].includes(cmd.ttsMode) ? cmd.ttsMode : 'off';
    target.webContents.send('pet:bridge-cmd', { type: 'tts-mode', mode });
  }
}

function syncAudio(target) {
  dispatchBridgeCommand({ sfxMute: state.sfxMute, ttsMode: state.ttsMode }, target);
}

function syncAudioSettings() {
  syncAudio(win);
  if (buddyWin) syncAudio(buddyWin);
}

function applyBridgeCors(req, res) {
  const rawOrigin = req.headers.origin;
  if (!isAllowedBridgeOrigin(rawOrigin)) {
    res.statusCode = 403;
    res.end(JSON.stringify({ error: 'Forbidden origin' }));
    return false;
  }
  const origin = typeof rawOrigin === 'string' ? rawOrigin.trim() : '';
  if (origin) {
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  return true;
}

function startBridgeServer() {
  stopBridgeServer();
  if (!state?.bridgeEnabled) return;
  const port = Number(state.bridgePort) || 18765;
  bridgeServer = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (req.method === 'GET' && (req.url === '/status' || req.url === '/api/status')) {
      res.end(
        JSON.stringify({
          ok: true,
          app: 'OmniBotPet',
          character: state.character,
          characterCount: allCharacters().length,
          size: state.size,
          ghost: isGhost(),
          gameRunning,
          pomodoroEndsAt,
        }),
      );
      return;
    }
    if (req.url === '/emit' || req.url === '/api/act' || req.url === '/api/import-pack') {
      if (!applyBridgeCors(req, res)) return;
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method !== 'POST') {
        res.statusCode = 405;
        res.end(JSON.stringify({ ok: false, error: 'method not allowed' }));
        return;
      }
    } else if (req.method === 'OPTIONS') {
      if (!applyBridgeCors(req, res)) return;
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === 'POST' && (req.url === '/emit' || req.url === '/api/act')) {
      req.setEncoding('utf8');
      let body = '';
      let aborted = false;
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 8192) {
          aborted = true;
          req.destroy();
        }
      });
      req.on('end', () => {
        if (aborted) return;
        try {
          dispatchBridgeCommand(JSON.parse(body || '{}'));
          res.end(JSON.stringify({ ok: true }));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'invalid JSON' }));
        }
      });
      return;
    }
    if (req.url === '/api/import-pack') {
      req.setEncoding('utf8');
      let body = '';
      let aborted = false;
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 16 * 1024 * 1024) {
          aborted = true;
          req.destroy();
        }
      });
      req.on('end', async () => {
        if (aborted) return;
        try {
          const { fileName, pack } = JSON.parse(body || '{}');
          if (!pack || !pack.rig || !pack.layers || !pack.layers.face) {
            throw new Error('invalid_avatar_pack');
          }
          const safeName = String(pack.name || fileName || '新角色').slice(0, 40);
          const choice = await dialog.showMessageBox(win, {
            type: 'question',
            buttons: ['立即载入桌宠', '取消'],
            defaultId: 0,
            cancelId: 1,
            title: '来自角色制作工坊的推送',
            message: `是否将角色包「${safeName}」热导入并切换为当前桌面宠物？`,
          });
          if (choice.response !== 0) {
            res.end(JSON.stringify({ ok: false, cancelled: true }));
            return;
          }
          await importCustomPackContent(fileName || `${safeName}.json`, pack);
          res.end(JSON.stringify({ ok: true, name: safeName }));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: String(err.message || err) }));
        }
      });
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false, error: 'not found' }));
  });
  bridgeServer.on('error', () => {
    bridgeServer = null;
  });
  bridgeServer.listen(port, '127.0.0.1');
}

function stopBridgeServer() {
  try {
    bridgeServer?.close();
  } catch {}
  bridgeServer = null;
}

function publishRenderPause() {
  if (settingsWin && !settingsWin.isDestroyed() && !settingsWin.webContents.isDestroyed())
    settingsWin.webContents.send('settings:render-pause', gamePaused() || pauses.size > 0);
}

function setGameRunning(running, fullscreen, foregroundGame) {
  reportGames.set('external', !!foregroundGame);
  const changed = gameRunning !== running;
  const wasPaused = gamePaused();
  gameRunning = running;
  fullscreenGame = fullscreen;
  if (!state || !win || win.isDestroyed()) return;
  if (changed && state.autoGhostInGame) {
    gameGhostOverride = running ? true : null;
    syncGhostMode();
    if (!running && !pauses.size) win.webContents.send('pet:toast', '全屏/游戏已退出，欢迎回来~');
    rebuildTrayMenu();
  }
  if (wasPaused !== gamePaused()) publishRenderPause();
  if (wasPaused !== gamePaused() || (changed && state.autoGhostInGame)) {
    pushStateToRenderer();
    sendSettingsSnapshot();
  }
}

function startGameWatch() {
  if (!pauses.size) gameWatch.start();
}

function startCompanionLoop() {
  clearInterval(companionTimer);
  companionTimer = setInterval(() => {
    if (!state || pauses.size) return;
    maybeRunScheduledCommunity({ isStartup: false });
    if (community) handleCommunityNotification(community.snapshot().notification);
    if (!win || win.isDestroyed() || petHidden) return;
    if (state.showHudPill) pushHudToRenderer();
    if (!pomodoroEndsAt && state.ambientIdle && Date.now() - lastActivityAt > 105000 && !dragOffset) {
      lastActivityAt = Date.now();
      const hr = new Date().getHours();
      const idleClips = hr >= 23 || hr < 6 ? ['doze', 'blink2'] : ['curious', 'blink2', 'happy'];
      win.webContents.send('pet:play', idleClips[Math.floor(Math.random() * idleClips.length)]);
    }
  }, 45000);
}

function defaultCornerPosition(span) {
  const wa = screen.getPrimaryDisplay().workArea;
  return {
    x: Math.round(wa.x + wa.width - span - 16),
    y: Math.round(wa.y + wa.height - span - 8),
  };
}

let buddyWin = null;
let lastResonanceAt = 0;

function computeDualPetResonance(rectA, rectB) {
  if (!rectA || !rectB) return { close: false, dist: Infinity, gazeAYaw: 0, gazeBYaw: 0 };
  const ax = rectA.x + rectA.width * 0.5;
  const ay = rectA.y + rectA.height * 0.5;
  const bx = rectB.x + rectB.width * 0.5;
  const by = rectB.y + rectB.height * 0.5;
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  const threshold = (rectA.width + rectB.width) * 0.68;
  if (dist > threshold) return { close: false, dist, gazeAYaw: 0, gazeBYaw: 0 };
  const sign = dx >= 0 ? 1 : -1;
  const pitchOffset = Math.max(-8, Math.min(8, (dy / Math.max(1, threshold)) * 10));
  return { close: true, dist, gazeAYaw: sign * 14, gazeBYaw: -sign * 14, gazeAPitch: pitchOffset, gazeBPitch: -pitchOffset };
}

function checkBuddyProximity(force = false) {
  if (state.dock || state.buddy.dock) return;
  if (!win || win.isDestroyed() || !buddyWin || buddyWin.isDestroyed()) return;
  const now = Date.now();
  if (!force && now - lastResonanceAt < 18000) return;
  const res = computeDualPetResonance(win.getBounds(), buddyWin.getBounds());
  if (!res.close) return;
  lastResonanceAt = now;
  win.webContents.send('pet:buddy-resonance', { yaw: res.gazeAYaw, pitch: res.gazeAPitch, clip: 'shy', emote: 'butterfly' });
  buddyWin.webContents.send('pet:buddy-resonance', { yaw: res.gazeBYaw, pitch: res.gazeBPitch, clip: 'happy', emote: 'happy' });
}

const packVersions = new Map();
function rendererState(isBuddy = false) {
  const { character, size } = isBuddy ? state.buddy : state;
  const meta = allCharacters().find((c) => c.id === character);
  const ret = readRetentionDisk();
  const notesSummary = community
    ? (community.snapshot().notes || []).map((n) => ({
        gameName: GAME_LABELS_ZH[n.gameId] || n.gameId,
        label: n.stamina?.label || '体力',
        cur: n.projectedCurrent,
        max: n.stamina?.max || 0,
        isFull: Boolean(n.isFull),
      }))
    : [];
  return {
    character,
    characterName: meta ? meta.name : character,
    gameId: meta?.gameId || 'wuwa',
    size,
    isBuddy,
    peek: currentDock(isBuddy ? state.buddy : state)?.peek || null,
    chatRevision,
    provider: presets[state.llmConfig.provider].label,
    chatReady: state.llmConfig.enabled && Boolean(sessionKey),
    packVersion: packVersions.get(character) || 0,
    ambientIdle: state.ambientIdle,
    followCursor: state.followCursor,
    maxFps: state.maxFps,
    suspended: pauses.size > 0,
    lockedClickThrough: isGhost(),
    autoGameGhost: Boolean(gameGhostOverride),
    hasCrown: Boolean(ret?.crowns?.[character] || ret?.arcadeCrowns?.[character]),
    activeHalo: ret?.activeHalo || 'origin',
    notesSummary,
  };
}

function pushBuddyState() {
  if (buddyWin && !buddyWin.isDestroyed()) sendPetState(buddyWin);
}

function spawnOrCloseBuddyWindow(enable) {
  state.buddy = Object.assign({ enabled: false, character: DEFAULT_BUDDY_ID, size: 200 }, state.buddy, {
    enabled: Boolean(enable),
  });
  saveSettings();
  if (!state.buddy.enabled) {
    if (buddyWin && !buddyWin.isDestroyed()) {
      if (dragTarget === buddyWin) finishDrag();
      buddyWin.close();
    }
    buddyWin = null;
    return;
  }
  if (buddyWin && !buddyWin.isDestroyed()) return;
  const mainBounds = win && !win.isDestroyed() ? win.getBounds() : { x: 300, y: 300, width: 220 };
  const sz = state.buddy.size || 200;
  const span = winSpanFor(sz);
  const rawX = typeof state.buddy.x === 'number' ? state.buddy.x : Math.max(20, mainBounds.x - span + 24);
  const rawY = typeof state.buddy.y === 'number' ? state.buddy.y : mainBounds.y + 16;
  const pos = currentDock(state.buddy) || clampToVisibleDisplays(rawX, rawY, span);
  state.buddy.x = pos.x;
  state.buddy.y = pos.y;
  const buddy = createPetWindow(pos, span, true);
  buddyWin = buddy;
  buddyWin.loadFile(path.join(__dirname, 'index.html'), { query: { role: 'buddy' } });
  buddyWin.webContents.on('did-finish-load', () => {
    if (buddyWin !== buddy) return;
    pushBuddyState();
    syncAudio(buddy);
    const charMeta = allCharacters().find((c) => c.id === state.buddy.character) || BUILTIN_CHARACTERS[0];
    buddyWin?.webContents.send('pet:toast', `${charMeta.name} 前来贴贴~`);
  });
  buddyWin.once('ready-to-show', () => {
    setTimeout(() => { if (buddyWin === buddy) checkBuddyProximity(true); }, 700);
  });
  buddyWin.on('moved', () => {
    if (buddyWin !== buddy || buddy.isDestroyed() || dragTarget === buddy) return;
    const b = buddyWin.getBounds();
    state.buddy.x = b.x;
    state.buddy.y = b.y;
    saveSettings();
    checkBuddyProximity(false);
  });
  buddyWin.on('closed', () => {
    if (buddyWin === buddy) buddyWin = null;
  });
}

function setBuddySize(size) {
  if (!state.buddy) return;
  const sz = Math.max(120, Math.min(360, Math.round(size)));
  state.buddy.size = sz;
  saveSettings();
  if (buddyWin && !buddyWin.isDestroyed()) {
    const span = winSpanFor(sz);
    const b = buddyWin.getBounds();
    const pos = currentDock(state.buddy) || clampToVisibleDisplays(b.x, b.y, span);
    state.buddy.x = pos.x;
    state.buddy.y = pos.y;
    buddyWin.setBounds({ x: pos.x, y: pos.y, width: span, height: span });
    pushBuddyState();
  }
}

let cachedUser32 = undefined;
function getUser32Bindings() {
  if (cachedUser32 !== undefined) return cachedUser32;
  if (process.platform !== 'win32') {
    cachedUser32 = null;
    return null;
  }
  try {
    const koffi = require('koffi');
    const RECT = koffi.struct('WIN32_RECT_PERCH', { left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' });
    void RECT;
    const u32 = koffi.load('user32.dll');
    cachedUser32 = {
      GetForegroundWindow: u32.func('uintptr_t __stdcall GetForegroundWindow()'),
      GetWindowRect: u32.func('int __stdcall GetWindowRect(void *hwnd, _Out_ WIN32_RECT_PERCH *rect)'),
      IsZoomed: u32.func('int __stdcall IsZoomed(void *hwnd)'),
      IsIconic: u32.func('int __stdcall IsIconic(void *hwnd)'),
    };
  } catch {
    cachedUser32 = null;
  }
  return cachedUser32;
}

function computeWindowPerchTarget(fgRect, petSize, workArea) {
  const fgWidth = fgRect.right - fgRect.left;
  const fgHeight = fgRect.bottom - fgRect.top;
  if (fgWidth < petSize + 200 || fgHeight < 180) return null;
  const targetX = Math.max(workArea.x, Math.min(workArea.x + workArea.width - petSize, fgRect.right - petSize - 145));
  const targetY = Math.max(workArea.y, fgRect.top - Math.round(petSize * 0.78));
  return { x: Math.round(targetX), y: Math.round(targetY) };
}

let perchPauseUntil = 0;
let perchTimer = null;

function hwndOf(w) {
  if (!w || w.isDestroyed()) return null;
  try {
    const buf = w.getNativeWindowHandle();
    return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0);
  } catch {
    return null;
  }
}

function startWindowPerchLoop() {
  if (perchTimer) clearInterval(perchTimer);
  if (!state.perchOnActiveWindow || !getUser32Bindings()) return;
  perchTimer = setInterval(() => {
    if (state.dock || !state.perchOnActiveWindow || dragOffset || petHidden || Date.now() < perchPauseUntil) return;
    if (!win || win.isDestroyed()) return;
    const u32 = getUser32Bindings();
    if (!u32) return;
    const fg = u32.GetForegroundWindow();
    if (!fg) return;
    const fgAddr = Number(fg);
    const ownHwnds = [hwndOf(win), hwndOf(buddyWin), hwndOf(workshopWin), hwndOf(settingsWin)];
    const rectOut = { left: 0, top: 0, right: 0, bottom: 0 };
    try {
      if (ownHwnds.includes(fgAddr) || u32.IsZoomed(fg) || u32.IsIconic(fg)) return;
      if (!u32.GetWindowRect(fg, rectOut)) return;
    } catch {
      return;
    }
    const disp = screen.getDisplayNearestPoint({ x: rectOut.left + 40, y: rectOut.top + 20 });
    const target = computeWindowPerchTarget(rectOut, winSpanFor(state.size), disp.workArea);
    if (!target) return;
    const cur = win.getBounds();
    if (Math.hypot(target.x - cur.x, target.y - cur.y) < 4) return;
    const stepX = cur.x + Math.round((target.x - cur.x) * 0.35);
    const stepY = cur.y + Math.round((target.y - cur.y) * 0.35);
    movePet(win, stepX, stepY, disp.scaleFactor);
    state.x = stepX;
    state.y = stepY;
    if (Math.hypot(target.x - stepX, target.y - stepY) <= 6) {
      movePet(win, target.x, target.y, disp.scaleFactor);
      state.x = target.x;
      state.y = target.y;
      saveSettings();
      win.webContents.send('pet:bridge-cmd', { type: 'poke', strength: 0.12 });
    }
  }, 180);
}

function currentDock(pet) {
  if (!pet.dock) return null;
  const display = screen.getAllDisplays().find((d) => d.id === pet.dock.display) || screen.getPrimaryDisplay();
  return dockLayout(pet.dock, display.workArea, winSpanFor(pet.size), pet.size);
}

function petFor(target) {
  return target === buddyWin ? state.buddy : state;
}

function movePet(target, nx, ny, scale) {
  if (!Number.isInteger(scale)) {
    const span = winSpanFor(petFor(target).size);
    target.setBounds({ x: nx, y: ny, width: span, height: span }, false);
  } else {
    target.setPosition(nx, ny, false);
  }
}

function placePet(target, dock, pos, animate = true) {
  const pet = petFor(target);
  const before = target.getBounds();
  pet.dock = dock;
  const dest = currentDock(pet) || pos || before;
  pet.x = dest.x;
  pet.y = dest.y;
  if (dest.x !== before.x || dest.y !== before.y) movePet(target, dest.x, dest.y);
  const shift = animate ? { x: before.x - dest.x, y: before.y - dest.y } : null;
  sendPetState(target, shift);
  cursor.invalidate(target);
  saveSettings();
}

function restorePet(target) {
  if (!target || target.isDestroyed() || !petFor(target).dock) return;
  perchPauseUntil = Date.now() + 25000;
  placePet(target, null);
}

function snapNearest(target) {
  const b = target.getBounds();
  const center = { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  placePet(target, dockAt(screen.getDisplayNearestPoint(center), center, center, petFor(target).size, true));
}

function refreshDisplays() {
  cursorCat.refresh();
  for (const target of [win, buddyWin]) {
    if (!target || target.isDestroyed() || target === dragTarget) continue;
    const pet = petFor(target);
    const b = target.getBounds();
    placePet(target, pet.dock, clampToVisibleDisplays(b.x, b.y, b.width), false);
  }
}

function clampToVisibleDisplays(x, y, span) {
  const displays = screen.getAllDisplays();
  const cx = x + span / 2;
  const cy = y + span / 2;
  const onAny = displays.some((d) => {
    const b = d.bounds;
    return cx >= b.x + 24 && cx <= b.x + b.width - 24 && cy >= b.y + 24 && cy <= b.y + b.height - 24;
  });
  return onAny ? { x, y } : defaultCornerPosition(span);
}

function pushStateToRenderer() {
  if (!win || win.isDestroyed()) return;
  syncInput();
  sendPetState(win);
  cursor.invalidate();
  pushBuddyState();
  pushHudToRenderer();
}

function missingPack(id) {
  const custom = customCharacters.find(c => c.id === id);
  if (custom) return fs.existsSync(path.join(customPacksDir(), custom.file)) ? '' : '自定义角色包已移走，请重新导入';
  return builtinPacks.available(id) ? '' : '角色文件缺失，请将压缩包完整解压后运行';
}

function setCharacter(id, showGreet = true) {
  const found = allCharacters().find((c) => c.id === id);
  if (!found) return;
  const error = missingPack(id);
  if (error) {
    if (win && !win.isDestroyed()) win.webContents.send('pet:toast', error);
    return;
  }
  state.character = found.id;
  saveSettings();
  pushStateToRenderer();
  if (showGreet && win && !win.isDestroyed()) {
    win.webContents.send('pet:say', found.greet);
  }
  rebuildTrayMenu();
  sendSettingsSnapshot();
}

function importCustomPackContent(fileName, rawJson) {
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!parsed || typeof parsed !== 'object' || !parsed.rig || !parsed.layers?.face) {
    throw new Error('不是有效的 BotAvatar 角色包 (.json)');
  }
  const baseSlug = String(fileName || parsed.name || 'character')
    .replace(/\.json$/i, '')
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'character';
  const id = baseSlug.startsWith('custom-') ? baseSlug : `custom-${baseSlug}`;
  if (!parsed.name) parsed.name = baseSlug.replace(/^custom-/, '');
  const file = customCharacters.find((c) => c.id === id)?.file || id + '.json';
  const meta = customMetadata(file, parsed);
  const dest = path.join(customPacksDir(), file);
  fs.writeFileSync(dest + '.tmp', JSON.stringify(parsed));
  fs.renameSync(dest + '.tmp', dest);
  customCharacters = customCharacters.filter((c) => c.id !== id).concat(meta);
  customCharacters.sort((a, b) => a.file.localeCompare(b.file));
  packVersions.set(id, (packVersions.get(id) || 0) + 1);
  setCharacter(id, false);
  win?.webContents.send('pet:play', 'cheer');
  win?.webContents.send('pet:toast', `已导入新角色「${parsed.name}」~ ♪`);
  return { ok: true, id, name: parsed.name };
}

const CHIBI_FORMAT_INSTRUCTION = [
  '【输出硬性格式约束】：你现在是一只悬浮在用户电脑桌面上的无嘴 Q 版团子头桌宠。',
  '1. 回复开头必须且只能带一个情绪标签，可选值严格限定为：[happy] [cheer] [shy] [wink] [angry] [sleepy] [surprised] [dizzy]。',
  '2. 标签后面写正文台词，总字数严格控制在 45 个汉字以内，口语自然，不要动作括号描写，不要使用 Markdown 格式。',
].join('\n');

function parseSillyTavernCard(fileBuffer, fileName = '') {
  const isPng = fileBuffer.length > 8 &&
    fileBuffer[0] === 0x89 && fileBuffer[1] === 0x50 &&
    fileBuffer[2] === 0x4E && fileBuffer[3] === 0x47;
  let jsonObj = null;
  if (isPng) {
    let offset = 8;
    while (offset + 8 <= fileBuffer.length) {
      const length = fileBuffer.readUInt32BE(offset);
      const type = fileBuffer.toString('ascii', offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + length;
      if (dataEnd > fileBuffer.length) break;
      if (type === 'tEXt') {
        const chunk = fileBuffer.subarray(dataStart, dataEnd);
        const nulIdx = chunk.indexOf(0);
        if (nulIdx > 0) {
          const keyword = chunk.toString('ascii', 0, nulIdx);
          if (keyword === 'chara' || keyword === 'ccv3') {
            jsonObj = JSON.parse(Buffer.from(chunk.toString('utf8', nulIdx + 1), 'base64').toString('utf8'));
            break;
          }
        }
      }
      offset = dataEnd + 4;
    }
    if (!jsonObj) throw new Error('该 PNG 图片未包含 SillyTavern chara 角色卡元数据');
  } else {
    jsonObj = JSON.parse(fileBuffer.toString('utf8'));
  }
  const core = jsonObj.data || jsonObj;
  if (!core || (!core.description && !core.personality && !core.system_prompt)) {
    throw new Error('未识别到有效的角色卡设定字段');
  }
  const charName = String(core.name || fileName.replace(/\.(png|json)$/i, '') || '角色').slice(0, 32);
  const desc = String(core.description || '').slice(0, 900);
  const pers = String(core.personality || '').slice(0, 400);
  const sys = String(core.system_prompt || '').slice(0, 400);
  const greeting = String(core.first_mes || '').replace(/\{\{user\}\}/gi, '主人').slice(0, 60);
  const systemPrompt = [
    `角色名：${charName}`,
    pers ? `性格特征：${pers}` : '',
    desc ? `核心设定：${desc}` : '',
    sys ? `附加扮演准则：${sys}` : '',
  ].filter(Boolean).join('\n').replace(/\{\{char\}\}/gi, charName).replace(/\{\{user\}\}/gi, '主人');
  return { name: charName, systemPrompt, greeting };
}

const chats = new WeakMap();

function bindChat(target, snapshot) {
  const chat = chats.get(target);
  if (chat.bind(snapshot.character, snapshot.packVersion, state.customPersonas[snapshot.character])) {
    target.webContents.send('pet:chat-reset');
  }
  return chat;
}

function sendPetState(target, shift) {
  const snapshot = rendererState(target === buddyWin);
  if (target === win && state.inputCounter && process.platform === 'win32') snapshot.inputCounts = inputCounts.snapshot();
  if (shift) snapshot.shift = shift;
  bindChat(target, snapshot);
  target.webContents.send('pet:state', snapshot);
}

function buildCompanionContextSummary(charId) {
  const parts = [];
  const now = new Date();
  parts.push(`当前时间：${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
  try {
    const v = book(charId, 'read');
    if (v?.prefs?.nick) parts.push(`用户称呼：「${v.prefs.nick}」`);
    if (v?.p?.days) parts.push(`已同行 ${v.p.days} 天（默契 Lv.${v.level || 1}，累计专注 ${v.p.minutes || 0} 分钟）`);
    const lastMood = v?.p?.entries?.find((e) => e.kind === 'mood');
    if (lastMood) {
      const moodName = ['开心', '平静', '疲惫', '低落', '期待'][lastMood.mood] || '平静';
      parts.push(`最近记录心情：${moodName}${lastMood.text ? `（“${String(lastMood.text).slice(0, 28)}”）` : ''}`);
    }
    if (v?.ready > 0) parts.push(`岛上菜圃有 ${v.ready} 块成熟作物待收获`);
  } catch {}
  if (community) {
    const notes = community.snapshot().notes || [];
    if (notes.length > 0) {
      const stTxt = notes
        .slice(0, 4)
        .map((n) => `${GAME_LABELS_ZH[n.gameId] || n.gameId}${n.stamina?.label || '体力'} ${n.projectedCurrent}/${n.stamina?.max}`)
        .join('，');
      parts.push(`实时游戏体力：${stTxt}`);
    }
  }
  return parts.length ? `\n[实时桌面陪伴状态参考（自然融入对话，不必机械背诵）：${parts.join('；')}]` : '';
}

function askPetLLM(target, userMessage) {
  if (!target || !chats.has(target)) return { ok: false, cancelled: true };
  const snapshot = rendererState(target === buddyWin);
  const id = snapshot.character;
  const meta = allCharacters().find((c) => c.id === id);
  const persona = state.customPersonas[id]?.systemPrompt || defaultPersonaFor(meta);
  const liveCtx = buildCompanionContextSummary(id);
  return bindChat(target, snapshot).ask(
    userMessage,
    { ...state.llmConfig, apiKey: sessionKey },
    [persona + liveCtx, CHIBI_FORMAT_INSTRUCTION].join('\n'),
  );
}

async function promptImportPackDialog() {
  const parent = settingsWin && !settingsWin.isDestroyed() ? settingsWin : win;
  if (!parent || parent.isDestroyed()) return { ok: false, cancelled: true };
  const res = await dialog.showOpenDialog(parent, {
    title: '导入自定义角色包 (.json)',
    filters: [{ name: 'BotAvatar Character Pack (.json)', extensions: ['json'] }],
    properties: ['openFile', 'multiSelections'],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false, cancelled: true };
  let lastImported = null;
  for (const fp of res.filePaths) {
    try {
      const raw = await fs.promises.readFile(fp, 'utf8');
      lastImported = importCustomPackContent(path.basename(fp), raw);
    } catch (err) {
      win?.webContents.send('pet:toast', `导入失败: ${err.message}`);
    }
  }
  if (lastImported) rebuildTrayMenu();
  return lastImported || { ok: false };
}

async function promptExportSanitizedBackup() {
  const parent = settingsWin && !settingsWin.isDestroyed() ? settingsWin : win;
  const res = await dialog.showSaveDialog(parent, {
    title: '导出黑海岸终端脱敏本地备份',
    defaultPath: `omnibotpet-backup-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'JSON Backup', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePath) return { ok: true, cancelled: true };
  const sanitized = exportSanitizedBackup({
    app: 'OmniBotPet',
    version: appVersion(),
    exportedAt: new Date().toISOString(),
    settings: state,
    retention: readRetentionDisk(),
    calendar: checkinCalendar?.summary().days,
    calendarConfig: checkinCalendar?.summary().config,
    customCharacters: customCharacters.map((c) => ({ id: c.id, name: c.name, file: c.file })),
    community: community ? community.exportState() : state.communityState,
  });
  fs.writeFileSync(res.filePath, JSON.stringify(sanitized, null, 2), 'utf8');
  return { ok: true, filePath: res.filePath };
}

function removeCustomPack(id) {
  const target = customCharacters.find((c) => c.id === id);
  if (!target) return;
  try {
    fs.rmSync(path.join(customPacksDir(), target.file), { force: true });
  } catch (error) {
    win?.webContents.send('pet:toast', '移除失败: ' + error.message);
    return;
  }
  customCharacters = customCharacters.filter((c) => c.id !== id);
  if (state.buddy.character === id) {
    state.buddy.character = DEFAULT_BUDDY_ID;
    saveSettings();
  }
  if (state.character === id) {
    setCharacter(DEFAULT_MAIN_ID, true);
  } else {
    pushStateToRenderer();
    rebuildTrayMenu();
    sendSettingsSnapshot();
  }
  win?.webContents.send('pet:toast', `已移除自定义角色 ${target.name}`);
}

function setPetSize(newSize) {
  const clamped = Math.max(130, Math.min(420, Math.round(newSize)));
  if (!win || win.isDestroyed()) return;
  const oldBounds = win.getBounds();
  const centerX = oldBounds.x + oldBounds.width / 2;
  const centerY = oldBounds.y + oldBounds.height / 2;
  const newSpan = winSpanFor(clamped);
  state.size = clamped;
  const pos = currentDock(state) || clampToVisibleDisplays(Math.round(centerX - newSpan / 2), Math.round(centerY - newSpan / 2), newSpan);
  state.x = pos.x;
  state.y = pos.y;
  win.setBounds({ x: pos.x, y: pos.y, width: newSpan, height: newSpan });
  saveSettings();
  pushStateToRenderer();
  rebuildTrayMenu();
}

function toggleLockedClickThrough() {
  if (gameGhostOverride !== null) gameGhostOverride = !gameGhostOverride;
  else {
    state.lockedClickThrough = !state.lockedClickThrough;
    saveSettings();
  }
  syncGhostMode();
  pushStateToRenderer();
  win?.webContents.send(
    'pet:toast',
    isGhost() ? (activeShortcuts.ghost?'已开启全穿透模式 (Ctrl+Shift+M 解除)':'鼠标穿透已开启，右键托盘可解除') : '已恢复互动模式',
  );
  rebuildTrayMenu();
}

let workshopWin = null;
let workshopServer = null;

function stopWorkshopServer() {
  const srv = workshopServer;
  workshopServer = null;
  if (srv) {
    try { srv.close(); } catch {}
  }
}

function openLocalWorkshopWindow() {
  if (workshopWin && !workshopWin.isDestroyed()) {
    workshopWin.focus();
    return;
  }
  const workshopDir = path.join(__dirname, '..', 'vendor', 'workshop');
  const localEntry = path.join(workshopDir, 'index.html');
  if (!fs.existsSync(localEntry)) {
    win?.webContents.send('pet:toast', '本地工坊资源尚未构建，请先执行 pnpm --filter workbench build');
    return;
  }
  const appIconPath = path.join(__dirname, '../vendor/app-icon.png');
  workshopWin = new BrowserWindow({
    width: 1180,
    height: 800,
    minWidth: 880,
    minHeight: 620,
    title: '黑海岸终端 · 角色制作工坊',
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  const currentWin = workshopWin;
  currentWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  currentWin.webContents.on('will-navigate', (ev, url) => {
    if (!isStrictlyLocalPetUrl(url)) ev.preventDefault();
  });
  currentWin.on('closed', () => {
    if (workshopWin === currentWin) workshopWin = null;
    stopWorkshopServer();
  });
  startWorkshopServer(workshopDir)
    .then((srv) => {
      if (!currentWin || currentWin.isDestroyed() || workshopWin !== currentWin) {
        srv.close();
        return;
      }
      stopWorkshopServer();
      workshopServer = srv;
      currentWin.loadURL(`${srv.url}/#/maker`);
    })
    .catch(() => {
      win?.webContents.send('pet:toast', '本地工坊服务启动失败');
      if (currentWin && !currentWin.isDestroyed()) currentWin.close();
    });
}

let settingsWin = null;
let desktopTools;
const toolPages = ['stash','clipboard','pin','search','wheel','disk','residue','resources'];
function startDesktopTools() {
  const directory = () => path.join(resolveStorageRoot(),'efficiency');
  const settingsWindow = () => settingsWin;
  const openTool = page => openSettingsWindow(toolPages.includes(page) ? 'tool-'+page : 'tools');
  const shared = {directory,settingsWindow,openTool};
  const load = (name,create) => {
    try { return create(); } catch (err) {
      console.warn('[tools]',name,err.message);
      return {start(){},close(){},invoke(){return {error:name+'启动失败，请重新打开终端检查本地资料。'}}};
    }
  };
  const quick = require('./quick-tools.cjs').createQuickTools({...shared,
    paused:()=>pauses.size>0 || gamePaused(),
    openAction:page=>page==='chat'?openChat(win):toolPages.includes(page)?openTool(page):openSettingsWindow(page)});
  desktopTools = {
    quick,
    clip: load('剪贴板',()=>require('./clip-tools.cjs').createClipboardTools({...shared,openExternal:url=>shell.openExternal(url)})),
    stash: load('暂存区',()=>require('./stash-tools.cjs').createStashTools(shared)),
    system: load('电脑管理',()=>require('./sys-tools.cjs').createSystemTools(shared))
  };
  const {hotkey,wheelkey}=quick.start();
  activeShortcuts.search=hotkey;activeShortcuts.wheel=wheelkey;
  for(const tool of [desktopTools.clip,desktopTools.stash,desktopTools.system]) {
    try { Promise.resolve(tool.start()).catch(e=>console.warn('[tools]',e.message)); }
    catch(e){console.warn('[tools]',e.message)}
  }
}
function closeDesktopTools(){
  for(const tool of Object.values(desktopTools||{}))try{tool.close()}catch{}
  desktopTools=null;
}
const accountCenter = require('./account-ipc.cjs').attachAccounts(() => settingsWin, () => trayPanel?.refresh());
const videoDownloader = require('./video-ipc.cjs').attachVideoDownloader({
  windowForSettings: () => settingsWin,
  resolveStorageRoot,
  vendorDir,
});
const APP_BOOT_ID = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);

const loginOptions = process.platform === 'win32'
  ? {name:'Hyna.BlackShoresTerminal', path:process.execPath, args:['--autostart']} : {};
function getAutostartEnabled() {
  if (!(process.platform === 'win32' || process.platform === 'darwin')) return false;
  try { return Boolean(app.getLoginItemSettings(loginOptions).openAtLogin); } catch { return false; }
}

function buildSettingsSnapshot() {
  const chars = allCharacters();
  return {
    version: appVersion(),
    platform: process.platform,
    isPortable: isPortableModeActive(),
    storagePath: resolveStorageRoot(),
    games: BUILTIN_GAMES,
    characters: chars.map((c) => {
      const custom = state.customPersonas?.[c.id];
      return {
        id: c.id,
        gameId: c.gameId,
        gameName: c.gameName,
        accentColor: c.accentColor,
        name: c.name,
        nameEn: c.nameEn,
        builtin: c.builtin !== false,
        preset: c.preset,
        greet: c.greet,
        packVersion: packVersions.get(c.id) || 0,
        persona: custom?.systemPrompt || '',
        personaName: custom?.name || '',
        defaultPersona: defaultPersonaFor(c),
      };
    }),
    community: community ? community.snapshot() : null,
    current: {
      character: state.character,
      size: state.size,
      maxFps: state.maxFps,
      followCursor: state.followCursor,
      cursorCat: state.cursorCat,
      catCoat: state.catCoat,
      catPins: state.catPins, catCorner:state.catCorner, typingShow:state.typingShow,
      typingStyle:state.typingStyle, typingRate:state.typingRate, typingPlace:state.typingPlace,
      catSize: state.catSize,
      catQuiet: state.catQuiet,
      catRightPlay: state.catRightPlay,
      quiet: quietFor(state),
      lucilleLoop: state.lucilleLoop,
      lucilleNap: state.lucilleNap,
      yayaLoop: state.yayaLoop,
      yayaFish: state.yayaFish,
      phoebeSit: state.phoebeSit,
      phoebeQuiet: state.phoebeQuiet,
      inputCounter: state.inputCounter,
      inputCounts: inputCounts.snapshot(),
      inputPaused: Boolean(petHidden || pauses.size || gameGhostOverride),
      ambientIdle: state.ambientIdle,
      showHudPill: state.showHudPill,
      lockedClickThrough: isGhost(),
      autoGhostInGame: state.autoGhostInGame,
      autoUpdate: state.autoUpdate,
      installed: installedBuild,
      pauseFullscreen: state.pauseFullscreen,
      trackAppUsage: state.trackAppUsage,
      gamePaused: gamePaused(),
      sfxMute: state.sfxMute,
      hasTouchSound: fs.existsSync(customSoundPath(resolveStorageRoot())),
      ttsMode: state.ttsMode,
      grooveBpm: state.grooveBpm,
      bridgeEnabled: state.bridgeEnabled,
      bridgePort: state.bridgePort,
      llmConfig: { ...state.llmConfig, hasKey: Boolean(sessionKey) },
      presets,
      edgeSnap: state.edgeSnap,
      perchOnActiveWindow: Boolean(state.perchOnActiveWindow),
      autoRunCommunityOnStart: Boolean(state.autoRunCommunityOnStart),
      buddyEnabled: Boolean(state.buddy?.enabled),
      buddyCharacter: state.buddy?.character || DEFAULT_BUDDY_ID,
      autostart: getAutostartEnabled(),
      petHidden,
      pomodoro: {
        ...describePomodoro(pomodoroEndsAt),
        paused: focusPaused,
        pausedMs: focusPaused ? pauseLeft : 0,
        totalMinutes: lastPomodoroTotalMinutes,
      },
    },
    capabilities: {
      perch: getUser32Bindings() !== null,
      autostart: process.platform === 'win32' || process.platform === 'darwin',
      windows: process.platform === 'win32',
    },
    shortcuts: { ...activeShortcuts },
  };
}

function sendSettingsSnapshot() {
  if (!settingsWin || settingsWin.isDestroyed()) return;
  try {
    settingsWin.webContents.send('settings:changed', buildSettingsSnapshot());
  } catch {}
}

function openSettingsWindow(page) {
  const timed=typeof page==='string'&&/^journal-focus-([1-9][0-9]{0,2})$/.exec(page);
  const tab = timed&&+timed[1]<=180?page:['home','games','notes','tools',...toolPages.map(p=>'tool-'+p),'haven','shelf','garden','model','map','community','roster','appearance','accounts','videos','github','journal','journal-focus','journal-history','journal-prefs','journal-now'].includes(page) ? page : page === 'assistant' ? 'appearance' : 'home';
  if (settingsWin && !settingsWin.isDestroyed()) {
    if(settingsWin.isMinimized())settingsWin.restore();
    settingsWin.show();
    settingsWin.focus();
    sendSettingsSnapshot();
    settingsWin.webContents.send('settings:page', tab);
    return;
  }
  const appIconPath = path.join(__dirname, '../vendor/app-icon.png');
  settingsWin = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 900,
    minHeight: 650,
    title: '黑海岸终端 · 控制中心',
    backgroundColor: '#B6C8DB',
    autoHideMenuBar: true,
    show: false,
    icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'settings-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  settingsWin.setMenuBarVisibility(false);
  settingsWin.webContents.on('did-finish-load', publishRenderPause);
  settingsWin.once('ready-to-show', () => {
    if (settingsWin && !settingsWin.isDestroyed()) settingsWin.show();
  });
  // On Windows a minimized BrowserWindow can still report a visible document.
  const reportVisibility = () => {
    if (!settingsWin || settingsWin.isDestroyed()) return;
    settingsWin.webContents.send('settings:visibility', settingsWin.isVisible() && !settingsWin.isMinimized());
  };
  for (const event of ['show', 'hide', 'minimize', 'restore']) settingsWin.on(event, reportVisibility);
  for (const event of ['focus','blur','show','hide','minimize','restore','ready-to-show']) settingsWin.on(event, syncSettingsGameFocus);
  settingsWin.webContents.on('did-finish-load', syncSettingsGameFocus);
  settingsWin.webContents.on('render-process-gone', reportGames.resetWindow);
  settingsWin.webContents.on('did-start-navigation', (_ev, _url, inPage, mainFrame) => {
    if (mainFrame && !inPage) { reportGames.resetWindow(); syncSettingsGameFocus(); }
  });
  settingsWin.on('focus', () => sendSettingsSnapshot());
  settingsWin.on('close', () => session.defaultSession.flushStorageData());
  settingsWin.on('closed', () => {
    cursorCat.watchPractice('');
    reportGames.resetWindow();
    accountCenter.cancel();
    connectionTest?.cancel();
    settingsWin = null;
  });
  settingsWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  settingsWin.webContents.on('will-navigate', (event) => event.preventDefault());
  settingsWin.loadFile(path.join(__dirname, 'settings.html'), { hash: tab, query: { boot: APP_BOOT_ID } });
}

function resetChatSessions() {
  chatRevision++;
  for (const target of [win, buddyWin]) chats.get(target)?.reset();
  connectionTest?.cancel();
}

async function testConnection(config) {
  const checked = validateLlmConfig(config, state.llmConfig);
  if (!checked.ok) return checked;
  const apiKey = checked.apiKey || (sameEndpoint(checked.value, state.llmConfig) ? sessionKey : '');
  connectionTest?.cancel();
  const test = createChat({ dispatch() {}, timeout: 20000 });
  connectionTest = test;
  const result = await test.ask('ping', { ...checked.value, enabled: true, apiKey }, 'Reply with OK.');
  if (connectionTest === test) connectionTest = null;
  return result.ok ? { ok: true } : result;
}

function applySettingsUpdate(patch) {
  if (!state) return { ok: false, error: '设置尚未就绪' };
  const checked = sanitizeSettingsPatch(patch, allCharacters(), state.llmConfig);
  if (!checked.ok) return checked;
  const clean = checked.clean;
  for (const id of [clean.character, clean.buddyCharacter]) {
    if (id === undefined) continue;
    const error = missingPack(id);
    if (error) return { ok: false, error };
  }
  let needState = false;
  let needHud = false;
  let needAudio = false;
  let needTray = false;

  if (clean.llmConfig) {
    const next = clean.llmConfig;
    const key = next.enabled ? clean.apiKey || (sameEndpoint(next, state.llmConfig) ? sessionKey : '') : '';
    if (next.enabled && !key) return { ok: false, error: '请填写所选接口的 API Key' };
    sessionKey = key;
    state.llmConfig = next;
    resetChatSessions();
    needState = needTray = true;
  }
  if (clean.character !== undefined && clean.character !== state.character) {
    setCharacter(clean.character, true);
  }
  if (clean.size !== undefined && clean.size !== state.size) {
    setPetSize(clean.size);
  }
  const assign = (key, sideEffect) => {
    if (clean[key] === undefined || state[key] === clean[key]) return false;
    state[key] = clean[key];
    needTray = true;
    if (sideEffect) sideEffect();
    return true;
  };
  if (assign('maxFps')) needState = true;
  if (assign('followCursor')) needState = true;
  for (const key of ['cursorCat', 'catCoat', 'catPins', 'catQuiet', 'catRightPlay', 'catCorner', 'typingShow', 'typingStyle', 'typingRate', 'typingPlace', 'catSize', 'lucilleLoop', 'lucilleNap', 'yayaLoop', 'yayaFish', 'phoebeSit', 'phoebeQuiet', 'inputCounter']) {
    if (assign(key)) needState = true;
  }
  if (assign('ambientIdle')) needState = true;
  if (assign('edgeSnap') && !state.edgeSnap) {
    restorePet(win);
    restorePet(buddyWin);
    state.buddy.dock = null;
  }
  if (assign('showHudPill')) needHud = true;
  assign('autoRunCommunityOnStart');
  if (assign('sfxMute')) needAudio = true;
  if (assign('ttsMode')) needAudio = true;
  assign('grooveBpm', () => dispatchBridgeCommand({ groove: state.grooveBpm }));
  assign('bridgeEnabled', () => startBridgeServer());
  if (clean.bridgePort !== undefined && clean.bridgePort !== state.bridgePort) {
    state.bridgePort = clean.bridgePort;
    if (state.bridgeEnabled) startBridgeServer();
    needTray = true;
  }
  if (assign('trackAppUsage')) appUsage.enable(process.platform==='win32' && state.trackAppUsage);
  if (assign('autoUpdate')) updater.configure();
  if (assign('pauseFullscreen')) {
    publishRenderPause();
    needState = true;
  }
  if (clean.autoGhostInGame !== undefined && clean.autoGhostInGame !== state.autoGhostInGame) {
    state.autoGhostInGame = clean.autoGhostInGame;
    gameGhostOverride = state.autoGhostInGame && gameRunning ? true : null;
    syncGhostMode();
    startGameWatch();
    needState = true;
    needTray = true;
  }
  if (clean.perchOnActiveWindow !== undefined && clean.perchOnActiveWindow !== state.perchOnActiveWindow) {
    state.perchOnActiveWindow = clean.perchOnActiveWindow;
    startWindowPerchLoop();
    needTray = true;
  }
  if (typeof clean.lockedClickThrough === 'boolean' && clean.lockedClickThrough !== isGhost()) {
    toggleLockedClickThrough();
  }
  if (clean.buddyCharacter !== undefined && clean.buddyCharacter !== state.buddy.character) {
    state.buddy.character = clean.buddyCharacter;
    pushBuddyState();
    needTray = true;
  }
  if (clean.buddyEnabled !== undefined && clean.buddyEnabled !== Boolean(state.buddy.enabled)) {
    spawnOrCloseBuddyWindow(clean.buddyEnabled);
    needTray = true;
  }
  if (clean.persona) {
    const id = clean.persona.characterId;
    const text = clean.persona.systemPrompt.trim();
    state.customPersonas = state.customPersonas || {};
    const previous = state.customPersonas[id] || {};
    if (!text) {
      if (state.customPersonas[id]) {
        delete state.customPersonas[id];
        needState = true;
      }
    } else if (previous.systemPrompt !== text) {
      state.customPersonas[id] = { ...previous, systemPrompt: text };
      needState = true;
    }
    needTray = true;
  }
  saveSettings();
  if (needState) pushStateToRenderer();
  if (needHud) pushHudToRenderer();
  if (needAudio) syncAudioSettings();
  if (needTray) rebuildTrayMenu();
  const snapshot = buildSettingsSnapshot();
  sendSettingsSnapshot();
  return { ok: true, snapshot };
}

function resetAllSettingsToDefaults() {
  const keep = {
    character: state.character,
    size: state.size,
    x: state.x,
    y: state.y,
    dock: state.dock,
    customPersonas: state.customPersonas,
    communityState: state.communityState,
  };
  Object.assign(state, normalizeSettings(keep, allCharacters()));
  appUsage.enable(process.platform==='win32' && state.trackAppUsage);
  updater.configure();
  sessionKey = '';
  resetChatSessions();
  try{book(state.character,'stop');notifyBook('clock');}catch{}
  focusPaused=false;
  pomodoroEndsAt = 0;
  clearInterval(pomodoroTickTimer);
  pomodoroTickTimer = null;
  gameRunning = false;
  publishRenderPause();
  gameGhostOverride = null;
  syncGhostMode();
  syncAudioSettings();
  startGameWatch();
  startWindowPerchLoop();
  startBridgeServer();
  dispatchBridgeCommand({ groove: state.grooveBpm });
  spawnOrCloseBuddyWindow(Boolean(state.buddy.enabled));
  settings.flush();
  saveSettings();
  pushStateToRenderer();
  pushHudToRenderer();
  rebuildTrayMenu();
  sendSettingsSnapshot();
  return { ok: true, snapshot: buildSettingsSnapshot() };
}

async function handleSettingsAction(action, payload) {
  switch (action) {
    case 'cat-show':
      if(state.cursorCat&&state.catPins?.[state.catCoat])return {ok:false,error:'请先解除指针伙伴的固定动作'};
      if(pomodoroEndsAt>Date.now()||focusPaused)return {ok:false,error:'专注期间已暂停桌面演出'};
      if(!state.cursorCat&&state.dock)return {ok:false,error:'请先让主宠回到桌面'};
      return await cursorCat.perform('type');
    case 'lucille-dance':
    case 'lucille-laugh':
    case 'lucille-hiss':
    case 'lucille-jump':
    case 'lucille-nap':
      if (state.cursorCat && state.catCoat === 'lucille' && cursorCat.perform(action.slice(8))) return { ok: true };
      return { ok: false, error: '请先恢复指针伙伴后再试' };
    case 'yaya-sway':
    case 'yaya-cuddle':
    case 'yaya-jump':
    case 'yaya-tea':
    case 'yaya-fish':
      if (state.cursorCat && state.catCoat === 'yaya' && cursorCat.perform(action.slice(5))) return { ok: true };
      return { ok: false, error: '请先恢复指针伙伴后再试' };
    case 'pal-perform':
      if (state.cursorCat && state.catCoat === payload?.coat &&
          require('./cursor-cat/modes.cjs').manualActions(state.catCoat).includes(payload.action) &&
          cursorCat.perform(payload.action)) return { ok: true };
      return { ok: false, error: '请先恢复对应的指针伙伴后再试' };
    case 'phoebe-wish':
    case 'phoebe-rainbow':
    case 'phoebe-sit':
    case 'phoebe-shoo':
    case 'phoebe-bubble':
    case 'phoebe-peek':
      if (state.cursorCat && state.catCoat === 'phoebe' && cursorCat.perform(action.slice(7))) return { ok: true };
      return { ok: false, error: '请先恢复指针伙伴后再试' };
    case 'clear-input-counts':
      return inputCounts.clear() ? { ok: true, snapshot: buildSettingsSnapshot() }
        : { ok: false, error: '计数未能写入，请检查数据目录' };
    case 'companion': {
      if (!['cuddle','cheek','snack','starry','wink','curious','doze','nod','cheer','greet','happy'].includes(payload?.clip) ||
          !win || win.isDestroyed() || pauses.size) return { ok: false };
      win.webContents.send('pet:play',payload.clip);
      return { ok: true };
    }
    case 'greet': {
      if (petHidden) setPetVisible(true, false);
      restorePet(win);
      win.webContents.send('pet:play', 'greet');
      win.webContents.send('pet:say', allCharacters().find(c => c.id === state.character)?.greet);
      return { ok: true };
    }
    case 'reload-pet':
      for (const target of [win, buddyWin]) {
        if (target && !target.isDestroyed()) target.webContents.reload();
      }
      return { ok: true, snapshot: buildSettingsSnapshot() };
    case 'reset-position': {
      if (!win || win.isDestroyed()) return { ok: false, error: '桌宠窗口不可用' };
      placePet(win, null, defaultCornerPosition(winSpanFor(state.size)), false);
      perchPauseUntil = Date.now() + 25000;
      return { ok: true, snapshot: buildSettingsSnapshot() };
    }
    case 'import-pack': {
      const res = await promptImportPackDialog();
      return { ...res, snapshot: buildSettingsSnapshot() };
    }
    case 'remove-pack':
      removeCustomPack(payload?.id);
      return { ok: true, snapshot: buildSettingsSnapshot() };
    case 'open-packs':
      await shell.openPath(customPacksDir());
      return { ok: true, snapshot: buildSettingsSnapshot() };
    case 'open-workshop':
      openLocalWorkshopWindow();
      return { ok: true, snapshot: buildSettingsSnapshot() };
    case 'export-backup':
      return await promptExportSanitizedBackup();
    case 'pause-pomodoro':case 'resume-pomodoro': {
      const v=switchFocus(action==='pause-pomodoro'?'pause':'resume');
      return v?.error?{ok:false,error:v.error}:{ok:true,snapshot:buildSettingsSnapshot()};
    }
    case 'start-pomodoro':
      {const v=startPomodoro(Number(payload?.minutes) || 0);if(v.error)return {ok:false,error:v.error};}
      return { ok: true, snapshot: buildSettingsSnapshot() };
    case 'test-voice':
      dispatchBridgeCommand({ emotion: 'happy', text: '黑海岸终端语音链路一切正常~' });
      return { ok: true, snapshot: buildSettingsSnapshot() };
    case 'portable':
      enablePortableModeAndMigrate();
      return { ok: true, snapshot: buildSettingsSnapshot() };
    case 'set-autostart': {
      if (!(process.platform === 'win32' || process.platform === 'darwin')) {
        return { ok: false, error: '当前平台不支持开机自启' };
      }
      app.setLoginItemSettings({ ...loginOptions, openAtLogin: Boolean(payload?.enabled) });
      rebuildTrayMenu();
      return { ok: true, snapshot: buildSettingsSnapshot() };
    }
    case 'reset-all': {
      const confirm = await dialog.showMessageBox(settingsWin || win, {
        type: 'warning',
        buttons: ['取消', '恢复默认设置'],
        defaultId: 0,
        cancelId: 0,
        title: '恢复默认设置',
        message: '将重置 AI、语音、互动与系统选项',
        detail: '当前角色、尺寸、社区账号记录与自定义角色包不会被删除。',
      });
      if (confirm.response !== 1) return { ok: true, cancelled: true, snapshot: buildSettingsSnapshot() };
      return resetAllSettingsToDefaults();
    }
    default:
      return { ok: false, error: '未知操作: ' + String(action) };
  }
}

function setPetVisible(visible, announce = true) {
  if (!win || win.isDestroyed()) return;
  petHidden = !visible;
  syncInput();
  if (visible) sendPetState(win);
  if (petHidden && dragTarget) finishDrag();
  if(petHidden||travel?.active)travel?.stop();
  for (const target of [win, buddyWin]) {
    if (!target || target.isDestroyed()) continue;
    if (visible) target.showInactive();
    else target.hide();
  }
  if (visible) {
    if (!pauses.size) cursor.start();
    cursor.invalidate();
    if (announce) {
      win.webContents.send('pet:play', 'greet');
      win.webContents.send('pet:toast', '我回来啦~');
    }
  } else if (!pauses.size) {
    cursor.stop();
  }
  rebuildTrayMenu();
  sendSettingsSnapshot();
}

function togglePetHidden() {
  setPetVisible(petHidden);
}

function openChat(target) {
  if(travel?.active && target===win)travel.stop();
  if (!target || target.isDestroyed()) return;
  if (petHidden) setPetVisible(true, false);
  restorePet(target);
  target.webContents.send('pet:toggle-chat');
  target.show();
  target.focus();
}

function groupedCharacterSubmenu(activeId, onPick) {
  const chars = allCharacters();
  const byGame = new Map();
  for (const g of BUILTIN_GAMES) byGame.set(g.id, { label: g.nameZh, items: [] });
  for (const c of chars) {
    const key = byGame.has(c.gameId) ? c.gameId : 'custom';
    if (!byGame.has(key)) byGame.set(key, { label: '自定义角色包', items: [] });
    byGame.get(key).items.push(c);
  }
  return [...byGame.values()]
    .filter((group) => group.items.length > 0)
    .map((group) => ({
      label: `${group.label} (${group.items.length})`,
      submenu: group.items.map((c) => ({
        label: c.name,
        type: 'radio',
        checked: activeId === c.id,
        click: () => onPick(c.id),
      })),
    }));
}

function petMenu(target, basket) {
  const pet = petFor(target);
  const buddy = target === buddyWin;
  return [
    { label: '和我聊天', click: () => openChat(target) },
    {
      label: '菜圃投喂',
      submenu: [
        ...(basket?.items || []).map(({ name, count }, i) => ({
          label: name + ' × ' + count, enabled: count > 0, click: () => feedFromPet(target, i),
        })),
        { label: basket?.ready ? '可收获 ' + basket.ready + ' 块，前往菜圃' : '打开菜圃…', click: () => openSettingsWindow('garden') },
      ],
    },
    { label: pet.dock ? '回到桌面' : '靠边探头', visible: state.edgeSnap, click: () => (pet.dock ? restorePet(target) : snapNearest(target)) },
    {
      label: '互动',
      submenu: [['snack', '喂点心'], ['cuddle', '贴一贴'], ['cheer', '打气'], ['starry', '星星眼'], ['doze', '打个盹']].map(
        ([clip, label]) => ({ label, click: () => target.webContents.send('pet:play', clip) }),
      ),
    },
    {
      label: '切换角色',
      submenu: groupedCharacterSubmenu(pet.character, (id) => (buddy ? applySettingsUpdate({ buddyCharacter: id }) : setCharacter(id))),
    },
    { type: 'separator' },
    { label: '桌宠便签…', click: () => openSettingsWindow('notes') },
    { label: '游戏库…', click: () => openSettingsWindow('games') },
    { label: '效率工具…', click: () => openSettingsWindow('tools') },
    { label: '社区签到…', click: () => openSettingsWindow('community') },
    { label: '控制中心…', click: () => openSettingsWindow('home') },
    { label: '更多选项', submenu: buildMenuTemplate() },
    { label: '隐藏桌宠', click: togglePetHidden },
    { label: '退出', click: () => app.quit() },
  ];
}

function buildMenuTemplate() {
  const loginSettings = process.platform === 'win32' || process.platform === 'darwin'
    ? app.getLoginItemSettings(loginOptions)
    : { openAtLogin: false };
  const chars = allCharacters();
  const pomoActive = focusPaused || pomodoroEndsAt > Date.now();
  return [
    { label: `黑海岸终端 · v${appVersion()}`, enabled: false },
    { label: '陪伴主页…', click: () => openSettingsWindow('home') },
    { label: '桌宠便签…', click: () => openSettingsWindow('notes') },
    { label: '游戏库…', click: () => openSettingsWindow('games') },
    { label: '效率工具…', click: () => openSettingsWindow('tools') },
    { label: '潮间小站 · 待办与小憩…', click: () => openSettingsWindow('haven') },
    { label: '潮汐群岛…', click: () => openSettingsWindow('map') },
    { label: '社区签到…', click: () => openSettingsWindow('community') },
    { label: '账号切换…', click: () => openSettingsWindow('accounts') },
    { label: '视频下载…', click: () => openSettingsWindow('videos') },
    { label: 'GitHub 仓库与更新…', click: () => openSettingsWindow('github') },
    { label: '播放 / 暂停配乐', click: () => musicCommand('toggle') },
    { type: 'separator' },
    {
      label: `切换角色 (${chars.length})`,
      submenu: [
        ...groupedCharacterSubmenu(state.character, (id) => setCharacter(id, true)),
        { type: 'separator' },
        { label: '🎨 打开本地离线角色工坊', click: () => openLocalWorkshopWindow() },
        { label: '📂 导入自定义角色包 (.json)...', click: () => promptImportPackDialog() },
        { label: '📁 打开自定义角色包目录', click: () => shell.openPath(customPacksDir()) },
      ],
    },
    {
      label: '👯 双宠同屏搭档',
      submenu: [
        {
          label: state.buddy?.enabled ? '关闭同屏副宠' : '召唤同屏副宠',
          type: 'checkbox',
          checked: Boolean(state.buddy?.enabled),
          click: () => { spawnOrCloseBuddyWindow(!state.buddy?.enabled); rebuildTrayMenu(); },
        },
        { type: 'separator' },
        ...groupedCharacterSubmenu(state.buddy?.character, (id) => {
          state.buddy = Object.assign({ enabled: false, character: DEFAULT_BUDDY_ID, size: 200 }, state.buddy, { character: id });
          saveSettings();
          pushBuddyState();
          rebuildTrayMenu();
        }),
      ],
    },
    {
      label: focusPaused ? '专注番茄钟 (已暂停)' : pomoActive ? '⏱️ 专注番茄钟 (进行中)' : '⏱️ 专注番茄钟',
      submenu: [
        { label: '同行手记…', click: () => openSettingsWindow('journal') },
        ...(pomoActive?[{label:focusPaused?'继续专注':'暂停专注',click:()=>switchFocus(focusPaused?'resume':'pause')}]:[
          {label:'开启 25 分钟专注',click:()=>startPomodoro(25)},
          {label:'开启 45 分钟深度专注',click:()=>startPomodoro(45)}
        ]),
        ...(pomoActive ? [{ label: '停止专注计时', click: () => startPomodoro(0) }] : []),
      ],
    },
    {
      label: '桌宠尺寸 (Alt + 滚轮)',
      submenu: SIZE_PRESETS.map((p) => ({
        label: p.label,
        type: 'radio',
        checked: Math.abs(state.size - p.size) < 12,
        click: () => setPetSize(p.size),
      })),
    },
    ...(process.platform === 'win32' ? [
      { label: '指针伙伴', type: 'checkbox', checked: state.cursorCat,
        click: item => applySettingsUpdate({ cursorCat: item.checked }) },
      { label: '按键计数器', type: 'checkbox', checked: state.inputCounter,
        click: item => applySettingsUpdate({ inputCounter: item.checked }) },
    ] : []),
    {
      label: activeShortcuts.ghost?'锁定鼠标全穿透 (Ctrl+Shift+M)':'锁定鼠标全穿透',
      type: 'checkbox',
      checked: isGhost(),
      click: () => toggleLockedClickThrough(),
    },
    {
      label: (petHidden?'显示桌宠':'隐藏桌宠')+(activeShortcuts.hide?' (Ctrl+Shift+H)':''),
      click: () => togglePetHidden(),
    },
    {
      label: '重新加载桌宠画面',
      click: () => {
        if (win && !win.isDestroyed()) win.webContents.reload();
        if (buddyWin && !buddyWin.isDestroyed()) buddyWin.webContents.reload();
      },
    },
    ...(process.platform === 'win32' || process.platform === 'darwin'
      ? [{
          label: '开机自动启动',
          type: 'checkbox',
          checked: Boolean(loginSettings.openAtLogin),
          click: (item) => { app.setLoginItemSettings({ ...loginOptions, openAtLogin: item.checked }); rebuildTrayMenu(); },
        }]
      : []),
    { type: 'separator' },
    { label: '退出桌宠', click: () => app.quit() },
  ];
}

function rebuildTrayMenu() {
  if (!tray) return;
  const charMeta = allCharacters().find((c) => c.id === state.character) || BUILTIN_CHARACTERS[0];
  tray.setToolTip(`黑海岸终端 · ${charMeta?.name || ''}${isGhost() ? ' [全穿透]' : ''}`);
  if(trayPanel)trayPanel.refresh();
  else tray.setContextMenu(Menu.buildFromTemplate(buildMenuTemplate()));
}

const cursor = createCursorRouter({
  trackPointer: cursorCat.track,
  position: () => screen.getCursorScreenPoint(),
  sendCursor: (target, data) => target.webContents.send('pet:cursor', data),
  ignoreMouse: (target, value) => target.setIgnoreMouseEvents(value, { forward: true }),
  follow: () => state.followCursor,
  locked: isGhost,
  activity: (now) => { lastActivityAt = now; },
});

const recoveries = new WeakMap();

function attachSession(target) {
  cursor.attach(target);
  const contents = target.webContents;
  const chat = createChat({
    dispatch: (cmd) => {
      if (!target.isDestroyed() && !contents.isDestroyed() && !contents.isCrashed()) dispatchBridgeCommand(cmd, target);
    },
    loadHistory: loadCharChatHistory,
    saveHistory: saveCharChatHistory,
  });
  chats.set(target, chat);
  const reset = () => {
    chat.cancel();
    cursor.reset(target);
    if (dragTarget === target) finishDrag();
  };
  const recovery = createRecovery({
    reset,
    reload: () => { if (!target.isDestroyed()) contents.reload(); },
    exhausted: () => tray?.displayBalloon({
      title: '桌宠画面未能恢复',
      content: '一分钟内已重试三次，请从托盘菜单重新加载画面。',
    }),
  });
  recoveries.set(target, recovery);
  target.once('closed', () => {
    recovery.dispose();
    chat.cancel();
    if (dragTarget === target) finishDrag();
  });
  contents.on('did-start-loading', reset);
  contents.on('render-process-gone', recovery.fail);
}

ipcMain.on('pet:graphics-lost', (ev) => {
  recoveries.get(BrowserWindow.fromWebContents(ev.sender))?.fail();
});

function syncGhostMode() {
  if (isGhost() && dragTarget) finishDrag();
  cursor.invalidate();
}

function moveDrag(pt) {
  const target = dragTarget;
  const pet = petFor(target);
  const drag = dragOffset;
  if (!drag.moved && Math.hypot(pt.x - drag.start.x, pt.y - drag.start.y) <= 5) return;
  drag.moved = true;
  const span = winSpanFor(pet.size);
  if (pet.dock && drag.dock) {
    const next = slideDock(drag.dock, drag.area, drag.start, pt);
    if (next) {
      if (pet.dock.ratio === next.ratio) return;
      const old = dockLayout(pet.dock, drag.area, span, pet.size);
      const pos = dockLayout(next, drag.area, span, pet.size);
      pet.dock = next;
      if (pet.x !== pos.x || pet.y !== pos.y) {
        pet.x = pos.x;
        pet.y = pos.y;
        movePet(target, pos.x, pos.y, drag.scale);
      }
      if (old.peek.along !== pos.peek.along) sendPetState(target);
      return;
    }
    drag.dx = drag.dy = span / 2;
    placePet(target, null, { x: Math.round(pt.x - drag.dx), y: Math.round(pt.y - drag.dy) });
  }
  const nx = Math.round(pt.x - drag.dx);
  const ny = Math.round(pt.y - drag.dy);
  if (nx === pet.x && ny === pet.y) return;
  pet.x = nx;
  pet.y = ny;
  const scale = screen.getDisplayNearestPoint(pt).scaleFactor;
  movePet(target, nx, ny, scale === drag.scale ? scale : undefined);
  drag.scale = scale;
}

function startHighFpsDragLoop() {
  clearInterval(dragTimer);
  dragTimer = setInterval(() => {
    if (!dragTarget || dragTarget.isDestroyed()) return finishDrag();
    moveDrag(screen.getCursorScreenPoint());
  }, 4);
}

function createPetWindow(pos, span, isBuddy) {
  const appIconPath = path.join(__dirname, '../vendor/app-icon.png');
  const target = new BrowserWindow({
    x: pos.x,
    y: pos.y,
    width: span,
    height: span,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    thickFrame: false,
    roundedCorners: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  target.setAlwaysOnTop(true, 'screen-saver');
  if (!isBuddy) target.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  target.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  target.webContents.on('will-navigate', (ev, url) => {
    if (!isStrictlyLocalPetUrl(url)) ev.preventDefault();
  });
  stripWin11DwmBorder(target);
  target.on('focus', () => stripWin11DwmBorder(target));
  attachSession(target);
  return target;
}

function createWindow() {
  scanCustomCharacters();
  state = settings.load(allCharacters());
  initCommunity();
  const span = winSpanFor(state.size);
  const pos = currentDock(state) || (
    state.x != null && state.y != null
      ? clampToVisibleDisplays(state.x, state.y, span)
      : defaultCornerPosition(span)
  );
  state.x = pos.x;
  state.y = pos.y;

  win = createPetWindow(pos, span, false);
  win.once('closed', () => {
    cursorCat.close();
    inputCounts.enable(false);
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('did-finish-load', () => {
    pushStateToRenderer();
    syncAudio(win);
    musicCommand('status');
    if (state.grooveBpm > 0) dispatchBridgeCommand({ groove: state.grooveBpm });
    if (!state.dock) win.webContents.send('pet:play', 'greet');
    restorePomodoro();
    maybeRunScheduledCommunity({ isStartup: true });
  });
}

function setPowerPause(reason, paused) {
  const wasPaused = pauses.size > 0;
  if (paused) pauses.add(reason);
  else pauses.delete(reason);
  if (wasPaused === (pauses.size > 0)) return;
  haven?.pause(pauses.size>0);
  reportGames.pause(pauses.size>0);
  appUsage.pause(pauses.size>0);
  publishRenderPause();
  if (pauses.size) {
    travel?.stop();life?.pause();
    connectionTest?.cancel();
    if (dragTarget) finishDrag();
    cursor.stop();
    gameWatch.stop();
    reportGames.set('external', false);
    clearInterval(companionTimer);
    clearInterval(perchTimer);
    clearInterval(pomodoroTickTimer);
    settings.flush();
    for (const target of [win, buddyWin]) chats.get(target)?.cancel();
  } else {
    lastActivityAt = Date.now();
    if (!petHidden) cursor.start();
    startGameWatch();
    startWindowPerchLoop();
    startCompanionLoop();
    maybeRunScheduledCommunity({ isStartup: false });
    if (pomodoroEndsAt) {
      tickPomodoro();
      if (pomodoroEndsAt) pomodoroTickTimer = setInterval(tickPomodoro, 1000);
    }
  }
  pushStateToRenderer();
}

function trayStatus(){
  const meta=allCharacters().find(c=>c.id===state.character);
  const view=haven?.act('view');
  const task=view?.tasks.slice().sort((a,b)=>(a.at||Infinity)-(b.at||Infinity))[0];
  const nextTask=task?{id:task.id,title:task.title,overdue:task.at>0&&task.at<=view.now}:null;
  return {
    accounts:accountCenter.recent(),
    id:state.character, version:packVersions.get(state.character)||0, name:meta?.name||state.character,
    size:state.size,hidden:petHidden,ghost:isGhost(),playing:trayMusicOn,song:traySong,
    nextTask,water:view?.counts.water??0,
    hideKey:activeShortcuts.hide||'',ghostKey:activeShortcuts.ghost||'',
    end:pomodoroEndsAt,left:focusPaused?pauseLeft:0
  };
}
async function trayPortrait(){
  const {flat,face}=JSON.parse(await readPack(state.character)).layers;
  return [flat,face].find(isImage)||null;
}
function switchFocus(op){
  const valid=(op==='resume'&&focusPaused)||(op==='pause'&&pomodoroEndsAt>Date.now());
  if(!valid)return {error:'专注状态已更新'};
  const v=book(state.character,op);
  mirrorClock(v,true);
  notifyBook('clock');
  return v;
}
function quickAction(op){
  const finish=/^haven-finish\/([1-9]\d{0,15})$/.exec(op);
  if(finish||op==='haven-water'){
    if(!haven)return '小站正在准备中';
    try{
      if(finish){haven.act('finish',{id:Number(finish[1])});return '待办已完成 · 可在小站恢复'}
      const view=haven.act('log',{kind:'water'});
      return '已记下 · 今天喝了 '+view.counts.water+' 杯水';
    }catch(err){return err.message}
  }
  if(/^account\/[a-f0-9-]{36}$/.test(op))return accountCenter.quick(op.slice(8));
  if(['home','games','notes','map','community','appearance','garden','accounts','videos','roster','journal','journal-focus','haven','github'].includes(op)){openSettingsWindow(op);return}
  if(['size160','size220','size290','size360'].includes(op)){setPetSize(Number(op.slice(4)));sendSettingsSnapshot();return}
  if(['start15','start25','start45'].includes(op))return startPomodoro(Number(op.slice(5))).error;
  switch(op){
    case 'pause':case 'resume':return switchFocus(op).error;
    case 'end':return startPomodoro(0).error;
    case 'display':togglePetHidden();return;
    case 'ghost':toggleLockedClickThrough();sendSettingsSnapshot();return;
    case 'chat':openChat(win);return;
    case 'music-next':musicCommand('next');return;
    case 'music':musicCommand('toggle');return;
    case 'next':case 'prev':{
      const list=allCharacters(),i=list.findIndex(c=>c.id===state.character);
      if(!list.length)return '没有可用的角色';
      const next=list[(i+(op==='next'?1:-1)+list.length)%list.length];
      const problem=missingPack(next.id);
      if(problem)return problem;
      setCharacter(next.id,false);return;
    }
    case 'quit':app.quit();return;
    default:return '此操作不可用';
  }
}
function createTray() {
  const iconPath=path.join(__dirname,'../vendor/tide-tray.png');
  const png=nativeImage.createFromPath(iconPath);
  const icon=png.isEmpty()?nativeImage.createFromPath(path.join(__dirname,'../vendor/tray-icon.png')):png;
  tray=new Tray(icon);
  if(process.platform==='win32'){
    trayPanel=require('./tide-tray.cjs').createPanel({tray,read:trayStatus,perform:quickAction,portrait:trayPortrait,nativeItems:buildMenuTemplate});
  }
  rebuildTrayMenu();
  tray.on('click', () => {
    trayPanel?.hide();
    if (!win || win.isDestroyed()) return;
    if (petHidden) return setPetVisible(true);
    win.webContents.send('pet:play', 'happy');
  });
  tray.on('double-click', () => {trayPanel?.hide();openSettingsWindow('home')});
}

if (gotLock) app.whenReady().then(() => {
  installPureLocalNetworkGuard();
  powerMonitor.on('lock-screen', () => setPowerPause('lock', true));
  powerMonitor.on('unlock-screen', () => setPowerPause('lock', false));
  powerMonitor.on('suspend', () => setPowerPause('sleep', true));
  powerMonitor.on('resume', () => setPowerPause('sleep', false));
  createWindow();
  void updater.start();
  if (installedBuild) {
    try {
      const link = path.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs','黑海岸终端.lnk');
      if (fs.existsSync(link)) shell.writeShortcutLink(link, 'update', {target: process.execPath, appUserModelId:'Hyna.BlackShoresTerminal'});
    } catch {}
  }
  startHaven();
  startLife();
  startDesktopTools();
  for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(event, refreshDisplays);
  createTray();
  cursor.start();
  startCompanionLoop();
  startBridgeServer();
  startGameWatch();
  startWindowPerchLoop();
  if (state.buddy?.enabled) spawnOrCloseBuddyWindow(true);

  if(!globalShortcut.register('CommandOrControl+Shift+M', () => {toggleLockedClickThrough();sendSettingsSnapshot()}))activeShortcuts.ghost='';
  globalShortcut.register('CommandOrControl+Shift+K', () => {
    const chars = allCharacters();
    const idx = chars.findIndex((c) => c.id === state.character);
    setCharacter(chars[(idx + 1) % chars.length].id, true);
  });
  if(!globalShortcut.register('CommandOrControl+Shift+H', () => togglePetHidden()))activeShortcuts.hide='';
  let chatHotkeyOk = false;
  try { chatHotkeyOk = globalShortcut.register('CommandOrControl+Shift+C', () => openChat(win)); } catch {}
  activeShortcuts.chat = chatHotkeyOk ? 'Ctrl+Shift+C' : '未注册，请用右键菜单';
  sendSettingsSnapshot();
  if (!process.argv.includes('--autostart')) {
    if (state.onboardedVersion !== appVersion()) {
      state.onboardedVersion = appVersion();
      saveSettings();
      settings.flush();
      openSettingsWindow('home');
    } else {
      win.webContents.once('did-finish-load', () => {
        if (petHidden || pauses.size || !win || win.isDestroyed()) return;
        const hour = new Date().getHours();
        const hello = hour < 5 ? '夜深了，记得歇一歇。' : hour < 12 ? '早安，今天也一起出发吧。' :
          hour < 18 ? '午安，我来陪你一会儿。' : '晚上好，今天辛苦啦。';
        if (state.dock) win.webContents.send('pet:play', 'greet');
        win.webContents.send('pet:action-toast', {text:hello,actionLabel:'陪伴主页',tab:'home'});
      });
    }
  }
});

app.on('second-instance', () => {
  if (win && !win.isDestroyed()) {
    if (petHidden) setPetVisible(true, false);
    win.webContents.send('pet:play', 'cheer');
    win.webContents.send('pet:toast', '我已经在桌面上啦~');
  }
});

ipcMain.handle('pet:get-state', (ev) => rendererState(ev.sender === buddyWin?.webContents));

// Keep the control center's network policy closed. Only the three local cues
// are addressable, and a radio session already running on the pet takes priority.
ipcMain.handle('settings:opening-track', async (ev, edit) => {
  if (ev.sender !== settingsWin?.webContents || trayMusicOn ||
      !['cape', 'harbor', 'classic'].includes(edit)) return null;
  const bytes = await fs.promises.readFile(path.join(vendorDir, 'opening-' + edit + '.ogg'));
  if (trayMusicOn || ev.sender !== settingsWin?.webContents) return null;
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
});

function musicCommand(op, value) {
  if (!win || win.isDestroyed() || pauses.size) return;
  if (!['toggle','next','select','volume','seek','status','duck','dance'].includes(op)) return;
  win.webContents.send('music:command', op, Number.isFinite(value) ? value : undefined);
}
ipcMain.on('music:command', (ev, op, value) => {
  if (ev.sender === settingsWin?.webContents) musicCommand(op, value);
});
const SONG_NAMES=['潮汐未眠','寄往晴昼','末班渡轮','青柠汽水','桂雨入弦','流星接力','灯塔守夜人','雨停之前','石板巷舞会','像素潮汐','蓝丝绒席','沿海公路','盐与松木','霓虹潜航','午后三点','棱镜派对','红帆舞步','水下花园','远星驿站','霜落琴键','椰影小岛','极光眠海'];
ipcMain.on('music:state', (ev, state) => {
  if(ev.sender!==win?.webContents)return;
  const song=typeof state?.name==='string' && state.name ? state.name.slice(0,80) : SONG_NAMES[state?.index] || '海岸电台';
  if(Boolean(state?.playing)!==trayMusicOn||song!==traySong){
    traySong=song;trayMusicOn=Boolean(state?.playing);trayPanel?.refresh();
  }
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send('music:state', { ...state, name: song });
  }
});

let lastAmbientState = { waves: false, rain: false, chime: false, volume: 0.55 };
function ambientCommand(op, value) {
  if (win && !win.isDestroyed()) {
    win.webContents.send('ambient:command', op, value);
  }
}
ipcMain.on('ambient:command', (ev, op, value) => {
  if (ev.sender === settingsWin?.webContents || ev.sender === win?.webContents || ev.sender === buddyWin?.webContents) {
    ambientCommand(op, value);
  }
});
ipcMain.on('ambient:state', (ev, ambState) => {
  if (ev.sender === win?.webContents && ambState && typeof ambState === 'object') {
    lastAmbientState = ambState;
    if (settingsWin && !settingsWin.isDestroyed()) {
      settingsWin.webContents.send('ambient:state', ambState);
    }
  }
});
ipcMain.handle('retention:get', (ev) => {
  if (ev.sender !== settingsWin?.webContents && ev.sender !== win?.webContents && ev.sender !== buddyWin?.webContents) return null;
  return { retention: readRetentionDisk(), ambient: lastAmbientState };
});
ipcMain.handle('retention:save', (ev, payload) => {
  if (ev.sender !== settingsWin?.webContents) return false;
  const ok = writeRetentionDisk(payload);
  if (ok) {
    pushStateToRenderer();
    pushBuddyState();
  }
  return ok;
});

ipcMain.handle('settings:touch-audio', (ev, bytes) => {
  if (ev.sender !== settingsWin?.webContents) return false;
  saveTouchSound(resolveStorageRoot(), bytes);
  for (const target of [win,buddyWin]) {
    if (target && !target.isDestroyed()) target.webContents.send('pet:touch-audio-changed');
  }
  sendSettingsSnapshot();
  return true;
});

ipcMain.handle('pet:load-sfx', async (ev, cue) => {
  if (ev.sender !== settingsWin?.webContents && ev.sender !== win?.webContents && ev.sender !== buddyWin?.webContents) return null;
  if (cue === 'custom') return readTouchSound(resolveStorageRoot());
  const safePath = resolveAllowedSfxPath(path.join(__dirname, '../vendor'), cue);
  if (!safePath) return null;
  try {
    return await fs.promises.readFile(safePath);
  } catch {
    return null;
  }
});

async function readPack(id) {
  const custom = customCharacters.find((c) => c.id === id);
  if (custom) return fs.promises.readFile(path.join(customPacksDir(), custom.file), 'utf8');
  const safeId = BUILTIN_CHARACTERS.find((c) => c.id === id)?.id || DEFAULT_MAIN_ID;
  return builtinPacks.read(safeId);
}
ipcMain.handle('pet:load-pack', (_ev, id) => readPack(id));

// Only the active dossier needs a live avatar. Thumbnails use the flat portrait.
const isImage = src => typeof src === 'string' && /^data:image\/(png|webp|jpeg|svg\+xml);base64,/i.test(src);
ipcMain.handle('settings:portrait', async (ev, id) => {
  if (ev.sender !== settingsWin?.webContents || !allCharacters().some(c => c.id === id)) return null;
  try {
    const { flat, face } = JSON.parse(await readPack(id)).layers;
    return [flat, face].find(isImage) || null;
  } catch { return null; }
});

// Only a bundled resident ID may select a home mesh, never an arbitrary path.
ipcMain.handle('settings:home-mesh', async (ev, id) => {
  if (ev.sender !== settingsWin?.webContents || !BUILTIN_CHARACTERS.some(c => c.id === id)) return null;
  try {
    const bytes = await fs.promises.readFile(path.join(vendorDir, 'pier', 'residents', id + '.glb'));
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  } catch { return null; }
});

ipcMain.handle('settings:model', async (ev, id) => {
  if (ev.sender !== settingsWin?.webContents || !allCharacters().some(c => c.id === id)) return null;
  try {
    const { layers, rig } = JSON.parse(await readPack(id));
    const images = {};
    for (const key of ['backExtra', 'back', 'face', 'eyes', 'hair', 'frontExtra', 'ahoge', 'flat']) {
      if (isImage(layers[key])) images[key] = layers[key];
    }
    return { layers: images, rig };
  } catch { return null; }
});

// The main process chooses the recipient and re-reads stock at the moment of the click.
const CROP_REACTION_LINES = [
  ['清脆爽口的樱桃萝卜！咔嚓~ 精神百倍！', '樱桃萝卜甜甜的，谢谢投喂~ ✦'],
  ['暖洋洋的金穗麦香~ 感觉充满力量了！', '是金穗麦的味道！今天也要元气满满~'],
  ['哇，是软糯香甜的蜜糖南瓜！最喜欢这个了~ ♪', '蜜糖南瓜甜到心里啦，好幸福~ ✦'],
];

function feedPet(target, crop, expected) {
  if (!target || target.isDestroyed() || target.webContents.isDestroyed() || pauses.size) {
    return { error: '请先唤醒桌宠' };
  }
  const charId = petFor(target).character;
  if(typeof expected==='string'&&expected!==charId)return {error:'主宠已变更，请重新选择'};
  const result = book(charId, 'garden', { op: 'feed', crop });
  if (result.fed) {
    notifyBook('garden');
    creditDesktopRetentionEvent('interact', { charId });
    target.webContents.send('pet:play', 'snack', crop);
    const pool = CROP_REACTION_LINES[crop] || [result.crops[crop].name + '，好吃！'];
    const line = result.note || pool[Math.floor(Math.random() * pool.length)];
    target.webContents.send('pet:say', line);
  }
  return result;
}

function feedFromPet(target, crop) {
  if (!target || !chats.has(target) || target.isDestroyed() || isGhost() || dragTarget || pauses.size) return;
  try {
    const result = feedPet(target, crop);
    if (!result.fed) target.webContents.send('pet:toast', result.error || result.message);
    else if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send('settings:garden-changed');
  } catch {
    target.webContents.send('pet:toast', '无法读写菜圃存档');
  }
}

ipcMain.on('pet:feed-crop', (ev, crop) => feedFromPet(BrowserWindow.fromWebContents(ev.sender), crop));
ipcMain.handle('settings:garden', (ev, op, slot, crop) => {
  if (ev.sender !== settingsWin?.webContents) return null;
  if (op === 'feed') return feedPet(win, crop, slot);
  if (['master','signal'].includes(op) && !allCharacters().some(c=>c.id===slot)) return {error:'角色已移除'};
  const result=book(state.character,'garden',{op,slot,crop});
  if(result?.receipt||result?.effect==='harvest'||result?.changed)notifyBook('garden');
  if(result?.served && win && !win.isDestroyed() && !pauses.size){
    creditDesktopRetentionEvent('interact',{charId:state.character});
    win.webContents.send('pet:play','snack',{dish:crop});
    win.webContents.send('pet:say',result.note);
  }
  if(result?.changed) settingsWin.webContents.send('settings:garden-changed');
  return result;
});
ipcMain.handle('pet:journal', async (ev,op,a={},expected) => {
  const target=BrowserWindow.fromWebContents(ev.sender);
  const panel=!!target && target===settingsWin;
  if(!target || (!panel && target!==win && target!==buddyWin)) return {error:'窗口已关闭'};
  if(!panel && !['read','touch','visit'].includes(op)) return {error:'请从主页操作'};
  const owner=panel?state.character:petFor(target).character;
  if(expected && expected!==owner)return {error:'角色已更换，请重试'};
  try{
    if(['export','pick','card'].includes(op)){
      return await documentAction(dialog,target,op,op==='export'?book(owner,'export'):a.data);
    }
    if(!['visit','read','prefs','touch','mood','erase','start','pause','stop','resume','import','undo'].includes(op))throw Error();
    const v=book(owner,op,a);
    if(!v.id)throw Error('无法读取同行手记');
    mirrorClock(v);
    if (op === 'touch') {
      creditDesktopRetentionEvent('interact', { charId: owner });
    }
    if((op!=='read' && op!=='visit')||v.completed)notifyBook(op);
    if(op==='import'||op==='undo')settingsWin?.webContents.send('settings:garden-changed');
    return v;
  } catch(err) { return {error: /^[一-鿿]/.test(err.message)?err.message:'读写失败，原进度已保留'}; }
});

ipcMain.handle('settings:save-section', async ev => {
  if (ev.sender !== settingsWin?.webContents) return false;
  const image = await ev.sender.capturePage();
  const result = await dialog.showSaveDialog(settingsWin, {
    title: '保存剖面', defaultPath: '黑海岸终端-剖面制图.png', filters: [{ name: 'PNG', extensions: ['png'] }],
  });
  if (result.canceled || !result.filePath) return false;
  await fs.promises.writeFile(result.filePath, image.toPNG());
  return true;
});

ipcMain.handle('pet:import-pack-json', async (_e, { fileName, rawJson }) => importCustomPackContent(fileName, rawJson));
ipcMain.handle('pet:chat-ask', (ev, msg) => askPetLLM(BrowserWindow.fromWebContents(ev.sender), msg));

ipcMain.handle('pet:import-chara-card', async (ev, fileName, base64Bytes) => {
  try {
    const card = parseSillyTavernCard(Buffer.from(base64Bytes, 'base64'), fileName);
    const target = BrowserWindow.fromWebContents(ev.sender);
    if (!target || !chats.has(target)) return { ok: false, cancelled: true };
    const charId = rendererState(target === buddyWin).character;
    state.customPersonas = state.customPersonas || {};
    state.customPersonas[charId] = card;
    pushStateToRenderer();
    saveSettings();
    dispatchBridgeCommand({ emotion: card.greeting ? 'happy' : 'cheer', text: card.greeting || `已载入「${card.name}」人设卡！` }, target);
    return { ok: true, name: card.name };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.on('pet:chat-closed', (ev) => {
  const target = BrowserWindow.fromWebContents(ev.sender);
  chats.get(target)?.cancel();
  target?.blur();
});
ipcMain.on('pet:chat-clear', (ev) => {
  chats.get(BrowserWindow.fromWebContents(ev.sender))?.reset?.();
});
ipcMain.on('pet:open-settings', (_ev, page) => openSettingsWindow(page));

// Control Center IPC
const github = require('./github.cjs').createGithub(shell,appVersion);
const updater = require('./release-update.cjs').createUpdater({
  version: appVersion(), folder: path.join(app.getPath('userData'),'updates'),
  installed: installedBuild, enabled: () => state?.autoUpdate === true,
  send: data => {
    if (settingsWin && !settingsWin.isDestroyed() && !settingsWin.webContents.isDestroyed())
      settingsWin.webContents.send('settings:update-progress', data);
  },
  notify: version => notifyDesktopOrTray('黑海岸终端 · 更新已就绪',
    'v'+version+' 已校验，将在退出后安装。', {actionLabel:'查看更新',tab:'github'}),
  quit: () => setImmediate(() => app.quit()),
});
ipcMain.handle('settings:github',(ev,op,payload)=>{
  if(!settingsWin||settingsWin.isDestroyed()||ev.sender!==settingsWin.webContents||
     ev.senderFrame!==settingsWin.webContents.mainFrame)return {ok:false};
  if (['download','cancel','install','update-state'].includes(op)) return updater.handle(op);
  return github(op,payload);
});
ipcMain.handle('settings:get', (ev) => (ev.sender === settingsWin?.webContents ? buildSettingsSnapshot() : null));
ipcMain.handle('settings:tools',async(ev,kind,op,payload)=>{
  if(ev.sender!==settingsWin?.webContents||ev.senderFrame!==ev.sender.mainFrame||
     !desktopTools||!Object.hasOwn(desktopTools,kind))return {error:'请从控制中心打开效率工具'};
  try{return await desktopTools[kind].invoke(op,payload||{})}
  catch(e){return {error:String(e.message||e)}}
});
const arcadeFiles = require('./arcade-files.cjs').createArcadeFiles({ directory: resolveStorageRoot, dialog });
ipcMain.handle('settings:arcade-files', async (ev, op, payload) => {
  if (ev.sender !== settingsWin?.webContents || ev.senderFrame !== ev.sender.mainFrame) return { error:'请从控制中心操作存档' };
  try { return await arcadeFiles(op, payload, settingsWin); }
  catch (error) {
    const messages = { ENOENT:'找不到存档或同步目录，请检查云盘是否在线', EACCES:'存档目录不可读写', EPERM:'请检查存档文件权限', ENOSPC:'存档目录空间不足', EBUSY:'文件正在同步，请稍后重试' };
    return { error:messages[error.code] || String(error.message || error) };
  }
});
ipcMain.on('settings:flush-arcade-storage', ev => {
  if (ev.sender === settingsWin?.webContents && ev.senderFrame === ev.sender.mainFrame) {
    ev.sender.session.flushStorageData();
  }
});
ipcMain.on('settings:close', (ev) => {
  const target = BrowserWindow.fromWebContents(ev.sender);
  if (target && target === settingsWin) target.close();
});
ipcMain.handle('settings:update', (ev, patch) => {
  if (ev.sender !== settingsWin?.webContents) return { ok: false };
  try { return applySettingsUpdate(patch); } catch (error) { return { ok: false, error: String(error?.message || error) }; }
});
ipcMain.handle('settings:action', async (ev, action, payload) => {
  if (ev.sender !== settingsWin?.webContents) return { ok: false };
  try { return await handleSettingsAction(action, payload); } catch (error) { return { ok: false, error: String(error?.message || error) }; }
});
async function invokeCommunityIpc(ev, action, payload) {
  if (ev.sender !== settingsWin?.webContents) return { ok: false };
  try {
    const result = await initCommunity().handle(action, payload);
    try { checkinCalendar.manual(action, result); }
    catch { console.warn('[community] 无法保存签到日历'); }
    return result;
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}

ipcMain.handle('community:calendar', (ev, config) => {
  if (ev.sender !== settingsWin?.webContents || ev.senderFrame !== ev.sender.mainFrame) return { ok: false };
  try {
    initCommunity();
    if (config !== undefined) {
      checkinCalendar.configure(config);
      state.autoRunCommunityOnStart = config.mode === 'startup';
      saveSettings();
      maybeRunScheduledCommunity();
    }
    return { ok: true, ...checkinCalendar.summary() };
  } catch (err) { return { ok: false, error: err.message || '无法读取签到日历' }; }
});
ipcMain.handle('settings:community-action', invokeCommunityIpc);
ipcMain.handle('community:get-snapshot', (ev) => invokeCommunityIpc(ev, 'getSnapshot'));
ipcMain.handle('community:list-accounts', (ev, adapterId) => invokeCommunityIpc(ev, 'listAccounts', { adapterId }));
ipcMain.handle('community:add-account', (ev, payload) => invokeCommunityIpc(ev, 'addAccount', payload));
ipcMain.handle('community:remove-account', (ev, accountId) => invokeCommunityIpc(ev, 'removeAccount', { accountId }));
ipcMain.handle('community:open-auth', (ev, payload) => invokeCommunityIpc(ev, 'openAuth', payload));
ipcMain.handle('community:open-human-verify', (ev, payload) => invokeCommunityIpc(ev, 'openHumanVerify', payload));
ipcMain.handle('community:run-account', (ev, payload) => invokeCommunityIpc(ev, 'runAccount', payload));
ipcMain.handle('community:run-all', (ev, payload) => invokeCommunityIpc(ev, 'runAll', payload));
ipcMain.handle('community:resume-after-human-verify', (ev, payload) =>
  invokeCommunityIpc(ev, 'resumeAfterHumanVerify', payload),
);
ipcMain.handle('community:refresh-daily-notes', (ev, accountId) =>
  invokeCommunityIpc(ev, 'refreshDailyNotes', { accountId }),
);
ipcMain.handle('community:save-manual-note', (ev, payload) => invokeCommunityIpc(ev, 'saveManualNote', payload));
ipcMain.handle('community:remove-daily-note', (ev, payload) => invokeCommunityIpc(ev, 'removeDailyNote', payload));
ipcMain.handle('community:get-pet-notification-state', (ev) => invokeCommunityIpc(ev, 'getPetNotificationState'));
ipcMain.handle('settings:test-llm', async (ev, config) => {
  if (ev.sender !== settingsWin?.webContents) return { ok: false };
  try { return await testConnection(config); } catch (error) { return { ok: false, error: String(error?.message || error) }; }
});

ipcMain.on('pet:hit', (ev, zones) => cursor.setZones(BrowserWindow.fromWebContents(ev.sender), zones));
ipcMain.on('pet:alpha-mask', (ev, data) => cursor.setMask(BrowserWindow.fromWebContents(ev.sender), data));
ipcMain.on('pet:mask-rect', (ev, rect) => cursor.moveMask(BrowserWindow.fromWebContents(ev.sender), rect));
ipcMain.on('pet:dial-action', (ev, action) => {
  const target = BrowserWindow.fromWebContents(ev.sender);
  if (!target || !chats.has(target) || isGhost() || pauses.size || dragTarget) return;
  if (action === 'chat') openChat(target);
  if (action === 'dock' && state.edgeSnap) snapNearest(target);
  if (action === 'pomo25') {
    if(focusPaused)switchFocus('resume');
    else if(pomodoroEndsAt>Date.now())switchFocus('pause');
    else startPomodoro(25);
  }
  if (action === 'ambient-waves') ambientCommand('toggle', 'waves');
});

ipcMain.on('pet:context-menu', (ev, native) => {
  const target = BrowserWindow.fromWebContents(ev.sender);
  if (!target || !chats.has(target) || isGhost() || pauses.size || dragTarget) return;
  const b = target.getBounds();
  const a = screen.getDisplayMatching(b).workArea;
  let basket = null;
  try { basket = readBasket(resolveStorageRoot()); } catch { /* A damaged save must not block the menu. */ }
  const left = Math.max(0, a.x - b.x), top = Math.max(0, a.y - b.y);
  const right = Math.max(0, b.x + b.width - a.x - a.width);
  const bottom = Math.max(0, b.y + b.height - a.y - a.height);
  const room = Math.min(b.width - left - right, b.height - top - bottom);
  if (!native && !petFor(target).dock && room >= Math.max(213, .53 * Math.min(b.width,b.height))) {
    const shiftX = left - right, shiftY = top - bottom;
    target.focus();
    target.webContents.send('pet:show-dial', state.edgeSnap, basket, { dx: shiftX, dy: shiftY, room, clock: focusPaused?'paused':pomodoroEndsAt>Date.now()?'running':'idle' });
    return;
  }
  rebuildTrayMenu();
  const menu = Menu.buildFromTemplate(petMenu(target, basket));
  menu.popup({ window: target });
});
ipcMain.on('pet:resize-step', (ev, delta) => {
  const target = BrowserWindow.fromWebContents(ev.sender);
  if (target === buddyWin) setBuddySize(state.buddy.size + delta * 18);
  else setPetSize(state.size + delta * 18);
});
ipcMain.on('pet:cycle-char', (ev, delta) => {
  const chars = allCharacters();
  const isBuddy = ev.sender === buddyWin?.webContents;
  const curId = isBuddy ? state.buddy.character : state.character;
  const idx = Math.max(0, chars.findIndex((c) => c.id === curId));
  const next = chars[(idx + (delta < 0 ? -1 : 1) + chars.length) % chars.length];
  if (isBuddy) applySettingsUpdate({ buddyCharacter: next.id });
  else setCharacter(next.id, true);
});
ipcMain.on('pet:drag-start', (ev, pt) => {
  const target = BrowserWindow.fromWebContents(ev.sender);
  if (!target || target.isDestroyed() || isGhost() || dragTarget) return;
  const start = screen.getCursorScreenPoint();
  const pet = petFor(target);
  const b = target.getBounds();
  cursorCat.cancelShow();
  dragTarget = target;
  dragOffset = {
    dx: pt.x ?? b.width / 2,
    dy: pt.y ?? b.height / 2,
    start,
    moved: false,
    dock: pet.dock ? { ...pet.dock } : null,
    area: screen.getDisplayNearestPoint(start).workArea,
    scale: screen.getDisplayNearestPoint(start).scaleFactor,
  };
  startHighFpsDragLoop();
});

function finishDrag(action = 'cancel') {
  clearInterval(dragTimer);
  dragTimer = null;
  const target = dragTarget;
  const drag = dragOffset;
  dragTarget = null;
  dragOffset = null;
  if (!target || target.isDestroyed()) return;
  const pet = petFor(target);
  if (action === 'tap' && pet.dock) {
    restorePet(target);
    return;
  }
  if (action === 'drag' && drag?.moved) {
    if (state.edgeSnap && !pet.dock) {
      const b = target.getBounds();
      const center = { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
      const docked = dockAt(screen.getDisplayNearestPoint(center), center, center, pet.size);
      if (docked) {
        placePet(target, docked);
        return;
      }
    }
    saveSettings();
    target.webContents.send('pet:play', 'land');
    checkBuddyProximity(false);
  }
}

ipcMain.on('pet:drag-stop', (_ev, action) => finishDrag(action));

// Tear down the overlay before Electron closes individual windows. An orderly
// shutdown should never be mistaken for a renderer crash or reset the switch.
let videoQuitDone = false;
app.on('before-quit', (event) => {
  closeDesktopTools();
  gameWatch.stop();
  reportGames.set('external',false);
  reportGames.pause(true);
  appUsage.enable(false);
  travel?.stop();life?.close();haven?.close();
  if (app.isReady()) session.defaultSession.flushStorageData();
  cursorCat.close();
  inputCounts.enable(false);
  if (!videoQuitDone) {
    event.preventDefault();
    videoQuitDone = true;
    Promise.allSettled([updater.shutdown(), Promise.race([
      videoDownloader.shutdown().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ])]).finally(() => {
      app.quit();
    });
  }
});

app.on('will-quit', () => {
  clearInterval(dragTimer);
  clearInterval(companionTimer);
  clearInterval(perchTimer);
  clearInterval(pomodoroTickTimer);
  cursor.stop();
  gameWatch.stop();
  stopBridgeServer();
  stopWorkshopServer();
  globalShortcut.unregisterAll();
  settings.flush();
});
