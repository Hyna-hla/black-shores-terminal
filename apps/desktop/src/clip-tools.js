'use strict';
window.ClipTools = (() => {
  const $ = selector => host?.querySelector(selector);
  const call = async (op,payload={}) => {
    try {return await window.settingsAPI.tools('clip',op,payload);}
    catch {return {error:'工具连接中断，请重试'};}
  };
  const esc = value => String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
  const date = value => new Date(value).toLocaleString('zh-CN',{hour12:false});
  let host,page,snapshot,unsubscribe,scheduled,request=0,selection=[],lastStatus='';
  function message(text) {const hint=$('#clipMsg');if(hint)hint.textContent=text||'';}
  async function act(op,payload,msg) {
    const previous=host;
    const result=await call(op,payload);
    if(previous!==host)return;
    if(result?.error){message(result.error);return;}
    if(result?.message||msg)message(result.message||msg);
    if (!['copy','copy-text','open-pin','translate-confirm'].includes(op)) schedule();
    return result;
  }
  function render(root,nextPage){
    leave();
    host=document.createElement('div');
    host.className='clip-tool-host';
    page=nextPage==='pin'?'pin':'clipboard';
    root.append(host);
    host.innerHTML='<section class="clip-tool">'+(page==='pin'?pinMarkup():clipboardMarkup())+'</section>';
    host.addEventListener('click',click);
    host.addEventListener('change',change);
    $('#clipSearch')?.addEventListener('input',paintClipboard);
    const drop=$('#pinDrop');
    if (drop){
      drop.ondragover=e=>{e.preventDefault();drop.classList.add('is-over');};
      drop.ondragleave=()=>drop.classList.remove('is-over');
      drop.ondrop=e=>{e.preventDefault();drop.classList.remove('is-over');readFile(e.dataTransfer.files[0]);};
      document.addEventListener('paste',paste);
    }
    unsubscribe=window.settingsAPI.onClipChange?.(schedule);
    refresh();
  }
  function resultMarkup() {
    return '<div id="clipMsg" role="status"></div><section class="clip-result" id="clipResult" hidden><textarea id="clipText" aria-label="识别结果" rows="4"></textarea><div><button class="clip-quiet" data-clip="copy-text">复制文字</button> <button class="clip-quiet" data-clip="send">网页翻译</button> <button class="clip-quiet" data-clip="dismiss">收起</button></div></section>';
  }
  function clipboardMarkup(){return `<header class="clip-head">
    <label class="clip-switch"><input id="clipEnabled" type="checkbox"><span></span>记录剪贴板</label>
    <div class="clip-head-actions"><button type="button" data-clip="go-pin" class="clip-quiet">截图钉图</button><button type="button" data-clip="clear" class="clip-quiet">清空历史</button></div></header>
    <div class="clip-toolbar"><label class="clip-search"><input id="clipSearch" type="search" placeholder="搜索复制过的文字" autocomplete="off"></label>
    <label class="clip-favorites"><input id="clipFavorites" type="checkbox"> 仅收藏</label><button data-clip="queue" id="clipQueue">连续粘贴</button></div>
    <p class="clip-hint" id="clipNote"></p>${resultMarkup()}<div id="clipList" class="clip-list"></div>`;}
  function pinMarkup(){return `<header class="clip-head">
    <button class="clip-quiet clip-primary" data-clip="snip" id="clipSnip">选区截图并钉住</button><div class="clip-head-actions">
    <button class="clip-quiet" data-clip="capture-system">钉住剪贴板图片</button><button class="clip-quiet" data-clip="go-clipboard">剪贴板历史</button></div></header>
    <p class="clip-hint">拖动钉图顶栏移动，滚轮缩放。文字识别在本机进行，网页翻译前会请你确认。</p>${resultMarkup()}
    <label class="pin-drop" id="pinDrop"><strong>拖入图片或按 Ctrl + V 粘贴</strong><span>也可点击此处选择 PNG 或 JPG，单张最多 20 MB</span>
    <input id="pinFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label><div id="pinList" class="pin-list"></div>`;}
  function schedule(){clearTimeout(scheduled);scheduled=setTimeout(refresh,90);}
  async function refresh(){
    if(!host)return;
    const stamp=++request, result=await call('view');
    if(stamp!==request||!host)return;
    if(!result||result.error)return message(result?.error||'暂时无法读取记录');
    snapshot=result;
    if(snapshot.status!==lastStatus){lastStatus=snapshot.status;message(lastStatus);}
    if(page==='clipboard')paintClipboard();else paintPins();
  }
  function paintClipboard(){
    if(!snapshot)return;
    const {items,enabled,queue,queueIndex}=snapshot;
    $('#clipEnabled').checked=enabled;
    selection=selection.filter(id=>items.some(i=>i.id===id));
    const filter=$('#clipSearch').value.trim().toLowerCase(),favorites=$('#clipFavorites').checked;
    const list=items.filter(i=>(!favorites||i.favorite)&&(!filter||(i.text||'图片').toLowerCase().includes(filter)));
    $('#clipQueue').textContent=queue.length?'停止连续粘贴 · '+(queue.length-queueIndex):'连续粘贴'+(selection.length?' · '+selection.length:'');
    $('#clipNote').textContent=queue.length?'切换到目标窗口，每按一次 Ctrl + Alt + V 粘贴下一项。':'只在本机保留最近 200 条文字与图片。按需要的顺序勾选，可连续粘贴。';
    $('#clipList').innerHTML=list.length?list.map(item=>{
      const order=(queue.length?queue:selection).indexOf(item.id),img=item.kind==='image';
      return `<article class="clip-row" data-id="${esc(item.id)}">
        <label class="clip-select"><input type="checkbox" aria-label="加入粘贴队列" data-select ${order>=0?'checked':''} ${queue.length?'disabled':''}><small>${order>=0?order+1:''}</small></label>
        <div class="clip-thumb">${img?'<img src="'+esc(item.preview)+'" alt="剪贴板图片">':'TXT'}</div>
        <div class="clip-copy">${img?'<b>图片</b>':'<p>'+esc(item.text)+'</p>'}<small>${item.favorite?'★ 收藏 · ':''}${date(item.updatedAt||item.createdAt)}</small></div>
        <div class="clip-row-actions"><button data-op="copy">复制</button>
        ${img?'<button data-op="pin-current">钉住</button><button data-op="ocr">提字</button>':''}
        <button data-op="favorite">${item.favorite?'取消收藏':'收藏'}</button><button data-op="delete" class="danger">删除</button></div></article>`;
    }).join(''):'<div class="clip-empty">'+(filter||favorites?'没有符合筛选条件的记录':enabled?'复制一段文字或图片后，会在这里看到记录':'开启记录后，才会保存新复制的文字和图片')+'</div>';
  }
  function paintPins(){
    $('#clipSnip').textContent=snapshot.capturing?'取消等待截图':'选区截图并钉住';
    $('#pinList').innerHTML=snapshot.pins.map(pin=>`<article class="pin-row" data-id="${esc(pin.id)}">
      <img src="${esc(pin.item?.preview)}" alt="钉图预览"><div><b>${Math.round(pin.scale*100)}%</b> <button data-op="open-pin">显示钉图</button>
      <label>透明度 ${Math.round(pin.opacity*100)}% <input data-opacity type="range" min=".15" max="1" step=".05" value="${pin.opacity}"></label>
      <button data-op="ocr">提取文字</button><button data-op="translate">翻译</button><button data-op="delete-pin" class="danger">移除</button></div></article>`).join('');
  }
  function paste(event){
    const f=Array.from(event.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));
    if(f&&host&&page==='pin'){event.preventDefault();readFile(f);}
  }
  function readFile(file){
    if(!file?.type.startsWith('image/')||file.size>20*1024*1024)return message('请选择 20 MB 以内的图片');
    const target=host,reader=new FileReader();
    reader.onload=()=>{if(host===target)act('capture',{data:reader.result,mime:file.type},'图片已钉到桌面');};
    reader.onerror=()=>message('无法读取图片');
    reader.readAsDataURL(file);
  }
  async function change(event){
    const input=event.target,id=input.closest('[data-id]')?.dataset.id;
    if(input.id==='clipEnabled')return act('set-enabled',{enabled:input.checked},input.checked?'已开启记录':'已停止记录，已有历史仍保留在本机');
    if(input.id==='clipFavorites')return paintClipboard();
    if(input.id==='pinFile'){if(input.files[0])readFile(input.files[0]);input.value='';return;}
    if(input.matches('[data-select]')){selection=input.checked?[...selection,id]:selection.filter(key=>key!==id);paintClipboard();}
    if(input.matches('[data-opacity]'))await act('update-pin',{id,opacity:Number(input.value)});
  }
  async function translate(){
    const text=$('#clipText').value.trim();
    if(!text)return message('请先填写或识别需要翻译的文字');
    if(confirm('将把文本框中的内容发送给 Google 翻译，并在默认浏览器中打开。继续吗？'))
      await act('translate-confirm',{text,confirm:true});
  }
  async function click(event){
    const b=event.target.closest('[data-clip],[data-op]');
    if(!b)return;
    const op=b.dataset.clip||b.dataset.op,id=b.closest('[data-id]')?.dataset.id;
    if(op==='go-pin'||op==='go-clipboard')return window.EfficiencyTools.enter(op.slice(3));
    if(op==='clear'){if(confirm('清空全部剪贴板记录和收藏？已钉住的图片会保留。'))await act('clear',{},'已清空历史');return;}
    if(op==='snip')return act(snapshot?.capturing?'cancel-capture':'snip');
    if(op==='queue'){
      if(snapshot?.queue.length)return act('cancel-queue');
      if(!selection.length)return message('请先按粘贴顺序勾选左侧条目');
      if(await act('queue',{ids:selection}))selection=[];
      return;
    }
    if(op==='dismiss'){$('#clipResult').hidden=true;return;}
    if(op==='copy-text')return act('copy-text',{text:$('#clipText').value},'已复制识别结果');
    if(op==='send')return translate();
    if(op==='ocr'||op==='translate'){
      const target=host;
      message('正在本机识别文字…');
      const result=await call('ocr',page==='pin'?{pinId:id}:{id});
      if(target!==host)return;
      if(!result.text)return message(result.error||'没有识别到文字');
      $('#clipText').value=result.text;
      $('#clipResult').hidden=false;
      $('#clipResult').scrollIntoView({block:'nearest'});
      message('已识别，可编辑后复制或翻译');
      if(op==='translate')await translate();
      return;
    }
    return act(op,{id},op==='copy'?'已复制':op==='pin-current'||op==='capture-system'?'图片已钉到桌面':'');
  }
  function leave(){
    request++;clearTimeout(scheduled);unsubscribe?.();unsubscribe=null;
    document.removeEventListener('paste',paste);
    host?.remove();host=null;snapshot=null;selection=[];lastStatus='';
  }
  return {render,leave,refresh};
})();
