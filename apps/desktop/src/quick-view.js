'use strict';
(()=>{
  function element(tag,cls,txt){
    const e=document.createElement(tag);
    e.className=cls;
    if(tag==='button')e.type='button';
    if(txt!==undefined)e.textContent=txt;
    return e;
  }
  const ns='http://www.w3.org/2000/svg';
  function svgIcon(path,cls){
    const svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    svg.classList.add(cls);p.setAttribute('d',path);svg.append(p);return svg;
  }
  const composing=e=>e.isComposing||e.keyCode===229;
  let instance=0;
  function mountSearch(host,call,standalone=false){
    const box=element('div','qs-box'),bar=element('div','qs-bar'),input=element('input','qs-input');
    const list=element('div','qs-list'),content=element('div','qs-content'),results=element('div','qs-results');
    const foot=element('div','qs-foot'),status=element('span','qs-status'),keys=element('span','qs-keys');
    const clear=element('button','qs-clear');
    input.placeholder='搜索文件、应用或算式';input.autocomplete='off';input.spellcheck=false;input.maxLength=140;
    input.setAttribute('aria-label','搜索文件和应用，计算或换算单位');
    input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
    input.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown Enter Shift+Enter Control+u');
    results.id='qs-results-'+(++instance);
    results.setAttribute('role','listbox');results.setAttribute('aria-label','搜索结果');
    input.setAttribute('aria-controls',results.id);
    clear.title='清空搜索 (Ctrl + U)';clear.setAttribute('aria-label','清空搜索');
    clear.setAttribute('aria-keyshortcuts','Control+u');
    clear.append(svgIcon('M6 6l12 12M18 6 6 18','qs-cross'));
    bar.append(svgIcon('M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5','qs-glass'),input,clear);
    if(standalone){
      const esc=element('button','qs-key-esc','Esc');
      esc.title='关闭快捷搜索';esc.setAttribute('aria-label',esc.title);esc.setAttribute('aria-keyshortcuts','Escape');
      esc.onclick=()=>call('close');bar.append(esc);
    }
    status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
    foot.append(status,keys);list.append(content,results);box.append(bar,list,foot);host.append(box);
    let mark=0,seq=0,wait,loading,choices=[],scrolling=false;
    function fit(){
      list.style.maxHeight='';
      const frame=standalone?host.offsetHeight-list.clientHeight:0;
      let height=content.offsetHeight+results.offsetHeight;
      if(choices.length>1){
        // Match quick-tools.cjs. End at a complete option, never a lone group heading.
        const room=standalone?490-frame:list.clientHeight;
        const top=results.getBoundingClientRect().top,pad=parseFloat(getComputedStyle(results).paddingBottom);
        for(const row of choices){
          const bottom=Math.ceil(row.getBoundingClientRect().bottom-top+pad);
          if(bottom>room)break;
          height=bottom;
        }
        if(!standalone)list.style.maxHeight=height+'px';
      }
      if(standalone)void call('fit',{height:frame+height});
    }
    function hint(text,actions=[],kind=''){
      status.textContent=text;status.dataset.kind=kind;keys.replaceChildren();
      for(const [key,label] of actions){
        const pair=element('span','qs-key');
        pair.append(element('kbd',key==='Enter'?'qs-key-enter':'',key),label);
        keys.append(pair);
      }
      if(kind!=='loading')fit();
    }
    function setQuery(value){
      input.value=value;input.focus();run();
    }
    clear.onclick=()=>setQuery('');
    bar.onclick=e=>{if(!e.target.closest('button'))input.focus()};
    function empty(){
      const wrap=element('div','qs-eg');
      for(const sample of ['(28 + 12) × 0.8','2 GB 转 MB','86 °F 转 °C','12 英寸 转 厘米']){
        const b=element('button','qs-example',sample);
        b.onclick=()=>setQuery(sample);wrap.append(b);
      }
      content.append(element('p','qs-title','试试计算与换算'),wrap);
      hint(standalone?'按名称查找开始菜单、桌面、文档、下载、图片和自选目录':'支持四则运算、百分比和常用单位换算');
    }
    function message(title,detail=''){
      const body=element('div','qs-none');
      body.append(element('strong','',title));
      if(detail)body.append(element('span','',detail));
      content.replaceChildren(body);
    }
    function select(i,moveFocus=false,reveal=true){
      if(!choices.length)return;
      mark=(i+choices.length)%choices.length;
      choices.forEach((b,j)=>{
        b.classList.toggle('focus',j===mark);
        b.setAttribute('aria-selected',String(j===mark));b.tabIndex=j===mark?0:-1;
      });
      const item=choices[mark];
      input.setAttribute('aria-activedescendant',item.id);
      if(moveFocus)item.focus({preventScroll:true});
      if(!reveal)return;
      scrolling=false;
      // Keep the heading with the first option, without moving the surrounding settings page.
      const heading=item.previousElementSibling;
      const start=heading?.classList.contains('qs-group-head')?heading:item;
      const area=list.getBoundingClientRect(),top=start.getBoundingClientRect().top-6,bottom=item.getBoundingClientRect().bottom+6;
      if(top<area.top||bottom-top>area.height)list.scrollTop+=top-area.top;
      else if(bottom>area.bottom)list.scrollTop+=bottom-area.bottom;
    }
    // Let the wheel scroll natively. Once the active row leaves the viewport, move
    // Enter to the nearest visible result without stealing focus from the input.
    list.addEventListener('wheel',()=>{scrolling=true},{passive:true});
    list.onscroll=()=>{
      if(!scrolling||!choices.length||list.inert)return;
      const area=list.getBoundingClientRect(),current=choices[mark].getBoundingClientRect();
      if(current.bottom>area.top&&current.top<area.bottom)return;
      const bounds=choices.map(row=>row.getBoundingClientRect());
      const nearest=predicate=>current.bottom<=area.top?bounds.findIndex(predicate):bounds.findLastIndex(predicate);
      let next=nearest(rect=>rect.top>=area.top-1&&rect.bottom<=area.bottom+1);
      // A very long path can occupy the whole list on a narrow display.
      if(next<0)next=nearest(rect=>rect.bottom>area.top&&rect.top<area.bottom);
      if(next>=0)select(next,choices.includes(document.activeElement),false);
    };
    function resetList(){
      scrolling=false;list.inert=false;list.removeAttribute('aria-busy');list.scrollTop=0;
      results.hidden=true;results.replaceChildren();content.replaceChildren();
    }
    function render(r,query,ticket){
      resetList();
      if(r.error){
        message('搜索未完成',r.error);
        return hint('请检查搜索目录或稍后重试',[],'error');
      }
      const math=r.result!=null,rows=math?[{name:r.result}]:r.items||[];
      if(!rows.length){
        message('没有匹配项','试试更短的名称，或在搜索设置中添加文件夹。');
        return hint(r.partial?'索引已达上限，可缩小搜索范围':'0 项结果',[['Ctrl + U','清空']]);
      }
      results.hidden=false;input.setAttribute('aria-expanded','true');
      let group=results,kind,count,groupSize;
      for(const row of rows){
        const b=element('button',math?'qs-item qs-result':'qs-item');
        b.id=results.id+'-'+choices.length;b.setAttribute('role','option');
        if(math){
          const top=element('span','qs-result-top');
          top.append(element('span','qs-type','计算结果'),element('span','qs-go qs-result-copy','复制'));
          b.append(top,element('strong','qs-result-value',row.name),element('small','qs-result-expression',query));
        }else{
          const app=row.type==='app';
          if(kind!==row.type||group===results){
            kind=row.type;
            group=element('div','qs-group');
            const heading=element('div','qs-group-head',app?'软件':'文件');
            heading.id=results.id+'-group-'+choices.length;
            count=element('span','qs-group-count');groupSize=0;
            heading.append(count);group.append(heading);results.append(group);
            group.setAttribute('role','group');group.setAttribute('aria-labelledby',heading.id);
          }
          count.textContent=String(++groupSize);
          const title=element('span','qs-desc');
          title.append(element('strong','',row.name),element('small','',row.path));title.title=row.path;
          const icon=svgIcon(app?'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z':'M6 3h8l5 5v13H6zM14 3v6h5M9 13h7M9 17h5','qs-file-icon');
          b.append(icon,title,element('span','qs-go',row.reveal?'定位':'打开'));
        }
        const index=choices.length;
        b.onfocus=()=>{if(mark!==index)select(index)};
        b.onclick=async e=>{
          if(ticket!==seq||b.ariaBusy==='true')return;
          b.ariaBusy='true';
          const result=await call(math?'copy':'open',math?{query}:{id:row.id,reveal:e.shiftKey})
            .catch(()=>({error:math?'复制失败，请重试':'无法打开，请重试'}));
          if(ticket!==seq||!b.isConnected)return;
          b.removeAttribute('aria-busy');
          if(result?.error){
            if(math){b.classList.remove('copied');b.querySelector('.qs-go').textContent='复制'}
            return hint(result.error,[],'error');
          }
          if(math){
            b.classList.add('copied');b.querySelector('.qs-go').textContent='已复制';
            hint('已复制到剪贴板',[],'success');
          }else if(!standalone)hint(e.shiftKey||row.reveal?'已在文件夹中定位':'已打开',[],'success');
        };
        group.append(b);choices.push(b);
      }
      if(math)hint('计算与单位换算',[['Enter','复制结果']]);
      else hint(rows.length+' 项结果'+(r.partial?' · 索引已达上限':''),[['↑↓','选择'],['Enter','确认'],['Shift + Enter','定位']]);
      select(0);
    }
    function cancel(){
      seq++;clearTimeout(wait);clearTimeout(loading);
    }
    function run(){
      cancel();
      const ticket=seq,query=input.value.trim();
      choices=[];mark=0;
      clear.hidden=!input.value;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
      if(!query){resetList();empty();return}
      // Keep the previous layout through the debounce, but never activate a stale result.
      list.inert=true;list.setAttribute('aria-busy','true');
      loading=setTimeout(()=>{
        results.hidden=true;list.scrollTop=0;message('正在查找…');
        hint('本机搜索',[['Ctrl + U','清空']],'loading');
      },320);
      wait=setTimeout(async()=>{
        const r=await call('search',{query}).catch(()=>({error:'暂时无法连接快捷搜索。'}));
        if(ticket!==seq||!box.isConnected)return;
        clearTimeout(loading);render(r,query,ticket);
      },120);
    }
    input.oninput=e=>{if(!e.isComposing)run()};
    input.oncompositionstart=cancel;
    input.oncompositionend=run;
    box.onkeydown=e=>{
      if(composing(e)){if(e.key==='Escape')e.stopPropagation();return}
      if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='u')||(e.key==='Escape'&&!standalone&&input.value)){
        e.preventDefault();e.stopPropagation();setQuery('');return;
      }
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){
        const step=e.key==='ArrowUp'?-1:1;
        if(choices.length){e.preventDefault();select(mark+step,e.target!==input)}
        else if(!list.inert){
          const samples=[...content.querySelectorAll('.qs-example')],i=samples.indexOf(e.target);
          if(samples.length){e.preventDefault();samples[i<0?(step>0?0:samples.length-1):(i+step+samples.length)%samples.length].focus()}
        }
      }
      if(e.key==='Enter'&&choices[mark]&&(e.target===input||e.target===choices[mark])){
        e.preventDefault();
        if(!e.repeat)choices[mark].dispatchEvent(new MouseEvent('click',{shiftKey:e.shiftKey}));
      }
    };
    if(!standalone)window.addEventListener('resize',fit);
    input.focus({preventScroll:true});run();
    return {refresh:run,close:()=>{cancel();window.removeEventListener('resize',fit)}};
  }
  function ring(host,slots,onClick,extra=''){
    const wheel=element('div','qs-ring '+extra),dial=document.createElementNS(ns,'svg');
    wheel.setAttribute('role','group');wheel.setAttribute('aria-label',extra?'快捷轮盘预览':'快捷轮盘');
    dial.classList.add('qs-dial');dial.setAttribute('viewBox','0 0 200 200');dial.setAttribute('aria-hidden','true');
    // The eight sectors share one annular shape. The labels remain native buttons.
    for(let i=0;i<8;i++){
      const sector=document.createElementNS(ns,'path');
      sector.classList.add('qs-sector');sector.dataset.slot=String(i);
      sector.setAttribute('d','M62.88 10.38A97 97 0 0 1 137.12 10.38L112.25 70.44A32 32 0 0 0 87.75 70.44Z');
      sector.setAttribute('transform','rotate('+(i*45)+' 100 100)');
      sector.onpointerenter=()=>preview(i);sector.onclick=()=>onClick(i);dial.append(sector);
    }
    const pointer=document.createElementNS(ns,'circle');
    pointer.classList.add('qs-pointer');pointer.setAttribute('cx','100');pointer.setAttribute('cy','63');pointer.setAttribute('r','1.6');
    dial.append(pointer);wheel.append(dial);
    const label=extra?'试用轮盘':'收起',center=element('button','qs-hub');
    const caption=element('span','',label);center.append(caption);
    center.setAttribute('aria-label',extra?'试用快捷轮盘':'收起快捷轮盘');
    center.onclick=()=>onClick(-1);wheel.append(center);
    function preview(i){
      wheel.classList.toggle('has-preview',i>=0);
      dial.querySelectorAll('.qs-sector').forEach((sector,index)=>sector.classList.toggle('active',index===i));
      pointer.setAttribute('transform','rotate('+(i*45)+' 100 100)');
      caption.textContent=i>=0?slots[i].label:label;
      caption.scrollTop=0;
      center.classList.toggle('qs-custom',i>=0&&!slots[i].action);
      center.title=i>=0?slots[i].label:'';
    }
    const spokes=slots.map((s,i)=>{
      const a=i*Math.PI/4,b=element('button','qs-spoke');
      if(!s.action)b.classList.add('qs-custom');
      b.style.left=(50+35*Math.sin(a))+'%';b.style.top=(50-35*Math.cos(a))+'%';
      b.title=s.label;b.append(element('small','',String(i+1).padStart(2,'0')),element('span','',s.label));
      if(!extra)b.setAttribute('aria-keyshortcuts',String(i+1));
      b.onclick=()=>onClick(i);b.onpointerenter=b.onfocus=()=>preview(i);wheel.append(b);
      return b;
    });
    center.onpointerenter=center.onfocus=()=>preview(-1);
    wheel.onpointerleave=()=>preview(spokes.indexOf(document.activeElement));
    wheel.onfocusout=e=>{if(!wheel.contains(e.relatedTarget))preview(-1)};
    wheel.onkeydown=e=>{
      if(composing(e)||e.altKey||e.ctrlKey||e.metaKey)return;
      const step={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[e.key];
      if(!step)return;
      e.preventDefault();
      const i=spokes.indexOf(e.target);
      spokes[i<0?(step>0?0:7):(i+step+8)%8].focus();
    };
    host.append(wheel);
    if(!extra)center.focus({preventScroll:true});
  }
  window.QuickView={mountSearch,ring};
  if(!window.quickAPI)return;
  const call=window.quickAPI.call,host=document.getElementById('quickRoot'),root=document.documentElement;
  const wheel=location.hash==='#wheel';
  document.body.className=wheel?'ring-mode':'find-mode';
  host.setAttribute('aria-label',wheel?'快捷轮盘':'快捷搜索');
  function preferences(){
    try{
      root.dataset.theme=localStorage.getItem('omni-ui-theme')==='paper'?'paper':'qinglan';
      const tone=localStorage.getItem('omni-ui-qinglan-tone');
      root.dataset.tone=['low','bright'].includes(tone)?tone:'soft';
      const level=localStorage.getItem('omni-ui-motion');
      root.dataset.motion=['off','reduced'].includes(level)?level:'full';
    }catch{}
  }
  preferences();
  window.addEventListener('storage',e=>{
    if(!e.key||['omni-ui-theme','omni-ui-qinglan-tone','omni-ui-motion'].includes(e.key))preferences();
  });
  function close(){void call('close')}
  async function choose(i){
    if(i<0)return close();
    const r=await call('slot',{index:i}).catch(()=>({error:'请稍后重试'}));
    if(r?.error){
      const b=host.querySelector('.qs-hub');
      if(b){b.firstChild.textContent='启动失败';b.title=r.error}
    }
  }
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||composing(e))return;
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(wheel&&!e.repeat&&/^[1-8]$/.test(e.key)){choose(+e.key-1);return}
    if(e.key!=='Tab')return;
    // Only the independent popup traps focus. The embedded search is part of the settings page.
    const stops=[...host.querySelectorAll('input,button')].filter(b=>b.tabIndex>=0&&!b.disabled&&!b.closest('[inert]')&&b.getClientRects().length);
    const first=stops[0],last=stops.at(-1);
    if(!stops.includes(document.activeElement)||document.activeElement===(e.shiftKey?first:last)){
      e.preventDefault();(e.shiftKey?last:first)?.focus();
    }
  });
  if(wheel){
    call('state').catch(()=>({error:'暂时无法连接快捷轮盘'})).then(state=>{
      if(!state.error)return ring(host,state.slots,choose);
      const b=element('button','qs-failure','轮盘加载失败，点击关闭');
      b.title=state.error;b.onclick=close;host.append(b);b.focus();
    });
    document.body.onclick=e=>{if(!e.target.closest('button,.qs-sector'))close()};
  }else mountSearch(host,call,true);
})();
