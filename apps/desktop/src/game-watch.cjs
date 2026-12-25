'use strict';

const { execFile } = require('node:child_process');
const GAMES = new Set([
  'client-win64-shipping.exe', // 鸣潮
  'yuanshen.exe',              // 原神 (国服)
  'genshinimpact.exe',         // 原神 (国际服)
  'starrail.exe',              // 崩坏：星穹铁道
  'zenlesszonezero.exe',       // 绝区零
  'endfield.exe',              // 明日方舟：终末地
  'nte.exe',                   // 异环
  'htclient.exe',              // 异环客户端
]);

// Detect supported game processes AND genuine external fullscreen D3D/video/presentation states via Win32.
function createGameProbe() {
  const koffi = require('koffi');
  const kernel = koffi.load('kernel32.dll');
  let checkFullscreen = null;
  try {
    const shell32 = koffi.load('shell32.dll');
    const user32 = koffi.load('user32.dll');
    const queryNotif = shell32.func('int __stdcall SHQueryUserNotificationState(_Out_ int *pquns)');
    const getFg = user32.func('intptr_t __stdcall GetForegroundWindow()');
    const getPid = user32.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t hWnd, _Out_ uint32_t *lpdwProcessId)');
    checkFullscreen = () => {
      const stateOut = [0];
      if (queryNotif(stateOut) !== 0) return false;
      const quns = stateOut[0];
      // 2 = QUNS_BUSY (fullscreen app/video), 3 = QUNS_RUNNING_D3D_FULL_SCREEN, 4 = QUNS_PRESENTATION_MODE
      if (quns !== 2 && quns !== 3 && quns !== 4) return false;
      const fg = getFg();
      if (!fg) return false;
      const pidOut = [0];
      getPid(fg, pidOut);
      return pidOut[0] !== 0 && pidOut[0] !== process.pid;
    };
  } catch {
    checkFullscreen = null;
  }

  const entry = koffi.struct({
    dwSize: 'uint32_t', cntUsage: 'uint32_t', th32ProcessID: 'uint32_t',
    th32DefaultHeapID: 'uintptr_t', th32ModuleID: 'uint32_t', cntThreads: 'uint32_t',
    th32ParentProcessID: 'uint32_t', pcPriClassBase: 'int32_t', dwFlags: 'uint32_t',
    szExeFile: koffi.array('uint16_t', 260),
  });
  const snapshot = kernel.func('intptr_t __stdcall CreateToolhelp32Snapshot(uint32_t, uint32_t)');
  const first = kernel.func('int __stdcall Process32FirstW(intptr_t, void *)');
  const next = kernel.func('int __stdcall Process32NextW(intptr_t, void *)');
  const close = kernel.func('int __stdcall CloseHandle(intptr_t)');
  const buffer = Buffer.alloc(koffi.sizeof(entry));
  const offset = koffi.offsetof(entry, 'szExeFile');
  return async () => {
    if (checkFullscreen && checkFullscreen()) return true;
    const handle = await new Promise((resolve, reject) => {
      snapshot.async(2, 0, (error, value) => (error ? reject(error) : resolve(value)));
    });
    if (Number(handle) === -1) throw new Error('Game snapshot unavailable');
    try {
      buffer.writeUInt32LE(buffer.length);
      if (!first(handle, buffer)) throw new Error('Game snapshot unreadable');
      do {
        let end = offset;
        const limit = offset + 518;
        while (end < limit && buffer.readUInt16LE(end) !== 0) end += 2;
        if (end > offset) {
          const exe = buffer.toString('utf16le', offset, end).toLowerCase();
          if (GAMES.has(exe)) return true;
        }
      } while (next(handle, buffer));
      return false;
    } finally {
      close(handle);
    }
  };
}

function createGameWatch(onChange) {
  let probe;
  let timer;
  let pending;
  let epoch = 0;
  let checking = false;
  async function check() {
    if (checking || pending) return;
    const generation = epoch;
    if (probe) {
      let active;
      checking = true;
      try {
        active = await probe();
      } catch {
        probe = null;
      } finally {
        checking = false;
      }
      if (generation !== epoch) return;
      if (probe) {
        onChange(active);
        return;
      }
    }
    const child = execFile('tasklist', ['/FO', 'CSV', '/NH'],
      { windowsHide: true, timeout: 4000 }, (error, stdout) => {
        if (child !== pending) return;
        pending = null;
        if (!error) {
          const low = stdout.toLowerCase();
          const hit = [...GAMES].some((g) => low.includes('"' + g + '"'));
          onChange(hit);
        }
      });
    pending = child;
  }
  function stop() {
    epoch++;
    clearInterval(timer);
    timer = null;
    pending?.kill();
    pending = null;
  }
  function start() {
    if (timer || process.platform !== 'win32') return;
    if (probe === undefined) {
      try { probe = createGameProbe(); } catch { probe = null; }
    }
    timer = setInterval(check, 4000);
    check();
  }
  return { start, stop };
}

module.exports = { createGameProbe, createGameWatch, GAMES };
