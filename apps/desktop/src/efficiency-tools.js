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
    plus:'M12 5v14M5 12h14',open:'M6 18 18 6M7 6h11v11',
    arrow:'m9 6 6 6-6 6',sliders:'M3 7h5m4 0h9M3 17h9m4 0h5M8 5h4v4H8zm4 10h4v4h-4z'
  };
  const info={
    stash:['万能暂存区','拖到屏幕边缘，集中复制、移动或压缩','文件 暂存 拖放 打包 ZIP'],
    clipboard:['超级剪贴板','搜索复制历史，收藏或按顺序粘贴','连续粘贴 OCR 文字 历史 clipboard'],
    pin:['截图悬浮钉图','置顶参考图，提取和翻译图片文字','钉图 贴图 翻译 截屏 OCR'],
    wheel:['快捷轮盘','用快捷键或鼠标侧键打开常用工具','鼠标 侧键 轮盘 操作 快捷'],
    disk:['磁盘空间时间线','查看可用空间变化，追踪增长的目录','硬盘 磁盘 占用 大文件'],
    residue:['软件残留管理','核对卸载后留下的缓存和配置目录','卸载 软件 残留 回收站'],
    resources:['后台资源侦探','查看进程负载、读写和软件流量','进程 后台 流量 内存 CPU 磁盘'],
    search:['全局快捷搜索','搜索本机文件和应用，计算和换算单位','搜索 快捷键 换算 计算器 启动软件 文件']
  };
  const icon=key=>{const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),d=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');d.setAttribute('d',paths[key]);svg.append(d);return svg};
  const api=async(op,payload)=>{
    try{return await window.settingsAPI.tools('quick',op,payload)}
    catch{return {error:'暂时无法连接快捷工具，请重试。'}}
  };
  const btn=(cls,text,onclick)=>{const b=el('button',cls,text);b.type='button';b.onclick=onclick;return b};
  const surface=document.getElementById('etSurface'),nav=document.getElementById('etNav'),picker=document.getElementById('etSwitch');
  const all=document.getElementById('etAll');
  const showError=r=>{if(!r?.error)return false;window.__BS_CONTROL__?.showToast(r.error,true);return true};
  const launch=page=>api('show',{page}).then(showError);
  const keys=Object.keys(info);
  let current='',mounted=null,overviewScroll=0;
  for(const k of keys)picker.add(new Option(info[k][0],k));
  picker.onchange=()=>enter(picker.value);
  all.replaceChildren(icon('arrow'),'全部工具');
  all.title='返回全部工具 (Esc)';all.onclick=()=>enter();
  all.setAttribute('aria-keyshortcuts','Escape');
  picker.setAttribute('aria-controls',surface.id);
  function group(title,ids,key){
    const col=el('section','et-group '+key),list=el('div','et-list');
    const heading=el('h2','',title);
    heading.id='et-'+key;col.setAttribute('aria-labelledby',heading.id);
    col.append(heading,list);
    for(const id of ids){
      const [name,desc]=info[id];
      const row=btn('et-item','',()=>enter(id));row.dataset.tool=id;
      const iconBox=el('i','et-icon'),copy=el('span','et-text');
      iconBox.append(icon(id));copy.append(el('b','',name),el('small','',desc));
      row.append(iconBox,copy,icon('arrow'));list.append(row);
    }
    return col;
  }
  async function showOverview(host,previous){
    host.className='et-overview';
    const bar=el('div','et-searchbar'),caption=el('span','et-text');
    const find=btn('et-launch','',()=>launch('search')),kbd=el('kbd','','…');
    caption.append(el('b','','全局快捷搜索'),el('small','','搜索本机文件与应用，计算或换算单位'));
    find.append(icon('search'),caption,kbd);
    const settings=btn('et-config','',()=>enter('search'));
    settings.title='管理搜索目录和测试换算';settings.setAttribute('aria-label','搜索设置');
    settings.dataset.tool='search';settings.append(icon('sliders'),el('span','','搜索设置'));
    bar.append(find,settings);
    const groups=el('div','et-groups');
    const daily=group('日常效率',['stash','clipboard','pin','wheel'],'daily');
    const computer=group('电脑管理',['disk','residue','resources'],'computer');
    const hint=el('div','et-hint');
    hint.append(el('kbd','','Ctrl + K'),el('span','','输入名称，直达工具'));computer.append(hint);
    groups.append(daily,computer);host.append(bar,groups);
    host.onkeydown=e=>{
      if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
      const step={ArrowUp:-1,ArrowDown:1,ArrowLeft:-1,ArrowRight:1}[e.key];
      if(!step)return;
      if(!e.target.matches('button'))return;
      e.preventDefault();
      const column=e.target.closest('.et-group');
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        if(!column)return (e.key==='ArrowLeft'?find:settings).focus();
        const target=e.key==='ArrowLeft'?daily:computer;
        const rows=target.querySelectorAll('.et-item');
        const index=[...column.querySelectorAll('.et-item')].indexOf(e.target);
        rows[Math.min(index,rows.length-1)].focus();
      }else{
        // Follow the visible column. In a single-column layout the two lists are consecutive.
        const stacked=daily.offsetTop!==computer.offsetTop;
        const list=stacked?groups:column||(e.target===settings?computer:daily);
        const start=stacked?[find,settings]:[list===computer?settings:find];
        const stops=[...start,...list.querySelectorAll('.et-item')];
        stops[(stops.indexOf(e.target)+step+stops.length)%stops.length].focus();
      }
    };
    if(previous){
      host.scrollTop=overviewScroll;
      host.querySelector('[data-tool="'+previous+'"]')?.focus();
    }
    const state=await api('state');
    if(!host.isConnected)return;
    kbd.textContent=state.hotkey?.replaceAll('+',' + ')||'点击打开';
    if(state.error)kbd.title=state.error;
  }
  function header(host,id,state){
    const title=el('header','et-head'),copy=el('div','et-heading');
    const key=id==='wheel'?state.wheelkey:state.hotkey;
    const action=btn('et-action','试用'+(id==='wheel'?'轮盘':'搜索'),()=>launch(id));
    action.append(icon('open'));
    copy.append(el('h2','',info[id][0]),key?el('kbd','',key.replaceAll('+',' + ')):el('p','','快捷键已被占用，可直接试用'));
    title.append(copy,action);host.append(title);
  }
  function searchSettings(host,state){
    const demo=el('div','et-demo');host.append(demo);
    const search=window.QuickView.mountSearch(demo,api);mounted={leave:search.close};
    const card=el('section','et-folders'),head=el('div','et-row'),list=el('div','et-folders-list');
    const count=el('span','et-count'),title=el('h3','','搜索范围');
    const add=btn('et-action','添加文件夹',()=>change('add-folder'));
    add.prepend(icon('plus'));title.append(count);
    title.id='etFolderTitle';card.setAttribute('aria-labelledby',title.id);
    count.setAttribute('aria-live','polite');
    async function change(op,index){
      if(card.ariaBusy==='true'||(op==='add-folder'&&state.extra.length>=6))return;
      card.ariaBusy='true';
      const r=await api(op,index==null?undefined:{index});
      if(!host.isConnected)return;
      card.removeAttribute('aria-busy');
      if(showError(r))return;
      const restore=list.contains(document.activeElement);
      if(op!=='refresh'){state=r;draw()}
      search.refresh();
      if(restore)(list.children[Math.min(index,list.children.length-1)]?.querySelector('button')||add).focus();
      if(op==='refresh')window.__BS_CONTROL__?.showToast('下次搜索时重新读取目录');
    }
    function draw(){
      list.replaceChildren();
      count.textContent=state.extra.length+' / 6';
      add.setAttribute('aria-disabled',String(state.extra.length>=6));
      add.title=state.extra.length>=6?'已添加 6 个文件夹，移出一个后可继续添加':'';
      state.extra.forEach((dir,index)=>{
        const row=el('div','et-row'),remove=btn('et-link','移出范围',()=>change('remove-folder',index));
        remove.setAttribute('aria-label','移出搜索范围 '+dir);
        row.append(el('span','',dir),remove);list.append(row);
      });
    }
    head.append(title,btn('et-link','刷新索引',()=>change('refresh')),add);
    card.append(head,el('p','','默认搜索开始菜单、桌面、文档、下载和图片。可再添加 6 个文件夹，名称索引仅保留在本次运行的内存中。'),list);
    draw();host.append(card);
  }
  function wheelSettings(host,state){
    const pane=el('div','et-wheel-grid'),preview=el('div','et-preview'),form=el('div','et-options');
    pane.append(preview,form);host.append(pane);
    const controls=el('div','et-row'),side=el('select','');
    side.setAttribute('aria-label','鼠标侧键');
    for(const [value,label] of [[0,'关闭'],[5,'后退侧键'],[6,'前进侧键']])side.add(new Option(label,String(value)));
    side.value=String(state.side);side.disabled=!state.mouse;
    side.onchange=async()=>{
      const r=await api('side',{side:Number(side.value)});
      if(!host.isConnected)return;
      if(!showError(r))state=r;
      side.value=String(state.side);
    };
    controls.append(el('b','','长按侧键'),side);
    const slots=el('div','et-slots'),label=el('div','et-row');
    const reset=btn('et-link','恢复默认位置',async()=>{
      const r=await api('reset');
      if(!host.isConnected||showError(r))return;
      state=r;drawWheel();
    });
    label.append(el('b','','快捷位置'),reset);
    const help=el('p','',state.mouse?'长按约 0.4 秒呼出轮盘，轻按仍可前进或后退。':'本机暂不支持读取侧键，可使用快捷键呼出。');
    help.id='etSideHelp';side.setAttribute('aria-describedby',help.id);
    slots.setAttribute('role','group');slots.setAttribute('aria-label','快捷位置');
    form.append(controls,help,label,slots);
    function drawWheel(){
      const focusIndex=[...slots.querySelectorAll('select')].indexOf(document.activeElement);
      preview.replaceChildren();slots.replaceChildren();
      window.QuickView.ring(preview,state.slots,i=>i<0?launch('wheel'):slots.querySelectorAll('select')[i]?.focus(),'mini');
      state.slots.forEach((s,index)=>{
        const field=el('label',''),select=el('select','');
        field.append(el('span','',String(index+1).padStart(2,'0')),select);
        select.setAttribute('aria-label','快捷位置 '+(index+1));select.title=s.label;
        if(!s.action){
          select.add(new Option('自选软件','custom'));
          field.append(el('small','',s.label));
        }
        for(const [k,name] of Object.entries(state.commands))select.add(new Option(name,k));
        select.add(new Option('选择软件…','choose'));select.value=s.action||'custom';
        select.onchange=async()=>{
          if(select.value==='custom')return;
          const r=await api('slot',{index,action:select.value});
          if(!host.isConnected)return;
          if(showError(r)){select.value=s.action||'custom';return}
          state=r;drawWheel();
        };
        slots.append(field);
      });
      if(focusIndex>=0)slots.querySelectorAll('select')[focusIndex].focus({preventScroll:true});
    }
    drawWheel();
  }
  async function quick(host,id){
    host.className='et-quick';
    const pending=el('div','et-state','正在读取设置…');
    pending.setAttribute('role','status');host.append(pending);
    const state=await api('state');
    if(!host.isConnected)return;
    if(state.error){
      pending.replaceChildren(el('span','',state.error),btn('et-link','重试',()=>enter(id)));
      return;
    }
    pending.remove();header(host,id,state);
    if(id==='search')searchSettings(host,state);
    else wheelSettings(host,state);
  }
  function leave(){mounted?.leave?.();mounted=null;surface.replaceChildren();current=''}
  function enter(page=''){
    const previous=current,overview=surface.querySelector('.et-overview');
    if(overview)overviewScroll=overview.scrollTop;
    leave();current=Object.hasOwn(info,page)?page:'';
    nav.hidden=!current;
    const host=el('div','et-host');surface.append(host);
    if(!current)return showOverview(host,previous);
    picker.value=current;
    if(document.activeElement!==picker)all.focus({preventScroll:true});
    if(current==='search'||current==='wheel')return quick(host,current);
    mounted=current==='stash'?window.StashTools:['clipboard','pin'].includes(current)?window.ClipTools:window.SystemTools;
    mounted.render(host,current);
    host.querySelector('#clipSearch')?.focus({preventScroll:true});
  }
  surface.parentElement.addEventListener('keydown',e=>{
    if(e.target.id==='clipSearch'&&e.key==='Escape'&&e.target.value){
      if(e.isComposing){e.stopPropagation();return}
      e.preventDefault();e.target.value='';e.target.dispatchEvent(new Event('input'));return;
    }
    if(e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='f')return;
    const input=surface.querySelector('.qs-input, #clipSearch');
    if(input){e.preventDefault();input.focus();input.select()}
  });
  function back(){if(!current)return false;enter();return true}
  const commands=()=>['',...keys].map(key=>({kind:'工具',title:info[key]?.[0]||'效率工具',meta:key?'效率工具':'全部工具',search:info[key]?.join(' ')||'效率工具 工具箱 电脑管理',run:()=>window.__BS_CONTROL__.openPage(key?'tool-'+key:'tools')}));
  return {enter,leave,back,commands};
})();
