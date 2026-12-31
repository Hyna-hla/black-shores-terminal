'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const d=document.createElement('dialog');
  d.id='lifeDialog';
  d.setAttribute('aria-labelledby','lifeTitle');
  const paths={
    powerSource:'M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4',
    battery:'M4 6h14q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM22 10v4M7 10v4m4-4v4m4-4v4',
    idle:'M21 12a9 9 0 1 1-9-9M12 7v5l3 2M17 3h4l-4 4h4',
    ram:'M3 6h18q1 0 1 1v9H2V7q0-1 1-1ZM6 10v2m4-2v2m4-2v2m4-2v2M5 16v3m4-3v3m6-3v3m4-3v3',
    cpu:'M7 5h10q2 0 2 2v10q0 2-2 2H7q-2 0-2-2V7q0-2 2-2ZM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
    steps:'M4 8C3 4 6 1 8 3c2 2 2 6 1 8H5ZM5 14h4v1a2 2 0 1 1-4 0ZM20 12c1-4-2-7-4-5-2 2-2 6-1 8h4ZM15 18h4v1a2 2 0 1 1-4 0Z',
    heart:'M20 5c-2-2-6-2-8 1C8 1 2 4 2 9c0 4 6 9 10 12 4-3 10-8 10-12q0-2-2-4ZM5 12h4l2-4 2 8 2-4h4',
    temperature:'M9 5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0ZM12 10v8m6-12h3m-3 4h2',
    humidity:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13ZM9 16q0 2 3 2',
    door:'M4 21h16M6 21V3h12v18M14 12h.2M9 3v18',
    presence:'M2 11l10-8 10 8M5 9v11h5v-6h4v6h5V9',
    light:'M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8ZM10 21h4M10 10l2 2 2-2m-2 2v5',
    motion:'M15 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM5 13l2-4 5-1 4 4h4M12 8l-2 6 5 2 2 5M10 14l-2 4-4 3',
    power:'M14 2 4 14h7l-1 8 10-13h-7Z',
    other:'M2 13h5l3-8 4 14 3-6h5',
    moon:'M20 15A9 9 0 0 1 9 3a9.4 9.4 0 1 0 11 12ZM18 3v6m-3-3h6',
    refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
    copy:'M8 8h12v13H8zM15 5V3H3v13h2',
    check:'m4 12 5 5L20 6',
    close:'M5 5l14 14M19 5 5 19',
    pc:'M3 4h18v13H3zM12 17v4m-5 0h10',
    tablet:'M6 2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM11 18h2',
    link:'M9 15l6-6M10 6l2-2a5.7 5.7 0 0 1 8 8l-2 2M14 18l-2 2a5.7 5.7 0 0 1-8-8l2-2',
    star:'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z'
  };
  const icon=name=>'<svg class="lifeIcon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+(Object.hasOwn(paths,name)?paths[name]:paths.other)+'"/></svg>';
  d.innerHTML=`
    <header>
      <h2 id="lifeTitle">生活联动</h2>
      <button id="lifeClose" aria-label="关闭">${icon('close')}</button>
    </header>
    <nav aria-label="生活联动页面">
      <button data-life="today" aria-controls="today">${icon('other')}此刻</button>
      <button data-life="devices" aria-controls="devices">${icon('link')}连接设备</button>
      <button data-life="travel" aria-controls="travel">${icon('tablet')}跨屏接力</button>
    </nav>
    <div class="lifeBody">
      <section id="today">
        <div id="moment">
          <div id="momentPic" aria-hidden="true">${icon('star')}</div>
          <div><small id="momentWho">同行伙伴</small><p id="momentLine" aria-live="polite"></p></div>
        </div>
        <div class="lifeLine"><b>设备读数</b><small id="lifeStamp"></small><button id="lifeRefresh">${icon('refresh')}<span>刷新</span></button></div>
        <div id="sensors"></div>
        <div id="offlineLife"><p>接入电脑或家庭传感器后，点读数就能请伙伴播报。</p><button id="lifeGo">去连接设备</button></div>
        <div class="lifeLine"><b>生活情景试玩</b><small>无需设备，不改变真实读数</small></div>
        <div class="lifeExamples">
          <button data-example="home">${icon('presence')}回到家</button>
          <button data-example="steps">${icon('steps')}步数达标</button>
          <button data-example="light">${icon('moon')}熄灯休息</button>
        </div>
        <p id="lifeRule"></p>
      </section>
      <section id="devices" hidden>
        <div class="lifePrefs">
          <div class="lifeLine"><b>这台电脑</b><label>读取本机状态 <input type="checkbox" id="localRead"></label></div>
          <p>每 15 秒在本机更新供电、空闲时间、内存和处理器负载。有电池时显示剩余电量。</p>
          <div class="lifeLine"><b>生活提醒</b><label>允许伙伴主动提醒 <input type="checkbox" id="lifeAlerts"></label></div>
          <p>连续使用电脑 45 分钟、电量低、步数达标、开门、回家或关灯时，伙伴会回应。专注期间保持安静。</p>
          <div class="lifeLine"><label>每日步数目标 <input type="number" id="stepGoal" min="100" max="100000" step="100"></label><button id="saveLife">保存偏好</button></div>
        </div>
        <form id="haForm" autocomplete="off">
          <div class="lifeLine"><b>Home Assistant</b><small id="haStatus" role="status"></small></div>
          <p>在网关个人资料的「安全」中创建令牌。令牌加密保存在本机，每分钟仅读取所选实体。</p>
          <div class="haPair">
            <label>网关地址<input id="haURL" required type="url" placeholder="http://homeassistant.local:8123"></label>
            <label>长期访问令牌<input id="haToken" autocomplete="new-password" type="password" maxlength="4096" spellcheck="false"></label>
          </div>
          <div class="lifeLine lifeEntities"><b>读取实体</b><small id="haChanges"></small></div>
          <div id="haList"></div>
          <div class="lifeEntityHelp"><button id="addEntity" type="button">＋ 添加实体</button>
            <p>实体 ID 见「开发者工具 → 状态」。手环需先将数据同步到网关。</p></div>
          <div class="lifeLine"><button type="button" id="haOff">断开并忘记</button><button class="lifePrimary">验证并连接</button></div>
        </form>
      </section>
      <section id="travel" hidden>
        <div id="travelArt" aria-hidden="true">
          <span>${icon('pc')}电脑</span>
          <svg viewBox="0 0 180 24" width="180" height="24" fill="none">
            <path d="M3 12h170m-7-7 7 7-7 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span>${icon('tablet')}家庭屏</span>
        </div>
        <h3 id="travelTitle">把主宠接到另一块屏幕</h3>
        <p>请让两台设备连入同一可信局域网。临时 HTTP 地址仅用于接力，不提供家庭数据、令牌和聊天记录。</p>
        <div id="travelStart">
          <label>选择本机网卡<select id="lifeNetwork"></select></label>
          <button id="sendScreen" class="lifePrimary">生成两分钟配对码</button>
        </div>
        <div id="travelRun" hidden>
          <div id="travelPair">
            <div class="lifeAddress"><span id="travelAddress"></span><button id="travelCopy">${icon('copy')}复制地址</button></div>
            <small>在另一台设备上打开地址，输入配对码</small>
            <strong id="travelPin" aria-label="配对码"></strong>
          </div>
          <p id="travelInfo" role="timer"></p>
          <div class="lifePairActions">
            <button id="refreshPair" hidden title="生成新地址和配对码，旧地址和配对码将失效">${icon('refresh')}刷新配对码</button>
            <button id="returnScreen">结束接力</button>
          </div>
        </div>
        <p>加载完成后，主宠会暂时离开电脑。点「送回电脑」或断线约 18 秒后，主宠会回来。</p>
      </section>
    </div>
    <footer role="status" id="lifeStatus"></footer>`;
  document.body.append(d);
  let timer,requestId=0,writing=false,dirty=false,photo='',generation=0,view;
  const types={auto:'自动识别',steps:'步数',heart:'心率',battery:'电量',temperature:'温度',humidity:'湿度',door:'门窗',presence:'到家',light:'灯光',motion:'人体感应',power:'功率',other:'只读数'};
  const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
  function message(text,bad=false){$('lifeStatus').textContent=text;$('lifeStatus').classList.toggle('bad',bad)}
  function tab(name){
    for(const b of d.querySelectorAll('[data-life]')){
      const on=b.dataset.life===name;
      b.setAttribute('aria-pressed',String(on));$(b.dataset.life).hidden=!on;
    }
    d.dataset.page=name;
    d.querySelector('.lifeBody').scrollTop=0;
    updateTravel();
    message('');
  }
  function add(item={}){
    const box=$('haList');if(box.children.length>=8)return;
    const row=node('div',''),id=node('input',''),kind=node('select',''),del=node('button',''),state=node('small','');
    id.value=item.id||'';id.placeholder='sensor.band_steps';id.setAttribute('aria-label','实体 ID');id.required=true;
    id.spellcheck=false;
    for(const [v,t] of Object.entries(types))kind.add(new Option(t,v));
    kind.value=item.kind||'auto';kind.setAttribute('aria-label','数据类型');
    del.type='button';del.innerHTML=icon('close');del.title='移除该实体';del.setAttribute('aria-label',del.title);
    del.onclick=()=>{
      const next=row.nextElementSibling||row.previousElementSibling;
      row.remove();$('addEntity').disabled=false;if(!box.children.length)add();
      gateway();
      (next||box.firstElementChild).firstElementChild.focus();
    };
    row.append(id,kind,state,del);box.append(row);
    $('addEntity').disabled=box.children.length>=8;
  }
  function gateway(){
    if(!view)return;
    const saved=view.ha?.items||[],status=$('haStatus');
    const readings=new Map(view.items.map(item=>[item.id,item]));
    const online=saved.filter(item=>readings.get(item.id)?.ok).length;
    const label=!view.ha?'未连接':view.busy?'正在更新':view.error&&online===saved.length?'更新失败':
      `${online} / ${saved.length} 个实体在线`;
    if(status.textContent!==label)status.textContent=label;
    status.toggleAttribute('data-connected',!!view.ha&&online===saved.length&&!view.error);
    const rows=Array.from($('haList').children);
    let edited=!!view.ha&&rows.length!==saved.length;
    for(const [index,row] of rows.entries()){
      const [input,kind,state]=row.children,id=input.value.trim();
      const original=saved.find(item=>item.id===id),reading=readings.get(id);
      const changed=original&&original.kind!==kind.value;
      if((view.ha||id)&&(id!==saved[index]?.id||changed))edited=true;
      const text=!id?'待填写':!original?'新增':changed?'类型已改':reading?.label||'待读取';
      if(state.textContent!==text)state.textContent=text;
      row.toggleAttribute('data-edited',!!id&&(!original||changed));
    }
    $('haChanges').textContent=(edited?'有未保存的修改 · ':'')+rows.length+' / 8';
  }
  $('haList').addEventListener('input',gateway);
  function settings(v){
    $('localRead').checked=v.local;$('lifeAlerts').checked=v.alerts;$('stepGoal').value=v.goal;
    $('haURL').value=v.ha?.base||'';$('haToken').value='';
    $('haToken').placeholder=v.ha?'留空沿用当前网关的令牌':'仅在此处填写';
    $('haList').replaceChildren();
    for(const item of v.ha?.items||[{}])add(item);
    $('haOff').hidden=!v.ha;
  }
  function sensors(items,init){
    const root=$('sensors');
    for(const [i,s] of items.entries()){
      let b=root.children[i];
      if(!b){
        b=node('button','');
        b.append(node('span',''),node('small',''),node('strong',''),node('span',''));
        b.firstChild.className='lifeSensorIcon';
        b.lastChild.className='lifeChange';
        b.onclick=()=>call('ask',b.dataset.sensor);
        root.append(b);
      }
      const changed=b.dataset.sensor!==s.id||b.dataset.kind!==s.kind;
      if(changed){
        b.dataset.kind=s.kind;b.dataset.sensor=s.id;
        b.firstChild.innerHTML=icon(s.kind);
      }
      const [,name,value,previous]=b.children;
      if(init||changed||!s.ok||b.disabled)previous.textContent='';
      else if(value.textContent!==s.label)previous.textContent='上次 '+value.textContent;
      if(name.textContent!==s.name)name.textContent=s.name;
      if(value.textContent!==s.label)value.textContent=s.label;
      const delta=previous.textContent?' · '+previous.textContent:'';
      b.title=s.name+' · '+s.label+delta+' · '+s.id;
      b.disabled=!s.ok;
      b.setAttribute('aria-label',(s.ok?'请伙伴播报，':'')+s.name+'，'+s.label+delta);
      b.toggleAttribute('data-low',s.ok&&s.kind==='battery'&&s.value<=20&&!s.charging);
    }
    while(root.children.length>items.length)root.lastChild.remove();
  }
  const hidden=()=>document.hidden||document.documentElement.hasAttribute('data-window-hidden');
  let countdown,session,copyTimer;
  const copied='接力地址已复制。',selected='地址已选中，按 Ctrl + C 复制。';
  const renewed='新地址和配对码已生成，请在另一台设备上打开新地址。';
  const expired='配对码已过期，请重新生成。';
  function resetCopy(){
    clearTimeout(copyTimer);
    const button=$('travelCopy');
    if(button.hasAttribute('data-copied')){
      button.removeAttribute('data-copied');button.innerHTML=icon('copy')+'复制地址';
    }
    if([copied,selected].includes($('lifeStatus').textContent))message('');
  }
  function samePair(a,b){
    return a?.status==='waiting'&&b?.status==='waiting'&&a.code===b.code&&a.url===b.url&&a.deadline===b.deadline;
  }
  function updateTravel(){
    clearTimeout(countdown);
    const r=session;
    $('travelStart').hidden=!!r;$('travelRun').hidden=!r;
    const title=r?.status==='away'?'伙伴已到达另一块屏幕':r?'等待另一块屏幕':'把主宠接到另一块屏幕';
    if($('travelTitle').textContent!==title)$('travelTitle').textContent=title;
    const waiting=r?.status==='waiting';
    const remaining=waiting?Math.max(0,Math.ceil((r.deadline-Date.now())/1000)):0;
    const visible=d.open&&!hidden()&&!$('travel').hidden;
    // Only the public address and the short-lived six digits belong in this card.
    const valid=waiting&&typeof r.code==='string'&&/^\d{6}$/.test(r.code)&&
      /^http:\/\/(?:\d{1,3}\.){3}\d{1,3}:\d{1,5}$/.test(r.url)&&Number.isFinite(r.deadline);
    const show=visible&&valid&&remaining>0;
    $('travelPair').hidden=!show;
    $('refreshPair').hidden=!show;
    const address=show?r.url:'',code=show?r.code:'';
    if($('travelAddress').textContent!==address)$('travelAddress').textContent=address;
    if($('travelPin').textContent!==code){
      const pin=$('travelPin');
      pin.replaceChildren();
      if(code)pin.append(node('span',code.slice(0,3)),node('span',code.slice(3)));
      pin.setAttribute('aria-label',code?'配对码 '+code.split('').join(' '):'配对码');
    }
    if(!show){
      resetCopy();
      if($('lifeStatus').textContent===renewed)message('');
    }
    const info=$('travelInfo');
    info.toggleAttribute('data-expiring',waiting&&remaining<=15);
    if(!r){info.textContent='';return}
    if(!waiting)info.textContent=r.status==='away'?'接力中 · 轻触家庭屏上的伙伴可以互动。':'配对成功，伙伴正在出发。';
    else if(!valid)info.textContent='暂时无法显示配对码，请结束接力后重试。';
    else if(!remaining)info.textContent=expired;
    else {
      const clock=[Math.floor(remaining/60),remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
      info.textContent='配对码剩余时间　'+clock;
      if(visible){
        countdown=setTimeout(updateTravel,Math.max(40,r.deadline-Date.now()-(remaining-1)*1000+8));
      }
    }
  }
  function paint({view:v,session:r,networks},init){
    view=v;
    if(init)settings(v);
    const info=window.__BS_CONTROL__?.getSnapshot();
    const c=info?.characters.find(c=>c.id===info.current.character);
    if(c&&photo!==c.id){
      photo=c.id;$('momentWho').textContent=c.name+'　·　此刻';
      $('momentPic').innerHTML=icon('star');
      window.settingsAPI.getPortrait(c.id).then(url=>{
        if(!url||photo!==c.id)return;
        const img=document.createElement('img');img.alt='';img.src=url;$('momentPic').replaceChildren(img);
      }).catch(()=>{});
    }
    const count=v.items.filter(i=>i.ok).length;
    $('lifeBrief').textContent=r?.status==='away'?'接力中　›':count?count+' 项读数　›':'管理设备　›';
    const line=v.demo||v.log[0]?.text||(count?'我在看着这些设备。想听哪个，点一下就好。':'我可以在你回家时迎接你，也可以在关灯后陪你安静一会儿。');
    if($('momentLine').textContent!==line)$('momentLine').textContent=line;
    $('lifeRule').textContent=v.alerts?'已开启生活提醒。相同设备的自动回应至少间隔 20 分钟。':'主动提醒已关闭。可以在「连接设备」里开启。';
    $('lifeStamp').textContent=v.at&&v.items.length?'更新于 '+new Date(v.at).toLocaleTimeString('zh-CN',{hour12:false}):'未连接';
    $('offlineLife').hidden=!!v.items.length;
    $('lifeRefresh').disabled=!v.items.length||v.busy;
    $('lifeRefresh').hidden=!v.items.length;
    gateway();
    sensors(v.items,init);
    const net=$('lifeNetwork');
    if((!dirty||init)&&net!==document.activeElement&&net.dataset.list!==JSON.stringify(networks)){
      net.dataset.list=JSON.stringify(networks);
      const value=net.value;net.replaceChildren();
      for(const n of networks)net.add(new Option(n.name+'　'+n.ip,n.ip));
      if(networks.some(n=>n.ip===value))net.value=value;
      if(!net.length)net.add(new Option('未找到局域网地址',''));
    }
    $('sendScreen').disabled=!net.value;
    if(!samePair(session,r))resetCopy();
    if(!r&&session?.status==='waiting'&&session.deadline<=Date.now()&&!$('travel').hidden)message(expired);
    session=r;updateTravel();
  }
  async function call(op='view',payload,init=false,previousPair=null){
    if(writing)return;
    const key=generation,request=++requestId;
    writing=op!=='view';
    if(writing)d.setAttribute('aria-busy','true');
    if(op==='refresh'){
      $('lifeRefresh').disabled=true;
      $('lifeRefresh').lastElementChild.textContent='刷新中';
    }
    if(previousPair)$('refreshPair').disabled=true;
    if(op!=='view')message('请稍候…');
    try{
      if(previousPair){
        // Recheck before replacing a waiting code. A paired screen must stay connected.
        const latest=await window.settingsAPI.life('view');
        if(key!==generation||!d.open)return;
        if(latest.error)return message(latest.error,true);
        if($('travel').hidden||!samePair(previousPair,latest.session)||previousPair.deadline<=Date.now()){
          paint(latest,false);message('');return;
        }
        if(!latest.networks.some(n=>n.ip===payload))return message('网卡已断开，请重新选择。',true);
        const stopped=await window.settingsAPI.life('recall');
        if(key!==generation||!d.open)return;
        if(stopped.error)return message(stopped.error,true);
        session=null;updateTravel();
      }
      const r=await window.settingsAPI.life(op,payload);
      if(key!==generation||request!==requestId)return;
      if(r.error)return message(r.error,true);
      const lastError=view?.error,home=op==='attach'||op==='flags';
      if(home)tab('today');
      paint(r,init||op==='attach'||op==='detach');
      if(op==='screen'&&!$('travelPair').hidden)$('travelCopy').focus({preventScroll:true});
      if(op==='recall')$('sendScreen').focus({preventScroll:true});
      if(r.view.error&&d.dataset.page!=='travel')message(r.view.error,true);
      else if(op!=='view'||init)message(({attach:'已连接，只读取所选实体。',detach:'已断开并清除保存的令牌。',flags:'偏好已保存。',refresh:'读数已刷新。',
        screen:previousPair?renewed:'',recall:'已结束接力。'})[op]||'');
      else if(lastError&&$('lifeStatus').textContent===lastError)message('');
    }catch{if(key===generation)message('暂时无法读取设备状态。',true)}
    finally{
      if(request===requestId){
        writing=false;d.removeAttribute('aria-busy');
        if(op==='refresh'){
          $('lifeRefresh').disabled=!$('sensors').childElementCount||!!view?.busy;
          $('lifeRefresh').lastElementChild.textContent='刷新';
        }
        if(previousPair)$('refreshPair').disabled=false;
        if(key!==generation&&d.open)call('view',null,true);
      }
    }
  }
  function polling(){
    clearInterval(timer);updateTravel();
    if(!d.open||hidden())return;
    timer=setInterval(()=>call(),2000);
  }
  function visibility(){
    polling();
    if(d.open&&!hidden())call();
  }
  document.addEventListener('visibilitychange',visibility);
  new MutationObserver(visibility).observe(document.documentElement,{attributes:true,attributeFilter:['data-window-hidden']});
  $('openLife').setAttribute('aria-haspopup','dialog');
  $('openLife').onclick=async()=>{
    if(d.open)return;
    dirty=false;tab('today');d.showModal();
    const g=generation;await call('view',null,true);
    if(d.open&&g===generation)polling();
  };
  $('lifeClose').onclick=()=>d.close();
  d.addEventListener('click',e=>{
    if(e.target!==d)return;
    const r=d.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
  });
  d.onclose=()=>{
    clearInterval(timer);clearTimeout(countdown);$('haToken').value='';generation++;
    session=null;updateTravel();
  };
  d.onkeydown=e=>{
    e.stopPropagation();
    if(!e.target.matches('[data-life]'))return;
    const buttons=Array.from(d.querySelectorAll('[data-life]')),i=buttons.indexOf(e.target);
    const to={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:buttons.length-1}[e.key];
    if(to==null)return;
    e.preventDefault();
    const next=buttons[(to+buttons.length)%buttons.length];
    next.focus();tab(next.dataset.life);
  };
  for(const b of d.querySelectorAll('[data-life]'))b.onclick=()=>tab(b.dataset.life);
  $('lifeGo').onclick=()=>{tab('devices');d.querySelector('[data-life=devices]').focus()};
  $('lifeNetwork').onchange=()=>dirty=true;
  $('lifeRefresh').onclick=()=>call('refresh');
  $('saveLife').onclick=()=>call('flags',{local:$('localRead').checked,alerts:$('lifeAlerts').checked,goal:Number($('stepGoal').value)});
  $('addEntity').onclick=()=>{add();gateway();$('haList').lastElementChild.firstElementChild.focus()};
  $('haForm').onsubmit=e=>{
    e.preventDefault();
    const items=Array.from($('haList').children,row=>({id:row.firstChild.value,kind:row.children[1].value}));
    call('attach',{base:$('haURL').value,token:$('haToken').value,items});
  };
  $('haOff').onclick=()=>call('detach');
  $('sendScreen').onclick=()=>call('screen',$('lifeNetwork').value);
  $('refreshPair').onclick=()=>{
    if($('travelPair').hidden||!session?.code||session.deadline<=Date.now())return updateTravel();
    call('screen',new URL(session.url).hostname,false,session);
  };
  $('travelCopy').onclick=async()=>{
    const address=$('travelAddress').textContent;
    if(writing||!address||!session?.code||session.deadline<=Date.now())return updateTravel();
    const g=generation,pair=session;
    const current=()=>g===generation&&d.open&&!$('travelPair').hidden&&samePair(pair,session)&&pair.deadline>Date.now();
    try{
      await navigator.clipboard.writeText(address);
      if(!current())return;
      resetCopy();message(copied);
      $('travelCopy').setAttribute('data-copied','');
      $('travelCopy').innerHTML=icon('check')+'已复制';
      copyTimer=setTimeout(resetCopy,2200);
    }catch{
      if(!current())return;
      resetCopy();
      const range=document.createRange();range.selectNodeContents($('travelAddress'));
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      message(selected);
    }
  };
  $('returnScreen').onclick=()=>call('recall');
  for(const b of d.querySelectorAll('[data-example]'))b.onclick=()=>call('demo',b.dataset.example);
})();

