'use strict';
const fs=require('node:fs');
const {engine,decode}=require('../vendor/voyage.cjs');
const {gardenPath}=require('./garden.cjs');

function atomic(file,raw){
  fs.writeFileSync(file+'.tmp',raw,{flush:true});
  fs.renameSync(file+'.tmp',file);
}
function journalHost(root){
  const file=gardenPath(root),back=file+'.before';
  return engine({
    read:()=>fs.existsSync(file)?fs.readFileSync(file,'utf8'):'',
    previous:()=>fs.readFileSync(back,'utf8'),
    hasPrevious:()=>fs.existsSync(back),
    write(_,data,undo){
      if(undo)atomic(back,undo);
      atomic(file,data);
      return true;
    }
  });
}
async function documentAction(dialog,win,op,data){
  if(op==='pick'){
    const r=await dialog.showOpenDialog(win,{title:'选择同行存档',filters:[{name:'黑海岸同行存档',extensions:['json']}],properties:['openFile']});
    if(r.canceled || !r.filePaths.length)return null;
    const f=r.filePaths[0];
    if((await fs.promises.stat(f)).size>8*1024*1024)throw Error('文件超过 8 MB');
    const raw=await fs.promises.readFile(f,'utf8');
    decode(raw);
    return raw;
  }
  const png=op==='card';
  const ext=png?'png':'json';
  if(typeof data!=='string'||data.length>8388608)throw Error('无法导出此文件');
  const bytes=png?Buffer.from(data,'base64'):Buffer.from(data);
  if(png&&bytes.readUInt32BE(0)!==0x89504e47)throw Error('无效图片');
  const r=await dialog.showSaveDialog(win,{title:png?'收藏明信片':'导出同行存档',
    defaultPath:'黑海岸-'+(png?'明信片':'同行存档')+'-'+Date.now()+'.'+ext,
    filters:[{name:png?'明信片':'同行存档',extensions:[ext]}]});
  if(r.canceled||!r.filePath)return null;
  await fs.promises.writeFile(r.filePath,bytes);
  return true;
}
module.exports={journalHost,documentAction};
