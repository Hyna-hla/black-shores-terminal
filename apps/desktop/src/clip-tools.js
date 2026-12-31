'use strict';
window.ClipTools = (() => {
  const $ = selector => host?.querySelector(selector);
  const call = async (op,payload={}) => {
    try {return await window.settingsAPI.tools('clip',op,payload);}
    catch {return {error:'工具连接中断，请重试'};}
  };
  const esc = value => String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
  const date = new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'medium',hour12:false});
  const marks = {
    clipboard:'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8m-8 4h5',
    pin:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M10 6l8 8m-7-7-3 5-2 1 5 5 1-2 5-3m-8 2-4 4',
    search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
    eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    hidden:'M3 3l18 18M9 5.5A10 10 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3 4M6 7a18 18 0 0 0-4 5s3.5 7 10 7a10 10 0 0 0 5-1.3M9 10a3 3 0 0 0 4 5',
    down:'m6 9 6 6 6-6',
    check:'m4 12 5 5L20 6',
    star:'M12 3l2.7 5.6 6.3.9-4.6 4.5 1.1 6.3-5.5-3-5.5 3 1.1-6.3L3 9.5l6.3-.9Z',
    trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    copy:'M8 8h12v13H8zM15 5V3H4v13h1',
    text:'M5 3h10l4 4v14H5zM14 3v5h5M8.5 12h7m-7 4h5',
    queue:'M3 6h11M3 12h9M3 18h7m5-5v8l6-4z',
    scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M8 9V8h8v1m-4-1v8m-2 0h4',
    stop:'M6 6h12v12H6z',
    image:'M3 5h18v14H3zM3 16l6-6 6 6 2-2 4 4M17 9a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z'
  };
  const icon = name => `<svg class="clip-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${marks[name]}"/></svg>`;
  const empty = (mark,title,detail,action='') => `<div class="clip-empty">${icon(mark)}<strong>${title}</strong><span>${detail}</span>${action}</div>`;
  // Search the local snapshot, but never put a concealed value in markup or a tooltip.
  const sensitive = text => /验证码|校验码|动态码|密码|口令|密钥|私钥|\b(?:otp|password|passcode|bearer|secret|(?:access[_-]?|refresh[_-]?)?token|api[ _-]?key)\b|^\d{4,8}$|^[\w+/=-]{28,}$|^eyJ[\w-]+\.[\w-]+\./i.test(text.trim());
  function summary(text){
    const start=text.trimStart();
    const line=start.slice(0,64).split(/[\r\n]/,1)[0].trimEnd();
    return line+(line.length<start.length?'…':'');
  }
  let host,page,snapshot,unsubscribe,scheduled,messageTimer,copyTimer,request=0,selection=[],lastStatus='';
  let privateMode=false, previewId, recognizing, resultOrigin;
  function message(text,kind='info') {
    const hint=$('#clipMsg');
    if(!hint)return;
    clearTimeout(messageTimer);
    hint.dataset.kind=kind;
    hint.textContent=text||'';
    if(kind==='success')messageTimer=setTimeout(()=>message(''),2800);
  }
  async function act(op,payload,msg) {
    const previous=host;
    const result=await call(op,payload);
    if(previous!==host)return;
    if(result?.error){message(result.error,'error');return;}
    if(result?.message||msg)message(result.message||msg,result.message?'info':'success');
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
    host.addEventListener('input',e=>{
      if(e.target.matches('[data-opacity]')){
        const percent=Math.round(e.target.value*100)+'%';
        e.target.closest('label').querySelector('output').textContent=percent;
        e.target.setAttribute('aria-valuetext',percent);
      }
    });
    $('#clipSearch')?.addEventListener('input',resetPreview);
    $('#clipText').addEventListener('input',updateResult);
    host.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||event.isComposing||event.target.matches('#clipSearch')&&event.target.value)return;
      if(previewId)resetPreview();
      else if(!$('#clipResult').hidden)dismissResult();
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
    window.addEventListener('blur',concealPreview);
    const drop=$('#pinDrop');
    if (drop){
      const dragging=on=>{
        if(drop.classList.contains('is-over')===on)return;
        drop.classList.toggle('is-over',on);
        drop.querySelector('strong').innerHTML=on?'松开即可钉到桌面':'拖入图片或按 <kbd>Ctrl + V</kbd> 粘贴';
      };
      drop.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';dragging(true);};
      drop.ondragleave=e=>{if(!drop.contains(e.relatedTarget))dragging(false);};
      drop.ondrop=e=>{e.preventDefault();dragging(false);readFile(e.dataTransfer.files[0]);};
      document.addEventListener('paste',paste);
    }
    unsubscribe=window.settingsAPI.onClipChange?.(schedule);
    refresh();
  }
  function resultMarkup() {
    return `<div id="clipMsg" role="status" aria-live="polite"></div>
      <section class="clip-result" id="clipResult" hidden>
        <label for="clipText">${icon('scan')}识别结果<output class="clip-length"></output></label>
        <textarea id="clipText" aria-label="识别结果" spellcheck="false" rows="4"></textarea>
        <div><button class="clip-quiet clip-primary" data-clip="copy-text">${icon('copy')}复制文字</button>
          <button class="clip-quiet" data-clip="send">网页翻译</button><button class="clip-quiet" data-clip="dismiss">收起</button></div>
      </section>`;
  }
  function clipboardMarkup(){return `<header class="clip-head">
    <div class="clip-title">${icon('clipboard')}<h2>剪贴板历史</h2><span class="clip-count"></span></div>
    <div class="clip-head-actions"><label class="clip-switch"><input id="clipEnabled" type="checkbox"><span></span>记录剪贴板</label>
      <button type="button" data-clip="go-pin" class="clip-quiet">${icon('pin')}截图钉图</button>
      <button type="button" data-clip="clear" class="clip-quiet danger">${icon('trash')}清空历史</button></div></header>
    <div class="clip-toolbar"><label class="clip-search">${icon('search')}<input id="clipSearch" type="search" aria-label="搜索剪贴板历史" placeholder="搜索文字或图片" autocomplete="off" spellcheck="false"></label>
    <button data-clip="privacy" aria-pressed="${privateMode}" aria-label="隐藏所有预览" title="${privateMode?'恢复预览':'隐藏所有预览'}">${icon(privateMode?'hidden':'eye')}</button>
    <label class="clip-favorites"><input id="clipFavorites" type="checkbox">${icon('star')}仅收藏</label><button data-clip="queue" id="clipQueue">连续粘贴</button></div>
    <p class="clip-hint" id="clipNote"></p>${resultMarkup()}<div id="clipList" class="clip-list"></div>`;}
  function pinMarkup(){return `<header class="clip-head">
    <div class="clip-title">${icon('pin')}<h2>桌面钉图</h2><span class="clip-count"></span></div>
    <div class="clip-head-actions"><button class="clip-quiet clip-primary" data-clip="snip" id="clipSnip">选区截图并钉住</button>
    <button class="clip-quiet" data-clip="capture-system">钉住剪贴板图片</button><button class="clip-quiet" data-clip="go-clipboard">${icon('clipboard')}剪贴板历史</button></div></header>
    <p class="clip-hint">拖动顶栏移动钉图，滚轮缩放。文字识别在本机完成，网页翻译前会请你确认。</p>${resultMarkup()}
    <label class="pin-drop" id="pinDrop"><span class="pin-drop-icon">${icon('image')}</span>
    <strong>拖入图片或按 <kbd>Ctrl + V</kbd> 粘贴</strong><span>点击选择 PNG、JPG、WebP 或 GIF，单张最多 20 MB</span>
    <input id="pinFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></label><div id="pinList" class="pin-list"></div>`;}
  function schedule(){clearTimeout(scheduled);scheduled=setTimeout(refresh,90);}
  async function refresh(){
    if(!host)return;
    const stamp=++request, result=await call('view');
    if(stamp!==request||!host)return;
    if(!result||result.error)return message(result?.error||'暂时无法读取记录','error');
    snapshot=result;
    if(snapshot.status!==lastStatus&&!recognizing){lastStatus=snapshot.status;message(lastStatus);}
    const records=page==='clipboard'?snapshot.items:snapshot.pins;
    if(resultOrigin&&!records.some(item=>item.id===resultOrigin.id))dismissResult(false);
    if(recognizing&&!records.some(item=>item.id===recognizing.id)){
      recognizing=null;
      message('');
    }
    if(page==='clipboard')paintClipboard();else paintPins();
  }
  // Preserve keyboard position across clipboard notifications and pin refreshes.
  function replaceRows(list,html){
    const control=document.activeElement, previous=control.closest('[data-id]');
    const index=previous ? [...list.children].indexOf(previous) : -1;
    list.innerHTML=html;
    updateRecognition();
    if(index<0)return;
    const key=control.dataset.op ? '[data-op="'+control.dataset.op+'"]' : control.matches('[data-select]') ? '[data-select]' : control.matches('p') ? '.clip-copy p' : '[data-opacity]';
    const target=[...list.children].find(row=>row.dataset.id===previous.dataset.id);
    const next=target?.querySelector(key) || list.children[Math.min(index,list.children.length-1)]?.querySelector('input:enabled,button:enabled') || $('#clipSearch') || $('#clipSnip');
    next?.focus({preventScroll:true});
  }
  function paintQueue(){
    const {queue,queueIndex}=snapshot,active=queue.length>0;
    const ids=active?queue:selection;
    const positions=new Map(ids.map((id,i)=>[id,i]));
    const button=$('#clipQueue');
    button.innerHTML=active?icon('stop')+'停止粘贴 · 剩余 '+(queue.length-queueIndex):icon('queue')+'连续粘贴'+(ids.length?' · '+ids.length:'');
    button.setAttribute('aria-pressed',String(active));
    $('#clipNote').textContent=active?'切到目标窗口，每按一次 Ctrl + Alt + V 粘贴下一项。':
      (snapshot.enabled?'仅在本机保留最近 '+(snapshot.maxItems||200)+' 条。':'已暂停记录，已有内容保留在本机。')+'按顺序勾选条目可连续粘贴。';
    for(const row of $('#clipList').querySelectorAll('.clip-row')){
      const order=positions.get(row.dataset.id),checked=order!==undefined;
      const checkbox=row.querySelector('[data-select]');
      checkbox.checked=checked;
      checkbox.disabled=active;
      row.classList.toggle('selected',checked);
      row.classList.toggle('pasted',active&&checked&&order<queueIndex);
      row.classList.toggle('up-next',active&&order===queueIndex);
      row.querySelector('.queue-state').textContent=!active||!checked?'':order<queueIndex?'已粘贴':order===queueIndex?'下一条':'';
      row.querySelector('.clip-select small').textContent=checked?order+1:'';
      checkbox.setAttribute('aria-label',checked?'粘贴顺序 '+(order+1):'加入粘贴队列');
    }
  }
  function resetPreview(){previewId=null;paintClipboard();}
  function concealPreview(){if(previewId)resetPreview();}
  function preview(item){
    const image=item.kind==='image',expanded=previewId===item.id;
    const hidden=!expanded&&(privateMode||(!image&&sensitive(item.text)));
    const thumb=image&&!hidden&&item.preview?'<img src="'+esc(item.preview)+'" alt="剪贴板图片">':icon(hidden?'hidden':image?'image':'text');
    const label=image?'图片':'文字';
    const title=hidden?label+'已隐藏':image?'图片':summary(item.text);
    const toggle=hidden||expanded||!image;
    const detail=expanded&&!image?'<p tabindex="0">'+esc(item.text)+'</p>':'';
    return `<div class="clip-thumb">${thumb}</div>
      <div class="clip-copy">${toggle?`<button data-op="preview" aria-expanded="${expanded}"><span>${expanded?'收起'+label:esc(title)}</span>${icon('down')}</button>`:'<b>图片</b>'}
        <small><span class="queue-state"></span><time>${date.format(item.updatedAt||item.createdAt)}</time>
        ${image?'':`<span>${item.text.length} 字</span>`}</small>${detail}</div>`;
  }
  function paintClipboard(){
    if(!snapshot)return;
    const {items,enabled}=snapshot;
    $('#clipEnabled').checked=enabled;
    $('[data-clip="clear"]').disabled=!items.length;
    const available=new Set(items.map(item=>item.id));
    if(!available.has(previewId))previewId=null;
    selection=selection.filter(id=>available.has(id));
    const filter=$('#clipSearch').value.trim().toLowerCase(),favorites=$('#clipFavorites').checked;
    const list=items.filter(i=>(!favorites||i.favorite)&&(!filter||(i.text||'图片').toLowerCase().includes(filter)));
    $('.clip-count').textContent=(filter||favorites?list.length+' / ':'')+items.length+' 条';
    const blank=filter||favorites?empty('search','没有匹配的记录','试试其他关键词，或查看全部记录。','<button data-clip="reset-filter">清除筛选</button>'):
      enabled?empty('clipboard','还没有复制记录','复制一段文字或一张图片，就会出现在这里。'):
      empty('clipboard','剪贴板记录已关闭','开启「记录剪贴板」后，新复制的文字与图片会保存在本机。');
    replaceRows($('#clipList'),list.map(item=>{
      const img=item.kind==='image';
      return `<article class="clip-row" data-id="${esc(item.id)}">
        <label class="clip-select"><input type="checkbox" aria-label="加入粘贴队列" data-select><small></small></label>
        ${preview(item)}
        <div class="clip-row-actions"><button data-op="copy" aria-live="polite">${icon('copy')}复制</button>
        ${img?'<button data-op="pin-current">'+icon('pin')+'钉住</button><button data-op="ocr" aria-controls="clipResult">'+icon('scan')+'提字</button>':''}
        <button data-op="favorite" aria-pressed="${!!item.favorite}" title="${item.favorite?'取消收藏':'收藏'}" aria-label="${item.favorite?'取消收藏':'收藏'}">${icon('star')}</button>
        <button data-op="delete" class="danger" title="删除" aria-label="删除">${icon('trash')}</button></div></article>`;
    }).join('')||blank);
    paintQueue();
  }
  function paintPins(){
    const {capturing,pins}=snapshot;
    $('#clipSnip').innerHTML=capturing?icon('stop')+'取消等待截图':icon('pin')+'选区截图并钉住';
    $('#clipSnip').setAttribute('aria-pressed',String(!!capturing));
    $('.clip-count').textContent=pins.length+' 张';
    replaceRows($('#pinList'),pins.map(pin=>`<article class="pin-row" data-id="${esc(pin.id)}">
      <img src="${esc(pin.item?.preview)}" alt="钉图预览">
      <div><div class="pin-info"><span>缩放 <b>${Math.round(pin.scale*100)}%</b></span><button data-op="open-pin">显示钉图</button></div>
      <label>透明度 <output>${Math.round(pin.opacity*100)}%</output><input data-opacity type="range" aria-label="钉图透明度" aria-valuetext="${Math.round(pin.opacity*100)}%" min=".15" max="1" step=".05" value="${pin.opacity}"></label>
      <div class="pin-actions"><button data-op="ocr" aria-controls="clipResult">提取文字</button><button data-op="translate">翻译</button><button data-op="delete-pin" class="danger">移除</button></div>
      </div></article>`).join('')||empty('pin','还没有钉图','钉住图片后，可以在这里调整透明度或提取文字。'));
  }
  function paste(event){
    const f=Array.from(event.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));
    if(f&&host&&page==='pin'){event.preventDefault();readFile(f);}
  }
  function readFile(file){
    if(!file?.type.startsWith('image/')||file.size>20*1024*1024)return message('请选择 20 MB 以内的图片','error');
    const target=host,reader=new FileReader();
    reader.onload=()=>{if(host===target)act('capture',{data:reader.result,mime:file.type},'图片已钉到桌面');};
    reader.onerror=()=>{if(host===target)message('无法读取图片','error');};
    reader.readAsDataURL(file);
  }
  async function change(event){
    const input=event.target,id=input.closest('[data-id]')?.dataset.id;
    if(input.id==='clipEnabled'){
      input.disabled=true;
      const ok=await act('set-enabled',{enabled:input.checked},input.checked?'已开启记录':'已停止记录，已有历史仍保留在本机');
      if(!ok)input.checked=!input.checked;
      input.disabled=false;
      return;
    }
    if(input.id==='clipFavorites')return resetPreview();
    if(input.id==='pinFile'){if(input.files[0])readFile(input.files[0]);input.value='';return;}
    if(input.matches('[data-select]')){
      selection=input.checked?[...selection,id]:selection.filter(key=>key!==id);
      if(!recognizing)message('');
      paintQueue();
    }
    if(input.matches('[data-opacity]')){
      const ok=await act('update-pin',{id,opacity:Number(input.value)});
      if(!ok&&host?.contains(input))paintPins();
    }
  }
  async function translate(){
    const text=$('#clipText').value.trim();
    if(!text)return message('请先填写或识别需要翻译的文字','error');
    if(confirm('将把文本框中的内容发送给 Google 翻译，并在默认浏览器中打开。继续吗？'))
      await act('translate-confirm',{text,confirm:true});
  }
  function updateRecognition(){
    for(const button of host.querySelectorAll('[data-op="ocr"],[data-op="translate"]')){
      const working=recognizing?.id===button.closest('[data-id]').dataset.id&&recognizing.op===button.dataset.op;
      button.setAttribute('aria-disabled',String(!!recognizing));
      if(working)button.setAttribute('aria-busy','true');
      else button.removeAttribute('aria-busy');
    }
  }
  function updateResult(){
    const text=$('#clipText').value;
    $('.clip-length').textContent=text.length+' 字';
    $('[data-clip="copy-text"]').disabled=$('[data-clip="send"]').disabled=!text.trim();
  }
  function dismissResult(restoreFocus=true){
    $('#clipResult').hidden=true;
    $('#clipText').value='';
    $('.clip-length').textContent='';
    if(restoreFocus){
      if(!recognizing)message('');
      const row=[...host.querySelectorAll('[data-id]')].find(row=>row.dataset.id===resultOrigin?.id);
      (row?.querySelector('[data-op="'+resultOrigin?.op+'"]')||$('#clipSearch')||$('#clipSnip')).focus();
    }
    resultOrigin=null;
  }
  async function click(event){
    const b=event.target.closest('[data-clip],[data-op]');
    if(!b)return;
    const op=b.dataset.clip||b.dataset.op,id=b.closest('[data-id]')?.dataset.id;
    if(op==='go-pin'||op==='go-clipboard')return window.EfficiencyTools.enter(op.slice(3));
    if(op==='privacy'){
      privateMode=!privateMode;
      b.setAttribute('aria-pressed',String(privateMode));
      b.title=privateMode?'恢复预览':'隐藏所有预览';
      b.innerHTML=icon(privateMode?'hidden':'eye');
      return resetPreview();
    }
    if(op==='preview'){
      previewId=previewId===id?null:id;
      return paintClipboard();
    }
    if(op==='reset-filter'){
      $('#clipSearch').value='';
      $('#clipFavorites').checked=false;
      $('#clipSearch').focus();
      return resetPreview();
    }
    if(op==='clear'){if(confirm('清空全部剪贴板记录和收藏？已钉住的图片会保留。'))await act('clear',{},'已清空历史');return;}
    if(op==='snip')return act(snapshot?.capturing?'cancel-capture':'snip');
    if(op==='queue'){
      if(snapshot?.queue.length)return act('cancel-queue');
      if(!selection.length)return message('请先按粘贴顺序勾选左侧条目');
      if(await act('queue',{ids:selection}))selection=[];
      return;
    }
    if(op==='dismiss')return dismissResult();
    if(op==='copy-text')return act('copy-text',{text:$('#clipText').value},'已复制识别结果');
    if(op==='copy'){
      if(!await act('copy',{id})||!b.isConnected)return;
      // Confirm at the clicked row, including when the toolbar is far above the viewport.
      clearTimeout(copyTimer);
      const restore=()=>{
        const previous=$('.clip-row-actions .copied');
        if(previous){previous.classList.remove('copied');previous.innerHTML=icon('copy')+'复制';}
      };
      restore();
      b.classList.add('copied');
      b.innerHTML=icon('check')+'已复制';
      copyTimer=setTimeout(restore,2000);
      return;
    }
    if(op==='send')return translate();
    if(op==='ocr'||op==='translate'){
      if(recognizing)return;
      const job={id,op};
      recognizing=job;
      updateRecognition();
      message('正在本机识别文字…');
      const result=await call('ocr',page==='pin'?{pinId:id}:{id});
      if(recognizing!==job)return;
      recognizing=null;
      updateRecognition();
      if(!result?.text?.trim())return message(result?.error||'没有识别到文字','error');
      resultOrigin={id,op};
      $('#clipText').value=result.text;
      updateResult();
      $('#clipResult').hidden=false;
      message('识别完成，可编辑后复制或翻译','success');
      $('#clipResult').scrollIntoView({block:'nearest'});
      $('#clipText').focus({preventScroll:true});
      if(op==='translate')await translate();
      return;
    }
    const feedback={'pin-current':'图片已钉到桌面','capture-system':'图片已钉到桌面',
      delete:'已删除记录','delete-pin':'已移除钉图','open-pin':'已显示钉图'};
    return act(op,{id},feedback[op]);
  }
  function leave(){
    request++;clearTimeout(scheduled);clearTimeout(messageTimer);clearTimeout(copyTimer);unsubscribe?.();unsubscribe=null;
    document.removeEventListener('paste',paste);
    window.removeEventListener('blur',concealPreview);
    host?.remove();host=null;snapshot=null;selection=[];lastStatus='';recognizing=null;resultOrigin=null;previewId=null;
  }
  return {render,leave,refresh};
})();
