'use strict';

const path = require('node:path');
const { observeInput } = require('../input-windows.cjs');

// One click-through surface on the pointer's display. Chromium only animates
// the two small canvases, never a desktop-sized 2D drawing buffer.
function createCursorCat({ BrowserWindow, screen, onCounts, onFailure }) {
  let overlay, observer, current, bounds, refreshRate, config;
  let ready = false, hidden = false, mode = '', lastVisibleCheck = 0;

  function frame(point, action, delta) {
    if (!ready || !overlay || overlay.isDestroyed()) return;
    const p = point || screen.getCursorScreenPoint();
    if (!bounds || p.x < bounds.x || p.y < bounds.y ||
        p.x >= bounds.x + bounds.width || p.y >= bounds.y + bounds.height) {
      const display = screen.getDisplayNearestPoint(p);
      bounds = display.bounds;
      refreshRate = display.displayFrequency;
      // Avoid covering every pixel of the display (Windows fullscreen detection).
      overlay.setBounds({ ...bounds, height: bounds.height - 1 });
      const area=display.workArea || bounds;
      const workArea={ x:area.x-bounds.x, y:area.y-bounds.y, width:area.width, height:area.height };
      overlay.webContents.send('cat:config', { ...config, reset: true, workArea });
    }
    overlay.webContents.send('cat:pointer', { x: p.x - bounds.x, y: p.y - bounds.y, action, delta });
  }

  function gesture(action, delta) {
    if (!hidden) frame(null, action, delta);
  }

  function track(point, moved, quiet) {
    if (!ready || !observer) return;
    const now = Date.now();
    if (now - lastVisibleCheck >= 100) {
      lastVisibleCheck = now;
      const visible = observer.visible();
      if (visible === hidden) {
        hidden = !visible;
        if (hidden) overlay.hide();
        else { bounds = null; overlay.showInactive(); }
      }
    }
    if (!hidden && (moved || !bounds)) frame(point);
    if (quiet > 800 || hidden) return 25;
    if (config.coat === 'yaya' || config.coat === 'lucille') {
      const hz = Math.max(120, Math.min(240, refreshRate || 120));
      return Math.max(4, Math.floor(1000 / hz));
    }
    const hz = Math.min(120, refreshRate || 60, config.fps || 120);
    return Math.max(8, Math.floor(1000 / hz));
  }

  function closeOverlay() {
    ready = false;
    const old = overlay;
    overlay = bounds = null;
    if (old && !old.isDestroyed()) old.destroy();
  }

  function open() {
    const window = new BrowserWindow({
      width: 320, height: 240, show: false, transparent: true, frame: false,
      backgroundColor: '#00000000', thickFrame: false, roundedCorners: false,
      focusable: false, hasShadow: false, skipTaskbar: true, fullscreenable: false,
      alwaysOnTop: true, minimizable: false, maximizable: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true,
        nodeIntegration: false, backgroundThrottling: false,
      },
    });
    overlay = window;
    window.setIgnoreMouseEvents(true);
    window.setAlwaysOnTop(true, 'screen-saver');
    const contents = window.webContents;
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', e => e.preventDefault());
    const failed = () => {
      if (window !== overlay) return;
      closeOverlay();
      onFailure('指针伙伴未能启动，请重新开启');
    };
    contents.once('render-process-gone', failed);
    window.once('closed', failed);
    contents.once('did-finish-load', () => {
      if (window !== overlay) return;
      ready = true;
      hidden = !observer.visible();
      if (!hidden) {
        frame();
        window.showInactive();
      }
    });
    window.loadFile(path.join(__dirname, 'index.html')).catch(failed);
  }

  function configure(target, show, count, next) {
    const requested = (show ? 'cat' : '') + (count ? 'count' : '');
    if (mode !== requested || current !== target) {
      observer?.close();
      observer = null;
      mode = '';
      current = target;
      if (requested) {
        try {
          observer = observeInput(target, count ? onCounts : null, show ? gesture : null);
          mode = requested;
        } catch (e) {
          closeOverlay();
          throw e;
        }
      }
    }
    const changed = !config || next.coat !== config.coat || next.size !== config.size || next.fps !== config.fps
      || next.loop !== config.loop || next.fish !== config.fish;
    config = next;
    if (!show) closeOverlay();
    else if (!overlay) open();
    else if (ready && changed) overlay.webContents.send('cat:config', config);
  }

  return {
    configure, track, refresh() { bounds = null; },
    perform(action) {
      if (!ready || hidden || config?.coat !== 'lucille' || !overlay || overlay.isDestroyed()) return false;
      if (!['dance','laugh','hiss','nap','jump'].includes(action)) return false;
      frame(null, action);
      return true;
    },
    fish() {
      if (!ready || hidden || config?.coat !== 'yaya' || !overlay || overlay.isDestroyed()) return false;
      frame(null,'fish');
      return true;
    },
    close() { closeOverlay(); observer?.close(); observer = null; mode = ''; },
  };
}

module.exports = { createCursorCat };
