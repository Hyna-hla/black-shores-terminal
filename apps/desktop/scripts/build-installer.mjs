import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url);
const {version}=require('../package.json');
const {installerName}=require('../src/release-update.cjs');
const release=path.resolve(process.env.OMNI_WIN_OUTPUT||path.join(here,'../release'));
const source=path.join(release,'黑海岸终端-win32-x64');
const dest=path.resolve(process.env.OMNI_INSTALLER_OUTPUT||release);
const output=path.join(dest,installerName(version));
const pending=output+'.building.exe';
const compiler=process.env.MAKENSIS||'makensis.exe';
const fail=s=>{throw Error(s)};
if(process.platform!=='win32')fail('Use a Windows build machine');
if(!fs.existsSync(path.join(source,'黑海岸终端.exe'))||require(path.join(source,'resources/app/package.json')).version!==version)
  fail('Build the matching Windows directory first');
if(!fs.existsSync(path.join(source,'resources/app/node_modules/koffi/build/koffi/win32_x64/koffi.node')))
  fail('Windows foreground tracking requires the x64 build of koffi');
for(const name of ['data','portable.flag','black-shores.install'])
  if(fs.existsSync(path.join(source,name)))fail('Do not package a used or installed profile');
function size(folder) {
  let n=0;
  for(const item of fs.readdirSync(folder,{withFileTypes:true})){
    const f=path.join(folder,item.name);
    if(item.isSymbolicLink())fail('Unexpected link '+f);
    if(item.isDirectory())n+=size(f);
    else if(item.isFile())n+=fs.statSync(f).size;
  }
  return n;
}
fs.mkdirSync(dest,{recursive:true});
try {
  execFileSync(compiler,['/V3','/INPUTCHARSET','UTF8','/DSOURCE='+source,'/DOUTPUT='+pending,
    '/DVERSION='+version,'/DSIZE='+Math.ceil(size(source)/1024),path.join(here,'installer.nsi')],{stdio:'inherit',windowsHide:true});
  fs.renameSync(pending,output);
} finally { fs.rmSync(pending,{force:true}); }
const hash=createHash('sha256');
for await (const chunk of fs.createReadStream(output))hash.update(chunk);
const digest=hash.digest('hex');
fs.writeFileSync(output+'.sha256',digest+'  '+path.basename(output)+'\n');
console.log('[desktop] SHA-256',digest);
