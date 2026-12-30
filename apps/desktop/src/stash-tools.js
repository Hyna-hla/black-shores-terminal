'use strict';
(() => {
  const icon = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
  const paths = {file:'M6 3h8l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',text:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',image:'M4 4h16v16H4zM7 16l3-4 3 3 2-2 3 3M8 9h.1',star:'M12 3l2.7 5.6 6.3.9-4.6 4.5 1.1 6.3-5.5-3-5.5 3 1.1-6.3L3 9.5l6.3-.9z'};
  const size = n => n < 1024 ? n+' B' : n<1048576 ? (n/1024).toFixed(1)+' KB' : (n/1048576).toFixed(1)+' MB';
  const api = window.settingsAPI;
  let current, subscribed=false;
  function render(container) {
    if (!container) return;
    current?.leave();
    const root=document.createElement('section');
    root.className='stash-tool';
    root.innerHTML='<div class="stash-head"><div><h2>万能暂存区</h2><p>可直接拖出本地副本。移动和移除只影响副本，原文件保留在原处。</p></div><div class="stash-head-actions"><button type="button" data-s="toggle">开启边缘暂存</button><button type="button" data-s="refresh" aria-label="刷新">↻</button></div></div>'+
      '<div class="stash-drop" tabindex="0"><span class="stash-drop-icon">'+icon('M12 4v11m-4-4 4 4 4-4M5 19h14')+'</span><strong>拖入文件、图片或文字</strong><small>每次最多 100 个文件，单个文件不超过 512 MB。按 Ctrl + V 粘贴文字或截图。</small><div><button type="button" data-s="pick">选择文件</button><button type="button" data-s="paste">粘贴剪贴板内容</button></div><input type="file" data-s="input" multiple hidden></div>'+
      '<div class="stash-bar"><span data-s="summary">正在读取…</span><div><button type="button" data-s="all">全选</button><button type="button" data-s="clear">取消选择</button><button type="button" data-s="copy" disabled>复制到…</button><button type="button" data-s="move" disabled>移动到…</button><button type="button" data-s="compress" disabled>压缩为 ZIP</button><button type="button" data-s="remove" disabled>移除</button></div></div><p class="stash-status" data-s="status" role="status"></p><div class="stash-list" data-s="list"></div>';
    container.replaceChildren(root);
    const el = name => root.querySelector('[data-s="'+name+'"]');
    const selected = new Set();
    let items=[],enabled=false,confirmIds='',busy=false;
    const status = (text,bad=false) => {el('status').textContent=text;el('status').classList.toggle('bad',bad)};
    const call = async (op,payload={}) => {
      const v=await api.tools('stash',op,payload);
      if(v?.error)throw Error(v.error);
      return v;
    };
    function buttons(){
      el('summary').textContent=items.length+' 项 · 已选 '+selected.size+' 项';
      for(const op of ['copy','move','compress','remove','clear'])el(op).disabled=busy||!selected.size;
      el('all').disabled=busy||items.length===selected.size;
      el('remove').textContent=confirmIds?'确认移除':'移除';
      for(const op of ['pick','paste','toggle'])el(op).disabled=busy;
    }
    function paint(data){
      if(!data?.items)return;
      items=data.items;enabled=data.enabled;
      el('toggle').textContent=enabled?'关闭右侧边缘暂存':'开启右侧边缘暂存';
      el('toggle').setAttribute('aria-pressed',String(enabled));
      const ids=new Set(items.map(x=>x.id));
      for(const id of selected)if(!ids.has(id))selected.delete(id);
      const list=el('list');list.replaceChildren();
      if(!items.length)list.innerHTML='<div class="stash-empty">还没有暂存内容</div>';
      for(const item of [...items].sort((a,b)=>Number(b.favorite)-Number(a.favorite))){
        const row=document.createElement('article');
        row.className='stash-item'+(selected.has(item.id)?' selected':'');
        row.draggable=true;
        row.innerHTML='<button class="stash-check" type="button" aria-label="选择"></button><span class="stash-item-icon">'+icon(paths[item.kind]||paths.file)+'</span><div class="stash-item-copy"><b></b><small></small></div><button class="stash-fav" type="button" aria-label="收藏">'+icon(paths.star)+'</button><button class="stash-open" type="button"></button>';
        row.querySelector('b').textContent=item.name;
        row.querySelector('small').textContent=({file:'文件',image:'图片',text:'文字'}[item.kind])+' · '+size(item.size)+(item.preview?' · '+item.preview:'');
        row.title=item.preview||item.name;
        const check=row.querySelector('.stash-check'),fav=row.querySelector('.stash-fav'),open=row.querySelector('.stash-open');
        check.setAttribute('aria-label','选择 '+item.name);
        check.setAttribute('aria-pressed',String(selected.has(item.id)));
        check.onclick=()=>{
          if(busy)return;
          if(selected.has(item.id))selected.delete(item.id);else selected.add(item.id);
          row.classList.toggle('selected',selected.has(item.id));
          check.setAttribute('aria-pressed',String(selected.has(item.id)));
          confirmIds='';buttons();
        };
        row.querySelector('.stash-item-copy').onclick=check.onclick;
        fav.classList.toggle('on',item.favorite);fav.setAttribute('aria-pressed',String(item.favorite));
        fav.onclick=()=>operate('favorite',{id:item.id},()=>item.favorite?'已取消收藏':'已收藏并置顶');
        open.textContent=item.kind==='file'?'定位':'复制';
        open.onclick=()=>operate('reveal',{id:item.id},()=>item.kind==='file'?'已定位暂存副本':'已复制到剪贴板');
        row.ondragstart=e=>{
          e.preventDefault();
          if(!busy)call('drag',{ids:selected.has(item.id)?[...selected]:[item.id]}).catch(e=>status(e.message,true));
        };
        list.append(row);
      }
      buttons();
    }
    const refresh=()=>call('list').then(paint).catch(e=>status(e.message,true));
    async function operate(op,payload,message){
      if(busy)return;
      busy=true;confirmIds='';buttons();status('正在处理…');
      try{
        const data=await call(op,payload);
        paint(data);
        if(data.cancelled)status('已取消');
        else if(data.pending)status('操作已完成，有 '+data.pending+' 个暂存副本未能清理。',true);
        else status(message(data));
      }catch(e){status(e.message,true)}
      finally{busy=false;buttons()}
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
    root.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';drop.classList.add('dragging')};
    root.ondragleave=e=>{if(!root.contains(e.relatedTarget))drop.classList.remove('dragging')};
    root.ondrop=e=>{
      e.preventDefault();drop.classList.remove('dragging');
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
    el('paste').onclick=paste;el('refresh').onclick=refresh;
    el('toggle').onclick=()=>operate('set-enabled',{enabled:!enabled},v=>v.enabled?'已开启，可将内容拖到主屏幕右边缘的暂存条。':'已关闭边缘暂存');
    el('all').onclick=()=>{confirmIds='';items.forEach(x=>selected.add(x.id));paint({items,enabled})};
    el('clear').onclick=()=>{confirmIds='';selected.clear();paint({items,enabled});status('')};
    for(const op of ['copy','move','compress'])el(op).onclick=()=>operate(op,{ids:[...selected]},v=>op==='compress'?'已生成 '+v.file:(op==='copy'?'已复制 ':'已移动 ')+v.files.length+' 项，同名文件已自动编号。');
    el('remove').onclick=()=>{
      const ids=[...selected];
      if(!confirmIds||confirmIds!==ids.join(',')){confirmIds=ids.join(',');buttons();return status('再次点击确认移除 '+ids.length+' 个暂存副本，原始文件保留。')}
      operate('remove',{ids},()=> '已移除暂存副本');
    };
    current={refresh,leave(){document.removeEventListener('paste',onPaste);current=null}};
    if(!subscribed&&api.onStashChange){api.onStashChange(()=>current?.refresh());subscribed=true}
    refresh();return root;
  }
  window.StashTools={render,leave(){current?.leave()}};
})();
