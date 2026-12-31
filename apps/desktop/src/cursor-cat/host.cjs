'use strict';

const path = require('node:path');
const { createDirector, palActions, manualActions } = require('./modes.cjs');
const { observeInput } = require('../input-windows.cjs');
const { sample } = require('./screen-glyph.cjs');
const { createDesktopTheatre } = require('./desktop-theatre.cjs');

// One click-through surface on the pointer's display. Chromium only animates
// the rig and small prop canvases, never a desktop-sized 2D drawing buffer.
function createCursorCat({ BrowserWindow, screen, onCounts, allowed, onFailure, onApproach, onPracticed }) {
  let overlay, observer, current, bounds, refreshRate, config;
  let ready = false, hidden = false, mode = '', lastVisibleCheck = 0, practice='';

  const desktop=createDesktopTheatre({BrowserWindow,screen,allowed});
  let pulse,turn=0,pointer=false,visibleUntil=0,lastPoint=null;
  function frame(point, action, delta, paper) {
    if (config?.suspended || !ready || !overlay || overlay.isDestroyed()) return;
    const p = point || screen.getCursorScreenPoint();
    if (!bounds || (!config.pin && (p.x < bounds.x || p.y < bounds.y ||
        p.x >= bounds.x + bounds.width || p.y >= bounds.y + bounds.height))) {
      const display = screen.getDisplayNearestPoint(p);
      bounds = display.bounds;
      refreshRate = display.displayFrequency;
      // Avoid covering every pixel of the display (Windows fullscreen detection).
      overlay.setBounds({ ...bounds, height: bounds.height - 1 });
      const area=display.workArea || bounds;
      const workArea={ x:area.x-bounds.x, y:area.y-bounds.y, width:area.width, height:area.height };
      overlay.webContents.send('cat:config', { ...config, reset: true, workArea });
    }
    if(paper?.origin)paper.origin={...paper.origin,x:paper.origin.x-bounds.x,y:paper.origin.y-bounds.y};
    overlay.webContents.send('cat:pointer', { x: p.x - bounds.x, y: p.y - bounds.y, action, delta, paper });
  }

  let sampling=null,watch=null,activeScene=false;
  let foreground;
  const owner=()=>{
    try{
      foreground??=require('koffi').load('user32.dll').func('uintptr_t GetForegroundWindow()');
      return foreground();
    }catch{return 0}
  };
  function dismissMask(){
    if(!activeScene)return;
    if(pointer)frame(null,'reveal-type');
    else desktop.reveal();
    activeScene=false;
  }
  function cancelShow(){
    const wasActive=!!watch||!!visibleUntil;
    clearInterval(watch);watch=null;
    sampling?.abort();sampling=null;activeScene=false;
    desktop.stop();
    if(pointer&&ready&&wasActive)frame(null,'cancel-type');
    visibleUntil=0;lastPoint=null;
  }
  function available(){
    return config&&allowed(pointer)&&!sampling&&Date.now()>=visibleUntil&&
      (!pointer||(!config.pin&&ready&&overlay&&!overlay.isDestroyed()));
  }
  async function beginShow(){
    if(!available())return {ok:false,error:'伙伴正忙，请稍后再试'};
    const ptr=pointer,source=owner(),job=sampling=new AbortController();
    const b=current.getContentBounds();
    const center={x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};
    const point=screen.getCursorScreenPoint();
    // Cross-display desktop flights would leave a clipped line at the bezel.
    if(!ptr&&screen.getDisplayNearestPoint(point).id!==screen.getDisplayNearestPoint(center).id){
      sampling=null;
      return {ok:false,error:'请将鼠标放在主宠所在屏幕的文字附近'};
    }
    const min=ptr?Math.max(54,config.size*.8):18;
    let located;
    try{located=await sample(screen,point,min,config.place==='wide',job.signal,turn,ptr?null:{...center,r:b.width*.274})}
    catch{located={error:'missing'}}
    finally{if(sampling===job)sampling=null}
    const moved=screen.getCursorScreenPoint();
    if(job.signal.aborted||!available()||source!==owner()||Math.hypot(moved.x-point.x,moved.y-point.y)>29)
      return {ok:false,error:'位置已变化，试演已取消'};
    if(!located.origin){
      const error={protected:'当前输入框已受保护，跳过演出',missing:'取字组件不可用，请检查 Windows 桌面包'}[located.error];
      return {ok:false,error:error||'附近没有清晰的字，换到一段正文旁试试'};
    }
    const paper={style:config.style,turn,origin:located.origin};
    if(!ptr){
      if(!desktop.offer(current,paper))return {ok:false,error:'主宠暂时无法演出'};
    }else{
      lastPoint=point;visibleUntil=Date.now()+4070;
      if(hidden){
        hidden=false;bounds=null;
        overlay.showInactive();
      }
      frame(point);
      frame(point,'type',0,paper);
    }
    turn++;
    activeScene=true;
    const until=Date.now()+4250;
    clearInterval(watch);
    watch=setInterval(()=>{
      if(!allowed(ptr)||source!==owner()){cancelShow();return}
      if(Date.now()>until){clearInterval(watch);watch=null;activeScene=false;}
    },115);
    return {ok:true,style:paper.style==='mix'?['carry','toss','plane'][paper.turn%3]:paper.style};
  }
  function autoShow(){
    if(!available())return false;
    void beginShow().catch(()=>{});
    return true;
  }
  function gesture(action, delta) {
    if(action!=='up')cancelShow();
    if (!hidden && !config.pin) frame(null, action, delta);
  }

  function track(point, moved, quiet) {
    if (config?.suspended || !ready || !observer) return;
    const now = Date.now();
    if (now - lastVisibleCheck >= 100) {
      lastVisibleCheck = now;
      if(lastPoint&&(now>visibleUntil||Math.hypot(point.x-lastPoint.x,point.y-lastPoint.y)>11)){
        visibleUntil=0;lastPoint=null;
      }
      const visible = !!config.pin || now<visibleUntil || observer.visible();
      if (visible === hidden) {
        hidden = !visible;
        if (hidden) overlay.hide();
        else { bounds = null; overlay.showInactive(); }
      }
    }
    if (!hidden && ((!config.pin && moved) || !bounds)) frame(point);
    if(config.pin)return 60;
    if(moved&&!hidden&&!activeScene&&!config.quiet&&onApproach?.(point,now)&&config.coat==='phoebe')frame(point,'hello');
    if (quiet > 800 || hidden) return 25;
    if (config.coat === 'yaya' || config.coat === 'lucille' || config.coat === 'phoebe' || palActions(config.coat).length) {
      const hz = Math.max(120, Math.min(240, refreshRate || 120));
      return Math.max(4, Math.floor(1000 / hz));
    }
    const hz = Math.min(120, refreshRate || 60, config.fps || 120);
    return Math.max(8, Math.floor(1000 / hz));
  }

  function closeOverlay() {
    ready = false;
    practice='';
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
    contents.on('ipc-message',(e,channel,coat)=>{
      if(channel!=='cat:practiced'||!practice||window!==overlay||e.senderFrame!==contents.mainFrame||
        practice!==coat||config.coat!==coat||hidden||config.suspended)return;
      practice='';
      onPracticed?.(coat);
    });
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
      if(practice)contents.send('cat:practice',practice);
      if (config.suspended) {
        hidden = true;
        contents.send('cat:suspended', true);
        return;
      }
      hidden = !config.pin && !observer.visible();
      if (!hidden) {
        frame();
        window.showInactive();
      }
    });
    window.loadFile(path.join(__dirname, 'index.html')).catch(failed);
  }

  function configure(target, show, count, next) {
    if(practice&&(!show||next.coat!==practice||next.pin||next.quiet||next.suspended))watchPractice('');
    const suspendChanged = !!config?.suspended !== !!next.suspended;
    if (suspendChanged && next.suspended) cancelShow();
    const typing=next.typing && !(show && next.pin);
    const showChanged = pointer!==!!show||config?.rate!==next.rate||config?.style!==next.style||
      config?.place!==next.place||config?.typing!==next.typing||config?.pin!==next.pin||config?.coat!==next.coat;
    if(showChanged||config?.size!==next.size||current!==target)cancelShow();
    pointer=!!show;
    const requested = (show ? 'cat' : '') + (count ? 'count' : '') + (typing?'show':'');
    if(!typing) pulse=null;
    if (mode !== requested || current !== target) {
      observer?.close();
      observer = null;
      mode = '';
      current = target;
      if (requested) {
        try {
          pulse=typing?createDirector(autoShow,next.rate):null;
          observer = observeInput(target, (count||typing) ? (keys,clicks)=>{
            if(count)onCounts(keys,clicks);
            if(keys){
              dismissMask();
              pulse?.(Date.now());
            }
          } : null, (show||typing) ? gesture : null);
          mode = requested;
        } catch (e) {
          closeOverlay();
          throw e;
        }
      }
    }
    const changePlace=config && (config.pin!==next.pin || config.corner!==next.corner || config.coat!==next.coat);
    if(showChanged && typing) pulse=createDirector(autoShow,next.rate);
    const changed = changePlace || showChanged || !config || next.coat !== config.coat || next.size !== config.size || next.fps !== config.fps
      || next.loop !== config.loop || next.fish !== config.fish || next.phoebeSit !== config.phoebeSit
      || next.quiet !== config.quiet || next.rightPlay !== config.rightPlay;
    config = next;
    if (!show) closeOverlay();
    else if (next.suspended) {
      if (ready && suspendChanged) {
        hidden = true;
        overlay.webContents.send('cat:suspended', true);
        overlay.hide();
      }
    }
    else if (!overlay) open();
    else if (ready && suspendChanged) {
      bounds = null;
      hidden = !config.pin && !observer.visible();
      overlay.webContents.send('cat:suspended', false);
      if (!hidden) { frame(); overlay.showInactive(); }
    }
    else if (ready && changed) {
      overlay.webContents.send('cat:config',config);
      if(changePlace&&!hidden)frame();
    }
  }

  function watchPractice(coat){
    practice=pointer&&coat===config?.coat&&!config.pin&&!config.quiet&&!config.suspended?coat:'';
    if(ready&&overlay&&!overlay.isDestroyed())overlay.webContents.send('cat:practice',practice);
  }
  return {
    configure, track, cancelShow, watchPractice, refresh() { cancelShow();bounds = null; },
    perform(action) {
      if(action==='type')return beginShow();
      if (!ready || hidden || !overlay || overlay.isDestroyed() || config.pin || config.suspended) return false;
      cancelShow();
      const allowed=config?.coat==='phoebe'?['rainbow','sit','shoo','wish','bubble','peek']:
        config?.coat==='lucille'?['dance','laugh','hiss','nap','jump']:
        config?.coat==='yaya'?['sway','cuddle','tea','fish','jump']:manualActions(config?.coat);
      if (!allowed.includes(action)) return false;
      frame(null, action);
      return true;
    },
    close() { cancelShow();closeOverlay(); observer?.close(); observer = null; mode = ''; },
  };
}

module.exports = { createCursorCat };
