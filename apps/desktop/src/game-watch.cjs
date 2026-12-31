'use strict';

const { execFile } = require('node:child_process');
const { applicationName } = require('./app-usage.cjs');
const GAMES = new Set([
  'client-win64-shipping.exe','yuanshen.exe','genshinimpact.exe','starrail.exe',
  'zenlesszonezero.exe','endfield.exe','nte.exe','htclient.exe',
  'wuthering waves.exe','cs2.exe','dota2.exe','league of legends.exe',
  'valorant-win64-shipping.exe','gta5.exe','gta5_enhanced.exe','eldenring.exe',
  'minecraft.windows.exe','robloxplayerbeta.exe','overwatch.exe','r5apex.exe',
]);

// Keep the old "ghost" rule separate. QUNS_BUSY also covers slides and video.
// Share a single Win32 sample with the local usage counter. No titles or paths leave the probe.
function classify({ external, quns, image='', windowClass='', covers=false, background=false }) {
  const exe = image.split(/[\\/]/).pop().toLowerCase();
  const known = GAMES.has(exe) || /-win(?:32|64)-shipping\.exe$/i.test(exe)
    || /[\\/](?:steamapps[\\/]common|XboxGames|Epic Games)[\\/]/i.test(image) && !/launcher|unins|setup|crashreport/i.test(exe)
    || /^(?:UnityWndClass|UnrealWindow|SDL_app|Valve001|GLFW30|LWJGL)$/i.test(windowClass);
  const foregroundGame = !!external && (known || quns === 3);
  const fullscreen = foregroundGame && (quns === 3 || covers);
  const running = !!background || (!!external && ([2,3,4].includes(quns) || known));
  return {running, foregroundGame, fullscreen};
}

function createGameProbe() {
  const koffi = require('koffi');
  const kernel = koffi.load('kernel32.dll'), user = koffi.load('user32.dll');
  const query = koffi.load('shell32.dll').func('int __stdcall SHQueryUserNotificationState(_Out_ int *)');
  const foreground = user.func('intptr_t __stdcall GetForegroundWindow()');
  const owner = user.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t, _Out_ uint32_t *)');
  const getClass = user.func('int __stdcall GetClassNameW(intptr_t, _Out_ void *, int)');
  const visible = user.func('int __stdcall IsWindowVisible(intptr_t)');
  const child = user.func('intptr_t __stdcall FindWindowExW(intptr_t, intptr_t, str16, str16)');
  const getRect = user.func('int __stdcall GetWindowRect(intptr_t, _Out_ void *)');
  const style = user.func('int32_t __stdcall GetWindowLongW(intptr_t, int)');
  const monitor = user.func('intptr_t __stdcall MonitorFromWindow(intptr_t, uint32_t)');
  const info = user.func('int __stdcall GetMonitorInfoW(intptr_t, _Inout_ void *)');
  const open = kernel.func('intptr_t __stdcall OpenProcess(uint32_t, int, uint32_t)');
  const name = kernel.func('int __stdcall QueryFullProcessImageNameW(intptr_t, uint32_t, _Out_ void *, _Inout_ uint32_t *)');
  const close = kernel.func('int __stdcall CloseHandle(intptr_t)');
  const rect=Buffer.alloc(16), screen=Buffer.alloc(40), label=Buffer.alloc(512), file=Buffer.alloc(65536);
  screen.writeUInt32LE(40);
  function coversDisplay(hwnd) {
    // A maximized window with a caption is not borderless, even with auto-hide.
    if ((style(hwnd,-16) & 0xc00000) === 0xc00000) return false;
    if (!getRect(hwnd,rect) || !info(monitor(hwnd,2),screen)) return false;
    return [0,4,8,12].every(i => Math.abs(rect.readInt32LE(i)-screen.readInt32LE(i+4))<=2);
  }
  let lastPid, lastImage='', expires=0;
  function imageFor(pid) {
    if(pid===lastPid && Date.now()<expires)return lastImage;
    const handle=open(0x1000,0,pid);
    if(!handle)return '';
    try {
      const size=[file.length/2];
      if(!name(handle,0,file,size))return '';
      lastPid=pid;expires=Date.now()+10000;
      return lastImage=file.toString('utf16le',0,size[0]*2);
    } finally { close(handle); }
  }
  // The slow full list is only used when legacy auto-ghost is opted in.
  const snapshot=kernel.func('intptr_t __stdcall CreateToolhelp32Snapshot(uint32_t, uint32_t)');
  const first=kernel.func('int __stdcall Process32FirstW(intptr_t, void *)');
  const next=kernel.func('int __stdcall Process32NextW(intptr_t, void *)');
  const entry=koffi.struct({
    dwSize:'uint32_t', cntUsage:'uint32_t', th32ProcessID:'uint32_t', th32DefaultHeapID:'uintptr_t',
    th32ModuleID:'uint32_t', cntThreads:'uint32_t', th32ParentProcessID:'uint32_t',
    pcPriClassBase:'int32_t', dwFlags:'uint32_t', szExeFile:koffi.array('uint16_t',260)
  });
  const buf=Buffer.alloc(koffi.sizeof(entry)),offset=koffi.offsetof(entry,'szExeFile');
  let lastScan=0, background=false;
  async function scan() {
    const h=await new Promise((resolve,reject)=>snapshot.async(2,0,(e,v)=>e?reject(e):resolve(v)));
    if(Number(h)===-1)return false;
    try {
      buf.writeUInt32LE(buf.length);
      if(!first(h,buf))return false;
      do {
        const exe=buf.toString('utf16le',offset,offset+520).split('\0',1)[0].toLowerCase();
        if(GAMES.has(exe))return true;
      } while(next(h,buf));
      return false;
    } finally {close(h);}
  }
  return async function probe(includeBackground=false) {
    if(!includeBackground){lastScan=0;background=false;}
    else if(Date.now()-lastScan>4000){
      lastScan=Date.now(); background=await scan().catch(()=>false);
    }
    const fg=foreground(),pid=[0],status=[0];
    if(fg)owner(fg,pid);
    if(!pid[0] || !visible(fg))return {...classify({external:false,background}),app:''};
    const external=pid[0]!==process.pid;
    const windowClass=label.toString('utf16le',0,2*getClass(fg,label,label.length/2));
    let image=imageFor(pid[0]);
    // On older Windows releases the foreground frame may host another app.
    if (external && /\\applicationframehost\.exe$/i.test(image)) {
      const content=child(fg,0,'Windows.UI.Core.CoreWindow',null);
      if(content && owner(content,pid))image=imageFor(pid[0]);
    }
    const app=applicationName(image,windowClass);
    if(!external)return {...classify({external:false,background}),app};
    const quns=query(status)===0?status[0]:0;
    return {...classify({external,background,quns,image,windowClass,covers:coversDisplay(fg)}),app};
  };
}

function createGameWatch(onChange, includeBackground=()=>false, makeProbe=createGameProbe, onForeground=()=>{}) {
  let timer, probe, child, epoch=0, previous='', busy=false;
  function emit({running=false,fullscreen=false,foregroundGame=false}={}) {
    const key=[running,fullscreen,foregroundGame].join('/');
    if(key===previous)return;
    previous=key;
    onChange(running,fullscreen,foregroundGame);
  }
  async function check() {
    if(busy||child)return;
    const generation=epoch;
    if(probe){
      busy=true;
      let result;
      try {result=await probe(includeBackground());}
      catch {result={};}
      finally {busy=false;}
      if(generation===epoch){ emit(result); onForeground(result?.app); }
      return;
    }
    onForeground(undefined);
    if(!includeBackground()){emit();return;}
    // With no native binding, do not infer fullscreen from a task list.
    const pending=execFile('tasklist',['/FO','CSV','/NH'],{windowsHide:true,timeout:4000},(error,stdout)=>{
      if(generation!==epoch||pending!==child)return;
      child=null;
      const low=error?'':stdout.toLowerCase();
      emit({running:[...GAMES].some(g=>low.includes('"'+g+'"'))});
    });
    child=pending;
  }
  function stop(){
    epoch++;clearInterval(timer);timer=null;
    child?.kill();child=null;previous='';
  }
  function start(){
    if(process.platform!=='win32')return;
    if(!timer){
      try {probe=makeProbe();} catch {probe=null;}
      timer=setInterval(check,probe?800:4500);
    }
    previous='';void check();
  }
  return {start,stop,check};
}

module.exports={createGameWatch,createGameProbe,classify,GAMES};
