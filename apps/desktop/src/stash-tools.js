'use strict';
(() => {
  const icon = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
  const paths = {
    file:'M6 3h8l4 4v14H6zM14 3v5h4M9 13h6M9 17h6',
    text:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
    image:'M4 4h16v16H4zM5 17l5-6 4 5 2-2 4 4M16 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
    star:'M12 3l2.7 5.6 6.3.9-4.6 4.5 1.1 6.3-5.5-3-5.5 3 1.1-6.3L3 9.5l6.3-.9z',
    box:'M9 5H6l-3 7v7h18v-7l-3-7h-3M3 12h5l2 3h4l2-3h5M12 3v8m-3-3 3 3 3-3',
    folder:'M3 18V5h7l2 2h8v3M3 19l3-9h16l-3 9Z',
    paste:'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 11h6m-6 4h4',
    refresh:'M20 10a8 8 0 1 0-.7 7M20 4v6h-6',
    copy:'M8 8h12v13H8zM15 5V3H4v13h1',
    move:'M3 6h6l2 2h10v11H3zM7 14h10m-3-3 3 3-3 3',
    zip:'M5 3h14v18H5zM11 3v3h2v3h-2v3h2m-3 2h4v3h-4z',
    check:'M5 12l5 5L19 7'
  };
  const size = n => n < 1024 ? n+' B' : n<1048576 ? (n/1024).toFixed(1)+' KB' :
    n<1073741824 ? (n/1048576).toFixed(1)+' MB' : (n/1073741824).toFixed(1)+' GB';
  const api = window.settingsAPI;
  let current, subscribed=false;
  function render(container) {
    if (!container) return;
    current?.leave();
    const root=document.createElement('section');
    root.className='stash-tool';
    root.innerHTML=`<div class="stash-head">
      <div class="stash-title">${icon(paths.box)}<h2>收纳箱</h2></div>
      <div class="stash-head-actions">
        <button type="button" data-s="toggle" aria-pressed="false" disabled>边缘暂存<span></span></button>
        <button type="button" data-s="refresh" title="刷新" aria-label="刷新">${icon(paths.refresh)}</button>
      </div></div>
      <p class="stash-note">拖出即可复制，移动或移除暂存副本不影响原文件。</p>
      <div class="stash-drop" tabindex="0" role="group" aria-label="拖入文件、图片或文字">
        <span class="stash-drop-icon">${icon(paths.box)}</span>
        <div class="stash-instructions"><strong>拖入文件、图片或文字</strong>
          <small>每次最多 100 个文件，单个不超过 512 MB。<span><kbd>Ctrl + V</kbd> 粘贴文字或截图</span></small>
        </div>
        <div class="stash-add">
          <button type="button" data-s="pick">${icon(paths.folder)}选择文件</button>
          <button type="button" data-s="paste">${icon(paths.paste)}粘贴剪贴板内容</button>
        </div><input type="file" data-s="input" multiple hidden>
      </div>
      <div class="stash-bar" hidden><span data-s="summary" aria-live="polite">正在读取…</span><div>
        <button type="button" data-s="all">全选</button><button type="button" data-s="clear">取消选择</button>
        <button type="button" data-s="copy" disabled>${icon(paths.copy)}复制到…</button>
        <button type="button" data-s="move" disabled>${icon(paths.move)}移动到…</button>
        <button type="button" data-s="compress" disabled>${icon(paths.zip)}压缩为 ZIP</button>
        <button type="button" data-s="remove" disabled>移除</button>
      </div></div>
      <p class="stash-status" data-s="status" role="status" aria-atomic="true"></p><div class="stash-list" data-s="list"></div>`;
    container.replaceChildren(root);
    const el = name => root.querySelector('[data-s="'+name+'"]');
    const selected = new Set();
    let items=[],enabled=false,confirmIds='',busy=false,statusTimer;
    const status = (text,bad=false,temporary=false) => {
      clearTimeout(statusTimer);
      el('status').textContent=text;
      el('status').classList.toggle('bad',bad);
      el('status').classList.toggle('confirm',!!confirmIds);
      if(temporary)statusTimer=setTimeout(()=>status(''),3500);
    };
    function cancelRemoval(){
      if(confirmIds) {confirmIds='';status('');}
    }
    const call = async (op,payload={}) => {
      const v=await api.tools('stash',op,payload);
      if(v?.error)throw Error(v.error);
      return v;
    };
    function buttons(){
      const bytes=items.reduce((sum,item)=>sum+(!selected.size||selected.has(item.id)?item.size:0),0);
      el('summary').textContent=(selected.size?'已选 '+selected.size+' / ':'共 ')+items.length+' 项 · '+size(bytes);
      el('summary').classList.toggle('active',selected.size>0);
      for(const op of ['copy','move','compress','remove','clear'])el(op).disabled=busy||!selected.size;
      el('all').disabled=busy||items.length===selected.size;
      el('remove').textContent=confirmIds?'确认移除':'移除';
      el('remove').classList.toggle('confirm',!!confirmIds);
      for(const op of ['pick','paste','toggle','refresh'])el(op).disabled=busy;
      root.setAttribute('aria-busy',String(busy));
    }
    function paint(data){
      if(!data?.items)return;
      items=data.items;enabled=data.enabled;
      el('toggle').title=enabled?'关闭右侧边缘暂存':'开启右侧边缘暂存';
      el('toggle').setAttribute('aria-pressed',String(enabled));
      const ids=new Set(items.map(x=>x.id));
      for(const id of selected)if(!ids.has(id)){selected.delete(id);cancelRemoval();}
      const list=el('list'),active=document.activeElement;
      const focusId=active.closest('.stash-item')?.dataset.id,focusClass=active.classList[0];
      const rows=document.createDocumentFragment();
      root.querySelector('.stash-bar').hidden=!items.length;
      if(!items.length)list.innerHTML=`<div class="stash-empty">${icon(paths.folder)}<strong>还没有暂存内容</strong>
        <span>${enabled?'将内容拖到屏幕右侧的暂存条，即可存入收纳箱。':'在上方添加内容，或开启边缘暂存，随时从桌面拖入。'}</span></div>`;
      for(const item of [...items].sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite))){
        const row=document.createElement('article');
        row.className='stash-item'+(selected.has(item.id)?' selected':'');
        row.dataset.kind=item.kind;
        row.dataset.id=item.id;
        row.draggable=true;
        row.innerHTML=`<button class="stash-check" type="button" aria-label="选择">${icon(paths.check)}</button>
          <span class="stash-item-icon">${icon(paths[item.kind]||paths.file)}</span>
          <div class="stash-item-copy"><b></b><small></small></div>
          <span class="stash-size"></span>
          <button class="stash-fav" type="button" aria-label="收藏">${icon(paths.star)}</button>
          <button class="stash-open" type="button"></button>`;
        row.querySelector('b').textContent=item.name;
        const kind={file:'文件',image:'图片',text:'文字'}[item.kind];
        row.querySelector('small').textContent=kind+(item.preview?' · '+item.preview.replace(/\s+/g,' ').slice(0,36):'');
        row.querySelector('.stash-size').textContent=size(item.size);
        row.querySelector('b').title=item.name;
        const check=row.querySelector('.stash-check'),fav=row.querySelector('.stash-fav'),open=row.querySelector('.stash-open');
        check.setAttribute('aria-label','选择 '+item.name);
        check.setAttribute('aria-pressed',String(selected.has(item.id)));
        check.onclick=()=>{
          if(busy)return;
          if(selected.has(item.id))selected.delete(item.id);else selected.add(item.id);
          row.classList.toggle('selected',selected.has(item.id));
          check.setAttribute('aria-pressed',String(selected.has(item.id)));
          cancelRemoval();buttons();
        };
        row.querySelector('.stash-item-copy').onclick=check.onclick;
        fav.classList.toggle('on',!!item.favorite);fav.setAttribute('aria-pressed',String(!!item.favorite));
        fav.title=item.favorite?'取消收藏':'收藏并置顶';
        fav.setAttribute('aria-label',fav.title+' '+item.name);
        fav.onclick=()=>operate('favorite',{id:item.id},()=>item.favorite?'已取消收藏':'已收藏并置顶');
        open.innerHTML=item.kind==='file'?icon(paths.folder)+'定位':icon(paths.copy)+'复制';
        open.title=item.kind==='file'?'在文件夹中定位副本':'复制到剪贴板';
        open.onclick=()=>operate('reveal',{id:item.id},()=>item.kind==='file'?'已定位暂存副本':'已复制到剪贴板');
        row.ondragstart=e=>{
          e.preventDefault();
          if(!busy)call('drag',{ids:selected.has(item.id)?[...selected]:[item.id]}).catch(e=>status(e.message,true));
        };
        rows.append(row);
      }
      if(items.length)list.replaceChildren(rows);
      if(focusId){
        const row=[...list.children].find(r=>r.dataset.id===focusId);
        row?.getElementsByClassName(focusClass)[0]?.focus({preventScroll:true});
      }
      buttons();
    }
    const refresh=()=>call('list').then(paint).catch(e=>status(e.message,true));
    async function operate(op,payload,message){
      if(busy)return;
      const origin=document.activeElement;
      const pending={
        compress:'正在准备 ZIP 压缩包…',remove:'正在移除 '+selected.size+' 个暂存副本…',
        copy:'正在准备复制…',move:'正在准备移动…',paste:'正在读取剪贴板…',
        'add-files':'正在暂存文件…','add-image':'正在暂存图片…','add-text':'正在暂存文字…'
      };
      busy=true;confirmIds='';buttons();status(pending[op]||'正在处理…');
      try{
        const data=await call(op,payload);
        paint(data);
        if(data.cancelled)status('已取消，暂存内容未变更。',false,true);
        else if(data.pending)status('清单已更新，仍有 '+data.pending+' 个暂存副本未能清理。',true);
        else status(message(data),false,true);
      }catch(e){status(e.message,true)}
      finally{
        busy=false;buttons();
        if(root.isConnected&&document.activeElement===document.body&&root.contains(origin)){
          (origin.disabled?el('pick'):origin).focus({preventScroll:true});
        }
      }
    }
    async function addFiles(files){
      try{
        const paths=await api.droppedPaths(files);
        const local=paths.filter(Boolean);
        if(local.length===files.length)return operate('add-files',{paths:local},v=>'已暂存 '+v.entries.length+' 个文件');
        if(files.length!==1||!files[0].type.startsWith('image/'))throw Error('请从文件管理器拖入文件，或单独粘贴一张截图。');
        const file=files[0];
        if(file.size>32*1024*1024)throw Error('图片不能超过 32 MB');
        const data=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('无法读取图片'));
          reader.readAsDataURL(file);
        });
        return operate('add-image',{data,name:file.name},()=> '图片已暂存');
      }catch(e){status(e.message,true)}
    }
    const drop=root.querySelector('.stash-drop');
    function dragging(on){
      if(drop.classList.contains('dragging')===on)return;
      drop.classList.toggle('dragging',on);
      drop.querySelector('strong').textContent=on?'松开即可暂存':'拖入文件、图片或文字';
    }
    root.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy';dragging(!busy)};
    root.ondragleave=e=>{if(!root.contains(e.relatedTarget))dragging(false)};
    root.ondrop=e=>{
      e.preventDefault();dragging(false);
      if(busy)return;
      const files=Array.from(e.dataTransfer.files);
      if(files.length)addFiles(files);
      else operate('add-text',{text:e.dataTransfer.getData('text/plain')},()=> '文字已暂存');
    };
    const paste=()=>operate('paste',{},()=> '剪贴板内容已暂存');
    const onPaste=e=>{
      if(!root.isConnected||e.defaultPrevented||e.target.closest?.('input,textarea,[contenteditable=true]'))return;
      e.preventDefault();paste();
    };
    document.addEventListener('paste',onPaste);
    el('pick').onclick=()=>el('input').click();
    el('input').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';if(files.length)addFiles(files)};
    el('paste').onclick=paste;
    el('refresh').onclick=()=>operate('list',{},()=> '收纳箱已刷新');
    el('toggle').onclick=()=>operate('set-enabled',{enabled:!enabled},v=>v.enabled?'已开启，可将内容拖到主屏幕右边缘的暂存条。':'已关闭边缘暂存');
    el('all').onclick=()=>{cancelRemoval();items.forEach(x=>selected.add(x.id));paint({items,enabled})};
    el('clear').onclick=()=>{confirmIds='';selected.clear();paint({items,enabled});status('')};
    for(const op of ['copy','move','compress'])el(op).onclick=()=>{
      const ids=[...selected];
      return operate(op,{ids},v=>op==='compress'?'已将 '+ids.length+' 项压缩至 '+v.file:
        (op==='copy'?'已复制 ':'已移动 ')+v.files.length+' 项，同名文件已自动编号。');
    };
    root.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||!confirmIds||e.isComposing)return;
      e.stopPropagation();e.preventDefault();cancelRemoval();buttons();
      el('remove').focus({preventScroll:true});
    });
    el('remove').onclick=()=>{
      const ids=[...selected];
      if(!confirmIds||confirmIds!==ids.join(',')){confirmIds=ids.join(',');buttons();return status('再次点击移除 '+ids.length+' 个暂存副本，原文件保留。按 Esc 取消。')}
      operate('remove',{ids},()=> '已移除 '+ids.length+' 个暂存副本，原文件保留。');
    };
    current={refresh,leave(){clearTimeout(statusTimer);document.removeEventListener('paste',onPaste);current=null}};
    if(!subscribed&&api.onStashChange){api.onStashChange(()=>current?.refresh());subscribed=true}
    refresh();return root;
  }
  window.StashTools={render,leave(){current?.leave()}};
})();
