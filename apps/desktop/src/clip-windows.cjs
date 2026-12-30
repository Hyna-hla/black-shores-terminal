'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFile} = require('node:child_process');

function windowsIntegration() {
  if (process.platform !== 'win32') return null;
  try {
    const user = require('koffi').load('user32.dll');
    const sequence = user.func('unsigned int __stdcall GetClipboardSequenceNumber()');
    const keyDown = user.func('short __stdcall GetAsyncKeyState(int vKey)');
    const keyEvent = user.func('void __stdcall keybd_event(uint8_t key,uint8_t scan,uint32_t flags,uintptr_t extra)');
    const foreground = user.func('uintptr_t __stdcall GetForegroundWindow()');
    return {sequence,foreground,
      released:()=>![0x11,0x12,0x56,0x10,0x5b,0x5c].some(key=>(keyDown(key)&0x8000)!==0),
      paste(){
        keyEvent(0x11,0,0,0);
        try { keyEvent(0x56,0,0,0); keyEvent(0x56,0,2,0); }
        finally { keyEvent(0x11,0,2,0); }
      }
    };
  } catch { return null; }
}

function recognize(file) {
  if (process.platform !== 'win32') return {error:'请在 Windows 上使用本地文字识别'};
  const script = fs.readFileSync(path.join(__dirname,'clip-ocr.ps1'),'utf8');
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  return new Promise(resolve=>{
    execFile(exe,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],
      {env:{...process.env,BS_OCR_IMAGE:file},windowsHide:true,timeout:30000,encoding:'utf8'},(error,stdout,stderr)=>{
        if (!error) return resolve({ok:true,text:stdout.trim()});
        if (stderr.includes('OCR_LANGUAGE_MISSING')) return resolve({error:'请先在 Windows 语言设置中安装相应的 OCR 语言包'});
        if (stderr.includes('OCR_TOO_LARGE')) return resolve({error:'图片尺寸超过 Windows OCR 上限，请截取较小区域'});
        resolve({error:'无法识别这张图片，请检查 Windows OCR 语言包和图像格式'});
      });
  });
}
module.exports={windowsIntegration,recognize};
