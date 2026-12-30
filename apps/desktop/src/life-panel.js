'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const d=document.createElement('dialog');
  d.id='lifeDialog';
  d.setAttribute('aria-labelledby','lifeTitle');
  d.innerHTML='<header><div><small>BLACK SHORES　/　LIFE</small><h2 id="lifeTitle">生活联动</h2></div><button id="lifeClose" aria-label="关闭">×</button></header>'+
    '<nav><button data-life="today">此刻</button><button data-life="devices">连接设备</button><button data-life="travel">跨屏接力</button></nav>'+
    '<div class="lifeBody">'+
    '<section id="today"><div id="moment"><div id="momentPic"></div><div><small id="momentWho">同行伙伴</small><p id="momentLine"></p></div></div>'+
    '<div class="lifeLine"><b>设备读数</b><small id="lifeStamp"></small><button id="lifeRefresh">刷新</button></div>'+
    '<div id="sensors"></div><div id="offlineLife"><p>接入电脑或家庭传感器后，点读数就能请伙伴播报。</p><button id="lifeGo">去连接设备</button></div>'+
    '<div class="lifeLine"><b>生活情景试玩</b><small>无需设备，不改变真实读数</small></div>'+
    '<div class="lifeExamples"><button data-example="home">回到家</button><button data-example="steps">步数达标</button><button data-example="light">熄灯休息</button></div>'+
    '<p id="lifeRule"></p></section>'+
    '<section id="devices" hidden><div class="lifeLine"><b>这台电脑</b><label>读取本机状态 <input type="checkbox" id="localRead"></label></div>'+
    '<p>供电、空闲时间、内存和处理器负载。有电池时显示剩余电量。每 15 秒在本机更新。</p>'+
    '<div class="lifeLine"><b>生活提醒</b><label>允许伙伴主动提醒 <input type="checkbox" id="lifeAlerts"></label></div>'+
    '<p>连续使用电脑 45 分钟、设备电量低、步数达标、开门、回家或关灯时，伙伴会回应。专注期间保持安静。</p>'+
    '<div class="lifeLine"><label>每日步数目标 <input type="number" id="stepGoal" min="100" max="100000" step="100"></label><button id="saveLife">保存偏好</button></div>'+
    '<hr><div class="lifeLine"><b>Home Assistant</b><small id="haStatus"></small></div>'+
    '<p>在网关个人资料的「安全」中创建长期访问令牌。只读取下方列出的实体，每分钟更新。令牌通过系统加密后保存在本机。</p>'+
    '<form id="haForm" autocomplete="off"><div class="haPair"><label>网关地址<input id="haURL" required type="url" placeholder="http://homeassistant.local:8123"></label>'+
    '<label>长期访问令牌<input id="haToken" autocomplete="new-password" type="password" maxlength="4096"></label></div>'+
    '<div id="haList"></div><button id="addEntity" type="button">＋ 添加实体</button><p>用「开发者工具 → 状态」里的实体 ID。手环需已把数据同步到这个网关。</p>'+
    '<div class="lifeLine"><button type="button" id="haOff">断开并忘记</button><button class="lifePrimary">验证并连接</button></div></form></section>'+
    '<section id="travel" hidden><div id="travelArt"><span>电脑</span><svg viewBox="0 0 154 50" width="150" height="50"><path d="M4 36Q77 -15 150 36" stroke="currentColor" stroke-dasharray="3 5" stroke-width="2" fill="none"/><path d="M77 0Q79 14 92 15Q79 17 77 30Q75 17 62 15Q75 14 77 0" fill="#f4b14b"/></svg><span>家庭屏</span></div>'+
    '<h3 id="travelTitle">把主宠接到另一块屏幕</h3>'+
    '<p>手机、平板或家庭屏需在同一个可信局域网，能打开网页。只在你开启接力后临时开放一个地址，使用局域网 HTTP，不提供家庭数据、令牌和聊天记录。</p>'+
    '<div id="travelStart"><label>选择本机网卡<select id="lifeNetwork"></select></label><button id="sendScreen" class="lifePrimary">生成两分钟配对码</button></div>'+
    '<div id="travelRun" hidden><span id="travelAddress"></span><strong id="travelPin"></strong><p id="travelInfo"></p><button id="returnScreen">结束接力</button></div>'+
    '<p>在另一台设备输入显示的地址和配对码。加载完成后，电脑上的主宠暂时离开。点「送回电脑」或断线约 18 秒后，主宠会回来。</p></section>'+
    '</div><footer role="status" id="lifeStatus"></footer>';
  document.body.append(d);
  let timer,requestId=0,writing=false,dirty=false,photo='',generation=0;
  const types={auto:'自动识别',steps:'步数',heart:'心率',battery:'电量',temperature:'温度',humidity:'湿度',door:'门窗',presence:'到家',light:'灯光',motion:'人体感应',power:'功率',other:'只读数'};
  const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
  function message(text,bad=false){$('lifeStatus').textContent=text;$('lifeStatus').classList.toggle('bad',bad)}
  function tab(name){
    for(const b of d.querySelectorAll('[data-life]')){
      const on=b.dataset.life===name;
      b.setAttribute('aria-pressed',String(on));$(b.dataset.life).hidden=!on;
    }
    d.querySelector('.lifeBody').scrollTop=0;
    message('');
  }
  function add(item={}){
    const box=$('haList');if(box.children.length>=8)return;
    const row=node('div',''),id=node('input',''),kind=node('select',''),del=node('button','×');
    id.value=item.id||'';id.placeholder='sensor.band_steps';id.setAttribute('aria-label','实体 ID');id.required=true;
    for(const [v,t] of Object.entries(types))kind.add(new Option(t,v));
    kind.value=item.kind||'auto';kind.setAttribute('aria-label','数据类型');
    del.type='button';del.setAttribute('aria-label','移除该实体');
    del.onclick=()=>{row.remove();$('addEntity').disabled=false;if(!box.children.length)add()};
    row.append(id,kind,del);box.append(row);
    $('addEntity').disabled=box.children.length>=8;
  }
  function settings(v){
    $('localRead').checked=v.local;$('lifeAlerts').checked=v.alerts;$('stepGoal').value=v.goal;
    $('haURL').value=v.ha?.base||'';$('haToken').value='';
    $('haToken').placeholder=v.ha?'留空沿用当前网关的令牌':'仅在此处填写';
    $('haList').replaceChildren();
    for(const item of v.ha?.items||[{}])add(item);
    $('haOff').hidden=!v.ha;
  }
  function paint({view:v,session:r,networks},init){
    if(init)settings(v);
    const info=window.__BS_CONTROL__?.getSnapshot();
    const c=info?.characters.find(c=>c.id===info.current.character);
    if(c&&photo!==c.id){
      photo=c.id;$('momentWho').textContent=c.name+'　·　此刻';
      window.settingsAPI.getPortrait(c.id).then(url=>{
        if(!url||photo!==c.id)return;
        const img=document.createElement('img');img.alt='';img.src=url;$('momentPic').replaceChildren(img);
      }).catch(()=>{});
    }
    const count=v.items.filter(i=>i.ok).length;
    $('lifeBrief').textContent=r?.status==='away'?'接力中　›':count?count+' 项读数　›':'管理设备　›';
    $('momentLine').textContent=v.demo||v.log[0]?.text||(count?'我在看着这些设备。想听哪个，点一下就好。':'我可以在你回家时迎接你，也可以在关灯后陪你安静一会儿。');
    $('lifeRule').textContent=v.alerts?'已开启生活提醒。相同设备的自动回应至少间隔 20 分钟。':'主动提醒已关闭。可以在「连接设备」里开启。';
    $('lifeStamp').textContent=v.at&&v.items.length?new Date(v.at).toLocaleTimeString('zh-CN',{hour12:false}):'未连接';
    $('offlineLife').hidden=!!v.items.length;
    $('lifeRefresh').disabled=!v.items.length;
    $('haStatus').textContent=v.ha?v.ha.items.length+' 个实体 · 每分钟更新':'按需连接';
    const root=$('sensors');
    for(const [i,s] of v.items.entries()){
      let b=root.children[i];
      if(!b){
        b=node('button','');b.append(node('small',''),node('strong',''));root.append(b);
      }
      b.dataset.kind=s.kind;b.title=s.name+' · '+s.id;
      b.firstChild.textContent=s.name;b.lastChild.textContent=s.label;
      b.disabled=!s.ok;b.onclick=()=>call('ask',s.id);
    }
    while(root.children.length>v.items.length)root.lastChild.remove();
    const net=$('lifeNetwork');
    if((!dirty||init)&&net!==document.activeElement&&net.dataset.list!==JSON.stringify(networks)){
      net.dataset.list=JSON.stringify(networks);
      const value=net.value;net.replaceChildren();
      for(const n of networks)net.add(new Option(n.name+'　'+n.ip,n.ip));
      if(networks.some(n=>n.ip===value))net.value=value;
      if(!net.length)net.add(new Option('未找到局域网地址',''));
    }
    $('sendScreen').disabled=!net.value;
    $('travelStart').hidden=!!r;$('travelRun').hidden=!r;
    $('travelTitle').textContent=r?.status==='away'?'伙伴已到达另一块屏幕':r?'等待另一块屏幕':'把主宠接到另一块屏幕';
    if(r){
      $('travelAddress').textContent=r.code?r.url:'';
      $('travelPin').textContent=r.code;
      $('travelInfo').textContent=r.status==='away'?'接力中 · 轻触家庭屏上的伙伴可以互动。':r.code?'配对码还剩 '+Math.max(0,Math.ceil((r.deadline-Date.now())/1000))+' 秒':'配对成功，伙伴正在出发。';
    }
  }
  async function call(op='view',payload,init=false){
    if(writing)return;
    const key=generation,request=++requestId;
    writing=op!=='view';
    if(writing)d.setAttribute('aria-busy','true');
    if(op!=='view')message('请稍候…');
    try{
      const r=await window.settingsAPI.life(op,payload);
      if(key!==generation||request!==requestId)return;
      if(r.error)return message(r.error,true);
      const home=op==='attach'||op==='flags';
      if(home)tab('today');
      paint(r,init||op==='attach'||op==='detach');
      if(r.view.error)message(r.view.error,true);
      else if(op!=='view'||init)message(({attach:'已连接，只读取所选实体。',detach:'已断开并清除保存的令牌。',flags:'偏好已保存。',refresh:'读数已刷新。',recall:'伙伴已回到电脑。'})[op]||'');
    }catch{if(key===generation)message('暂时无法读取设备状态。',true)}
    finally{
      if(request===requestId){
        writing=false;d.removeAttribute('aria-busy');
        if(key!==generation&&d.open)call('view',null,true);
      }
    }
  }
  $('openLife').onclick=async()=>{
    if(d.open)return;
    d.showModal();dirty=false;tab('today');const g=generation;await call('view',null,true);
    if(d.open&&g===generation)timer=setInterval(()=>{if(!document.hidden)call()},2000);
  };
  $('lifeClose').onclick=()=>d.close();
  d.onclose=()=>{clearInterval(timer);$('haToken').value='';generation++};
  d.onkeydown=e=>e.stopPropagation();
  for(const b of d.querySelectorAll('[data-life]'))b.onclick=()=>tab(b.dataset.life);
  $('lifeGo').onclick=()=>tab('devices');
  $('lifeNetwork').onchange=()=>dirty=true;
  $('lifeRefresh').onclick=()=>call('refresh');
  $('saveLife').onclick=()=>call('flags',{local:$('localRead').checked,alerts:$('lifeAlerts').checked,goal:Number($('stepGoal').value)});
  $('addEntity').onclick=()=>add();
  $('haForm').onsubmit=e=>{
    e.preventDefault();
    const items=Array.from($('haList').children,row=>({id:row.firstChild.value,kind:row.children[1].value}));
    call('attach',{base:$('haURL').value,token:$('haToken').value,items});
  };
  $('haOff').onclick=()=>call('detach');
  $('sendScreen').onclick=()=>call('screen',$('lifeNetwork').value);
  $('returnScreen').onclick=()=>call('recall');
  for(const b of d.querySelectorAll('[data-example]'))b.onclick=()=>call('demo',b.dataset.example);
})();

