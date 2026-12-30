'use strict';
const api=window.edgeStash,$=id=>document.getElementById(id);
let timer,expanded=false,busy=false;
function fold(){clearTimeout(timer);if(!busy)api.call('collapse')}
function later(delay=1400){clearTimeout(timer);timer=setTimeout(fold,delay)}
function expand(){clearTimeout(timer);if(!expanded)api.call('expand')}
function status(text){$('status').textContent=text}
api.expanded(on=>{
  expanded=on;
  $('tab').hidden=on;document.querySelector('main').hidden=!on;
  if(on)later(6500);
});
async function submit(op,data){
  if(busy)return;
  busy=true;
  expand();status('正在暂存…');
  try{
    const result=await api.call(op,data);
    status(result.error||'已暂存 · 共 '+result.count+' 项');
  }catch{status('未能暂存，请重新拖入')}
  finally{busy=false;later(3400)}
}
$('tab').onclick=expand;
$('fold').onclick=fold;
$('open').onclick=()=>api.call('open');
$('paste').onclick=()=>submit('paste');
document.addEventListener('dragenter',e=>{e.preventDefault();expand()});
document.addEventListener('dragover',e=>{
  e.preventDefault();e.dataTransfer.dropEffect='copy';document.body.classList.add('hot');later(3500);
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget){document.body.classList.remove('hot');later()}});
document.addEventListener('drop',async e=>{
  e.preventDefault();document.body.classList.remove('hot');
  const files=[...e.dataTransfer.files],paths=api.paths(files).filter(Boolean);
  const text=e.dataTransfer.getData('text/plain');
  if(paths.length&&paths.length===files.length)return submit('add-files',{paths});
  if(files.length>1){expand();status('请一次拖入多个本地文件或单张网页图片。');later(3300);return}
  const image=files.find(f=>f.type.startsWith('image/'));
  if(image){
    if(image.size>32*1024*1024){expand();status('粘贴图片不能超过 32 MB');later(3300);return}
    const reader=new FileReader();
    reader.onerror=()=>{expand();status('图片读取失败，请重新拖入');later(3300)};
    reader.onload=()=>submit('add-image',{data:reader.result,name:image.name});
    reader.readAsDataURL(image);return;
  }
  if(text)return submit('add-text',{text});
  expand();status('暂不支持这种内容，请拖入普通文件。');later(3300);
});
document.addEventListener('paste',e=>{e.preventDefault();submit('paste')});
document.addEventListener('keydown',e=>{if(e.key==='Escape')fold()});
document.addEventListener('pointermove',()=>{if(expanded)later(6500)});
document.addEventListener('pointerleave',()=>{if(expanded)later()});
