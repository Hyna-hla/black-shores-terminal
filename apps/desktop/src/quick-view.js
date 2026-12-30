'use strict';
(()=>{
  function element(tag,cls,txt){const e=document.createElement(tag);e.className=cls;if(txt!==undefined)e.textContent=txt;return e}
  function svgIcon(path,cls){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add(cls);p.setAttribute('d',path);svg.append(p);return svg;
  }
  function mountSearch(host,call,standalone=false){
    const box=element('div','qs-box'),bar=element('label','qs-bar'),input=element('input','qs-input'),list=element('div','qs-list'),foot=element('div','qs-foot');
    input.placeholder='搜索文件、启动软件，或输入算式和单位';input.autocomplete='off';input.spellcheck=false;input.maxLength=140;
    input.setAttribute('aria-label',input.placeholder);
    const keys=element('span','qs-keys');
    keys.append(element('kbd','qs-key-enter','Enter'),element('kbd','qs-key-esc','Esc'));
    bar.append(svgIcon('M10.8 4a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6Zm0-1.8a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2ZM16.9 16.9l4.5 4.5', 'qs-glass'),input,keys);
    foot.setAttribute('role','status');foot.setAttribute('aria-live','polite');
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
      for(const sample of examples){const b=element('button','qs-example',sample);b.onclick=()=>{input.value=sample;input.focus();b.classList.add('used');run()};wrap.append(b)}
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
          const b=element('button',math?'qs-item qs-result':'qs-item');
          if(math){
            const top=element('div','qs-result-top');
            top.append(element('span','qs-type','计算'),element('span','qs-go','复制'));
            b.append(top,element('strong','qs-result-value',String(row.name)),element('small','qs-result-expression','原表达式 · '+query),element('span','qs-result-copy','点击或按 Enter 复制'));
          }else{
            const title=element('div','qs-desc');
            title.append(element('strong','',row.name),element('small','',row.path));title.title=row.path;
            b.append(element('span','qs-type',row.type==='app'?'软件':'文件'),title,element('span','qs-go',row.reveal?'定位':'打开'));
          }
          b.onclick=async ev=>{
            const result=await call(math?'copy':'open',math?{query}:{id:row.id,reveal:ev.shiftKey});
            if(result?.error)hint(result.error);
            else if(math){
              b.classList.add('copied');
              b.querySelector('.qs-go').textContent='已复制';
              b.querySelector('.qs-result-copy').textContent='已复制到剪贴板';
              hint('已复制到剪贴板');
            }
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
    const ns='http://www.w3.org/2000/svg',dial=document.createElementNS(ns,'svg');
    dial.classList.add('qs-dial');dial.setAttribute('viewBox','0 0 200 200');dial.setAttribute('aria-hidden','true');dial.setAttribute('focusable','false');
    const point=(angle,radius)=>{const rad=(angle-90)*Math.PI/180;return [100+radius*Math.cos(rad),100+radius*Math.sin(rad)]};
    for(let i=0;i<8;i++){
      const [x1,y1]=point(i*45-22.5,92),[x2,y2]=point(i*45+22.5,92),sector=document.createElementNS(ns,'path');
      sector.classList.add('qs-sector');sector.dataset.slot=String(i);sector.setAttribute('d',`M100 100 L${x1.toFixed(2)} ${y1.toFixed(2)} A92 92 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`);dial.append(sector);
    }
    for(let i=0;i<8;i++){
      const line=document.createElementNS(ns,'line');line.classList.add('qs-divider');line.setAttribute('x1','100');line.setAttribute('y1','10');line.setAttribute('x2','100');line.setAttribute('y2','190');line.setAttribute('transform',`rotate(${i*45} 100 100)`);dial.append(line);
    }
    for(const radius of [42,78,92]){const circle=document.createElementNS(ns,'circle');circle.classList.add('qs-circle');circle.setAttribute('cx','100');circle.setAttribute('cy','100');circle.setAttribute('r',String(radius));dial.append(circle)}
    const pointer=document.createElementNS(ns,'path');pointer.classList.add('qs-pointer');pointer.setAttribute('d','M100 18 106 96 100 90 94 96Z');dial.append(pointer);
    wheel.append(dial);
    const center=element('button','qs-hub',extra?'试用轮盘':'收起');
    center.onclick=()=>onClick(-1);wheel.append(center);
    const preview=i=>{
      wheel.classList.toggle('has-preview',i>=0);
      dial.querySelectorAll('.qs-sector').forEach((sector,index)=>sector.classList.toggle('active',index===i));
      pointer.style.transform=i<0?'':'rotate('+(i*45)+'deg)';
      center.textContent=i>=0?slots[i].label:(extra?'试用轮盘':'收起');
      center.title=i>=0?slots[i].label:'';
    };
    center.addEventListener('pointerenter',()=>preview(-1));
    slots.forEach((s,i)=>{
      const a=i*Math.PI/4,b=element('button','qs-spoke');
      b.style.left=(50+36*Math.sin(a))+'%';b.style.top=(50-36*Math.cos(a))+'%';
      b.title=s.label;b.append(element('small','',String(i+1).padStart(2,'0')),element('span','',s.label));b.onclick=()=>onClick(i);wheel.append(b);
      b.addEventListener('pointerenter',()=>preview(i));
      b.addEventListener('focus',()=>preview(i));
      b.addEventListener('blur',()=>{if(!wheel.querySelector(':focus'))preview(-1)});
    });
    wheel.addEventListener('mouseleave',()=>preview(-1));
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
