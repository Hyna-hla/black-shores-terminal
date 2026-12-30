import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

// Compile a small offline Windows desktop client. The runtime is part of
// Windows. Only source builds need the Windows SDK and .NET targeting pack.
export function buildGlyph(vendor){
  if(process.platform!=='win32')return;
  const frame=path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319');
  const base=process.env['ProgramFiles(x86)'];
  const metadata=path.join(base,'Windows Kits/10/UnionMetadata');
  const sdk=fs.readdirSync(metadata).filter(v=>/^10\./.test(v)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
    .map(v=>path.join(metadata,v,'Windows.winmd')).find(f=>fs.existsSync(f));
  if(!sdk)throw Error('Windows SDK metadata is required to build the desktop text effect');
  const facade=path.join(base,'Reference Assemblies/Microsoft/Framework/.NETFramework/v4.8/Facades');
  const source=fileURLToPath(new URL('../native/ShoreGlyph.cs',import.meta.url));
  const out=path.join(vendor,'ShoreGlyph.exe');
  const refs=['System.dll','System.Core.dll','System.Drawing.dll','System.Runtime.WindowsRuntime.dll',
    'WPF/WindowsBase.dll','WPF/UIAutomationClient.dll','WPF/UIAutomationTypes.dll'].map(f=>path.join(frame,f));
  refs.push(sdk,path.join(facade,'System.Runtime.dll'),path.join(facade,'System.Runtime.InteropServices.WindowsRuntime.dll'));
  fs.mkdirSync(vendor,{recursive:true});
  execFileSync(path.join(frame,'csc.exe'),['/nologo','/nowarn:1701','/optimize+','/platform:x64','/target:exe','/out:'+out,
    ...refs.map(f=>'/reference:'+f),source],{stdio:'inherit',windowsHide:true});
}

