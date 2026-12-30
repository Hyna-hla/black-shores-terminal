'use strict';
(()=>{
  function element(tag,cls,txt){const e=document.createElement(tag);e.className=cls;if(txt!==undefined)e.textContent=txt;return e}
  function mountSearch(host,call,standalone=false){
    const box=element('div','qs-box'),bar=element('label','qs-bar'),input=element('input','qs-input'),list=element('div','qs-list'),foot=element('div','qs-foot');
    input.placeholder='搜索文件、启动软件，或输入算式和单位';input.autocomplete='off';input.spellcheck=false;input.maxLength=140;
    input.setAttribute('aria-label',input.placeholder);
    bar.append(element('i','qs-glass'),input,element('kbd','','Enter'));
    box.append(bar,list,foot);host.append(box);
    const examples=['(28 + 12) × 0.8','2 GB 转 MB','86 °F 转 °C','12 英寸 转 厘米'];
    let mark=0,seq=0,wait,choices=[];
    function hint(text){
      foot.textContent=text;
      if(standalone)requestAnimationFrame(()=>{
        const content=Array.from(list.children).reduce((h,el)=>h+el.offsetHeight,0);
        void call('fit',{height:bar.offsetHeight+foot.offsetHeight+content+(!input.value.trim()?96:58)});
      });
    }
    function empty(){
      list.replaceChildren(element('p','qs-title','试试计算或换算'));
      const wrap=element('div','qs-eg');
      for(const sample of examples){const b=element('button','',sample);b.onclick=()=>{input.value=sample;input.focus();run()};wrap.append(b)}
      list.append(wrap);hint('按名称查找开始菜单、桌面、文档、下载、图片和自选目录');
    }
    function select(i){if(!choices.length)return;mark=(i+choices.length)%choices.length;choices.forEach((b,j)=>b.classList.toggle('focus',j===mark));choices[mark].scrollIntoView({block:'nearest'})}
    async function run(){
      const ticket=++seq,query=input.value.trim();
      clearTimeout(wait);choices=[];list.replaceChildren();
      if(!query){empty();return}
      hint('正在查找…');
      wait=setTimeout(async()=>{
        const r=await call('search',{query});
        if(!host.isConnected||ticket!==seq)return;
        if(r.error)return hint(r.error);
        const math=r.result!=null;
        const rows=math?[{name:r.result,path:'按回车复制结果',type:'math'}]:(r.items||[]);
        if(!rows.length)list.append(element('p','qs-none','没有匹配项，试试更短的名称或添加搜索目录。'));
        for(const row of rows){
          const b=element('button','qs-item'),title=element('div','qs-desc');
          title.append(element('strong','',row.name),element('small','',row.path));title.title=row.path;
          b.append(element('span','qs-type',math?'计算':row.type==='app'?'软件':'文件'),title,element('span','qs-go',math?'复制':row.reveal?'定位':'打开'));
          b.onclick=async ev=>{
            const result=await call(math?'copy':'open',math?{query}:{id:row.id,reveal:ev.shiftKey});
            if(result?.error)hint(result.error);else if(math)hint('已复制到剪贴板');
          };
          list.append(b);choices.push(b);
        }
        select(0);hint(math?'支持四则运算、百分比、长度、容量、重量、温度和时间':(r.partial?'已达索引上限，建议缩小搜索范围　':'')+'↑↓ 选择　Enter 打开　Shift + Enter 定位文件');
      },120);
    }
    input.oninput=run;
    input.onkeydown=e=>{
      if(e.isComposing)return;
      if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();select(mark+(e.key==='ArrowUp'?-1:1))}
      if(e.key==='Enter'&&choices[mark]){e.preventDefault();choices[mark].dispatchEvent(new MouseEvent('click',{shiftKey:e.shiftKey}))}
      if(e.key==='Escape'&&!standalone&&input.value){e.stopPropagation();input.value='';run()}
    };
    const focus=()=>{if(input.isConnected)input.focus()};
    empty();requestAnimationFrame(focus);window.addEventListener('focus',focus,{once:true});
    return {refresh:run,close:()=>{seq++;clearTimeout(wait);window.removeEventListener('focus',focus)}};
  }
  function ring(host,slots,onClick,extra=''){
    const wheel=element('div','qs-ring '+extra);
    const center=element('button','qs-hub',extra?'试用轮盘':'收起');
    center.onclick=()=>onClick(-1);wheel.append(center);
    slots.forEach((s,i)=>{
      const a=i*Math.PI/4,b=element('button','qs-spoke');
      b.style.left=(50+36*Math.sin(a))+'%';b.style.top=(50-36*Math.cos(a))+'%';
      b.title=s.label;b.append(element('small','',String(i+1).padStart(2,'0')),element('span','',s.label));b.onclick=()=>onClick(i);wheel.append(b);
    });
    host.append(wheel);
  }
  window.QuickView={mountSearch,ring};
  if(!window.quickAPI)return;
  const call=window.quickAPI.call,host=document.getElementById('quickRoot');
  const wheel=location.hash==='#wheel';
  document.body.className=wheel?'ring-mode':'find-mode';
  function close(){void call('close')}
  function choose(i){if(i<0)return close();call('slot',{index:i}).then(r=>{if(r?.error){const b=host.querySelector('.qs-hub');b.textContent='启动失败';b.title=r.error}})}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing)close();else if(wheel&&/^[1-8]$/.test(e.key))choose(+e.key-1)});
  if(wheel){call('state').then(state=>ring(host,state.slots,choose));document.body.onclick=e=>{if(!e.target.closest('button'))close()}}
  else mountSearch(host,call,true);
})();
