'use strict';
window.EfficiencyTools=(()=>{
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);n.className=cls;if(txt!=null)n.textContent=txt;return n};
  const paths={
    stash:'M3 12 6 5h12l3 7v7H3ZM3 12h5l2 3h4l2-3h5M12 3v8m-3-3 3 3 3-3',
    clipboard:'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 11h6m-6 4h4',
    pin:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M10 6l8 8m-7-7-3 5-2 1 5 5 1-2 5-3m-8 2-4 4',
    search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
    wheel:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12 3v6m9 3h-6m-3 3v6m-3-9H3',
    disk:'M3 14 6 5h12l3 9M3 14h18v6H3zM6 17h.2m3 0h.2M9 11l2-2 2 1 3-3',
    residue:'M3 6h7l2 2h9v11H3ZM10 12l5 4m0-4-5 4',
    resources:'M3 4h18v16H3zM3 13h4l3-5 3 8 3-5 2 2h3',
    arrow:'m9 6 6 6-6 6',sliders:'M3 7h5m4 0h9M3 17h9m4 0h5M8 5h4v4H8zm4 10h4v4h-4z'
  };
  const info={
    stash:['万能暂存区','拖到屏幕边缘，集中复制、移动或压缩','文件 暂存 拖放 打包 ZIP'],
    clipboard:['超级剪贴板','搜索复制历史，收藏或按顺序粘贴','连续粘贴 OCR 文字 历史 clipboard'],
    pin:['截图悬浮钉图','置顶参考图，提取和翻译图片文字','钉图 贴图 翻译 截屏 OCR'],
    wheel:['快捷轮盘','长按鼠标侧键，打开常用操作和软件','鼠标 侧键 轮盘 操作 快捷'],
    disk:['磁盘空间时间线','看每天的可用空间，查找增长的目录','硬盘 磁盘 占用 大文件'],
    residue:['软件残留管理','核对卸载后留下的缓存和配置目录','卸载 软件 残留 回收站'],
    resources:['后台资源侦探','查看进程负载、读写和软件流量','进程 后台 流量 内存 CPU 磁盘'],
    search:['全局快捷搜索','搜索本机文件和应用，计算和换算单位','搜索 快捷键 换算 计算器 启动软件 文件']
  };
  const icon=key=>{const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),d=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');d.setAttribute('d',paths[key]);svg.append(d);return svg};
  const api=(op,payload)=>window.settingsAPI.tools('quick',op,payload);
  const btn=(cls,text,onclick)=>{const b=el('button',cls,text);b.type='button';b.onclick=onclick;return b};
  const surface=document.getElementById('etSurface'),nav=document.getElementById('etNav'),picker=document.getElementById('etSwitch');
  const showError=r=>{if(!r?.error)return false;window.__BS_CONTROL__?.showToast(r.error,true);return true};
  const launch=page=>api('show',{page}).then(showError);
  const keys=Object.keys(info);
  let current='',mounted=null;
  for(const k of keys)picker.add(new Option(info[k][0],k));
  picker.onchange=()=>enter(picker.value);
  document.getElementById('etAll').onclick=()=>enter();
  function group(title,ids,key){
    const col=el('section','et-group '+key),list=el('div','et-list');
    col.append(el('h2','',title),list);
    for(const id of ids){
      const [name,desc]=info[id];
      const row=btn('et-item','',()=>enter(id));row.dataset.tool=id;
      const iconBox=el('i','et-icon'),copy=el('span','et-text');iconBox.append(icon(id));copy.append(el('b','',name),el('small','',desc));
      row.append(iconBox,copy,icon('arrow'));list.append(row);
    }
    return col;
  }
  async function overview(host){
    host.className='et-overview';
    const bar=el('div','et-searchbar');
    const find=btn('et-launch','',()=>launch('search')),caption=el('span','');
    caption.append(el('b','','全局快捷搜索'),el('small','','找文件、打开软件，或输入算式和单位'));
    const kbd=el('kbd','','Alt + Space');
    const settings=btn('et-config','',()=>enter('search'));settings.title='管理搜索目录和测试换算';settings.setAttribute('aria-label',settings.title);settings.dataset.tool='search';settings.append(icon('sliders'),el('span','','搜索设置'));
    find.append(icon('search'),caption,kbd);
    bar.append(find,settings);
    const groups=el('div','et-groups');
    const daily=group('日常效率',['stash','clipboard','pin','wheel'],'daily'),computer=group('电脑管理',['disk','residue','resources'],'computer');
    const hint=el('div','et-hint');hint.append(el('kbd','','Ctrl + K'),el('span','','输入工具名称，也能直达这里。'));computer.append(hint);
    groups.append(daily,computer);host.append(bar,groups);
    const state=await api('state');kbd.textContent=state.hotkey?.replaceAll('+',' + ')||'点击打开';
  }
  function header(host,id,state){
    const title=el('header','et-head'),copy=el('div','');
    const key=id==='wheel'?state.wheelkey:state.hotkey;
    copy.append(el('h2','',info[id][0]),el('p','',key?'全局快捷键　'+key.replaceAll('+',' + '):'全局快捷键被占用，可从这里打开'));
    title.append(copy,btn('et-action','试用'+(id==='wheel'?'轮盘':'搜索'),()=>launch(id)));host.append(title);
  }
  async function quick(host,id){
    host.className='et-quick';
    let state=await api('state');if(!host.isConnected||showError(state))return;
    header(host,id,state);
    if(id==='search'){
      const demo=el('div','et-demo');host.append(demo);
      const search=window.QuickView.mountSearch(demo,api);mounted={leave:search.close};
      const card=el('section','et-folders'),head=el('div','et-row'),list=el('div','et-folders-list');
      function draw(){
        list.replaceChildren();
        state.extra.forEach((dir,index)=>{
          const row=el('div','et-row');row.append(el('span','',dir),btn('et-link','移出范围',async()=>{const r=await api('remove-folder',{index});if(!showError(r)){state=r;draw();search.refresh()}}));list.append(row);
        });
      }
      head.append(el('h3','','搜索范围'),btn('et-link','刷新索引',async()=>{await api('refresh');search.refresh();window.__BS_CONTROL__.showToast('下次搜索时重新读取目录')}),btn('et-action','添加文件夹',async()=>{const r=await api('add-folder');if(!showError(r)){state=r;draw();search.refresh()}}));
      card.append(head,el('p','','默认搜索开始菜单快捷方式、桌面、文档、下载和图片，最多再添加 6 个文件夹。只读取名称，索引仅保留在本次运行的内存中。'),list);draw();host.append(card);
      return;
    }
    const pane=el('div','et-wheel-grid'),preview=el('div','et-preview'),form=el('div','et-options');
    pane.append(preview,form);host.append(pane);
    const controls=el('div','et-row'),side=el('select','');
    side.setAttribute('aria-label','鼠标侧键');
    for(const [value,label] of [[0,'关闭'],[5,'后退侧键'],[6,'前进侧键']])side.add(new Option(label,String(value)));
    side.value=String(state.side);side.disabled=!state.mouse;
    side.onchange=async()=>{const r=await api('side',{side:Number(side.value)});if(!showError(r))state=r;side.value=String(state.side)};
    controls.append(el('b','','长按侧键'),side);
    const slots=el('div','et-slots');
    form.append(controls,el('p','',state.mouse?'按住约 0.4 秒呼出。侧键原有的前进或后退操作仍然有效。':'本机暂不支持读取侧键，可使用快捷键呼出。'),slots,btn('et-link','恢复默认位置',async()=>{state=await api('reset');drawWheel()}));
    function drawWheel(){
      preview.replaceChildren();slots.replaceChildren();
      window.QuickView.ring(preview,state.slots,i=>i<0?launch(id):slots.querySelectorAll('select')[i]?.focus(),'mini');
      state.slots.forEach((s,index)=>{
        const field=el('label',''),select=el('select','');
        field.append(el('span','',String(index+1).padStart(2,'0')),select);
        if(!s.action)select.add(new Option(s.label,'custom'));
        for(const [k,name] of Object.entries(state.commands))select.add(new Option(name,k));
        select.add(new Option('选择软件…','choose'));select.value=s.action||'custom';
        select.onchange=async()=>{if(select.value==='custom')return;const r=await api('slot',{index,action:select.value});if(!showError(r))state=r;drawWheel()};
        slots.append(field);
      });
    }
    drawWheel();
  }
  function leave(){mounted?.leave?.();mounted=null;surface.replaceChildren();current=''}
  function enter(page=''){
    leave();current=Object.hasOwn(info,page)?page:'';
    nav.hidden=!current;
    const host=el('div','et-host');surface.append(host);
    if(!current)return overview(host);
    picker.value=current;
    if(current==='search'||current==='wheel')return quick(host,current);
    mounted=current==='stash'?window.StashTools:['clipboard','pin'].includes(current)?window.ClipTools:window.SystemTools;
    mounted.render(host,current);
  }
  function back(){if(!current)return false;enter();return true}
  const commands=()=>['',...keys].map(key=>({kind:'工具',title:info[key]?.[0]||'效率工具',meta:key?'效率工具':'全部工具',search:info[key]?.join(' ')||'效率工具 工具箱 电脑管理',run:()=>window.__BS_CONTROL__.openPage(key?'tool-'+key:'tools')}));
  return {enter,leave,back,commands};
})();
