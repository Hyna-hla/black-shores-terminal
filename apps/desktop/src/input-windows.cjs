'use strict';

// Standard Windows Raw Input. Observe button transitions without intercepting
// input or modifying system cursors. No keyboard registration in cat-only mode.
const MOUSE = 2, KEYBOARD = 6, WM_INPUT = 0xff;
const HEADER = 24; // RAWINPUTHEADER, Windows x64
const BUTTONS = [[1, 'left'], [4, 'right'], [16, 'both'], [64], [256]];

function dispatchPacket(packet, count, gesture) {
  const type = packet.readUInt32LE(0);
  if (type === 1) {
    // RI_KEY_BREAK only. Holding a key sends repeated makes, but one break.
    if (count && (packet.readUInt16LE(HEADER + 2) & 1)) count(1, 0);
    return;
  }
  if (type !== 0) return;
  const flags = packet.readUInt16LE(HEADER + 4);
  if (!flags) return;
  for (const [mask, action] of BUTTONS) {
    if (!(flags & mask)) continue;
    count?.(0, 1);
    if (action) gesture?.(action);
  }
  if (flags & 2) gesture?.('up');
  if (flags & 0xc00) gesture?.('wheel', packet.readInt16LE(HEADER + 6));
}

function observeInput(target, count, gesture) {
  const lib = require('koffi').load('user32.dll');
  const register = lib.func('int RegisterRawInputDevices(const void *, uint32_t, uint32_t)');
  const read = lib.func('uint32_t GetRawInputData(uintptr_t, uint32_t, _Out_ void *, _Inout_ uint32_t *, uint32_t)');
  const info = lib.func('int GetCursorInfo(_Inout_ void *)');
  const cursor = Buffer.alloc(24);
  cursor.writeUInt32LE(cursor.length);
  const usages = count ? [MOUSE, KEYBOARD] : [MOUSE];
  const devices = Buffer.alloc(usages.length * 16);
  const hwnd = target.getNativeWindowHandle();
  if (hwnd.length !== 8) throw new Error('需要 Windows 64 位版本');
  function subscribe(on) {
    for (const [i, usage] of usages.entries()) {
      const offset = i * 16;
      devices.writeUInt16LE(1, offset);
      devices.writeUInt16LE(usage, offset + 2);
      devices.writeUInt32LE(on ? 0x100 : 1, offset + 4); // INPUTSINK / REMOVE
      if (on) hwnd.copy(devices, offset + 8);
      else devices.fill(0, offset + 8, offset + 16);
    }
    return register(devices, usages.length, 16);
  }
  const packet = Buffer.alloc(64);
  const length = new Uint32Array(1);
  target.hookWindowMessage(WM_INPUT, (_w, l) => {
    length[0] = packet.length;
    const n = read(l.readBigUInt64LE(), 0x10000003, packet, length, HEADER);
    if (n < HEADER + 8 || n > packet.length) return;
    try { dispatchPacket(packet, count, gesture); }
    finally { packet.fill(0); }
  });
  if (!subscribe(true)) {
    target.unhookWindowMessage(WM_INPUT);
    throw new Error('无法接收 Windows 输入事件');
  }
  return {
    visible: () => !info(cursor) || cursor.readUInt32LE(4) === 1,
    close() {
      subscribe(false);
      if (!target.isDestroyed()) target.unhookWindowMessage(WM_INPUT);
    },
  };
}

module.exports = { observeInput, dispatchPacket };
