'use strict';

(() => {
  const api = window.settingsAPI;
  const dialog = document.createElement('dialog');
  dialog.id = 'usageDialog';
  dialog.setAttribute('aria-labelledby','uaTitle');
  dialog.innerHTML = `
    <div class="ua-banner">
      <div class="ua-line"><h2 id="uaTitle"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>应用时长</h2>
        <button type="button" id="uaClose" aria-label="关闭应用时长"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
      </div>
      <div class="ua-line ua-summary">
        <div><div id="uaTotal"></div><p id="uaCount"></p></div>
        <div class="ua-switch" role="group" aria-label="统计范围">
          <button type="button" data-range="day" aria-pressed="true">单日</button>
          <button type="button" data-range="week" aria-pressed="false">近七天</button>
        </div>
      </div>
    </div>
    <div class="ua-line ua-tools">
      <div class="ua-date">
        <button type="button" id="uaPrev" aria-label="前一天">‹</button>
        <input type="date" id="uaDay" aria-label="截止日期">
        <button type="button" id="uaNext" aria-label="后一天">›</button>
        <button type="button" id="uaToday">今天</button>
      </div>
      <label class="ua-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>
        <input type="search" id="uaSearch" placeholder="搜索应用或进程名" aria-label="搜索应用或进程名" autocomplete="off">
      </label>
    </div>
    <div class="ua-grid ua-legend"><span>排名</span><span id="uaMatches" aria-live="polite">应用</span><span>占比</span><span>前台时长</span></div>
    <div id="uaList" tabindex="0" role="list" aria-label="应用时长排行"></div>
    <div class="ua-line ua-base">
      <p id="uaStatus" role="status"></p>
      <label><input id="uaEnabled" type="checkbox">统计应用时长</label>
    </div>`;
  document.body.append(dialog);
  const $=id=>dialog.querySelector('#'+id);
  const pad=n=>String(n).padStart(2,'0');
  function duration(seconds, exact=false) {
    if (seconds>0 && seconds<1) return '< 1 秒';
    const n=Math.floor(seconds),h=Math.floor(n/3600),m=Math.floor(n/60)%60,s=n%60;
    if (exact) return [h,m,s].map(pad).join(':');
    return h?h+' 小时 '+m+' 分':m?m+' 分 '+s+' 秒':s+' 秒';
  }

  const shortNames={'code.exe':'VS Code','msedge.exe':'Edge','chrome.exe':'Chrome','explorer.exe':'资源管理器','windowsterminal.exe':'终端'};
  const compactName=item=>shortNames[item.exe] || item.label;
  // Shared by the side panel and the tide station. Never interpolate executable names as HTML.
  function preview(target, data) {
    target.replaceChildren();
    if (!data?.rows?.length || (!data.enabled && target.id==='hvAppRows')) {
      target.textContent = data?.warning?'暂时无法读取完整记录。':!data?.enabled?'统计已关闭，可在「查看全部」中开启。':'切换到其他应用后，这里会显示使用时长。';
      return;
    }
    for (const item of data.rows.slice(0,3)) {
      const row=document.createElement('div');
      row.innerHTML='<span></span><i><b></b></i><strong></strong>';
      row.title=item.label+'  ·  '+item.exe+'  ·  '+duration(item.seconds,true);
      row.querySelector('span').textContent=target.id==='drTop'?compactName(item):item.label;
      row.querySelector('strong').textContent=duration(item.seconds);
      row.querySelector('b').style.width=Math.max(1,100*item.seconds/data.rows[0].seconds)+'%';
      target.append(row);
    }
  }
  let havenTicket=0;
  async function refreshHaven() {
    const total=document.getElementById('hvAppTotal'),rows=document.getElementById('hvAppRows');
    if(!total || !document.getElementById('tab-haven').classList.contains('active') || document.hidden || document.documentElement.hasAttribute('data-window-hidden')) return;
    const ticket=++havenTicket;
    const data=await api.report('apps',{period:'day'}).catch(()=>null);
    if (ticket!==havenTicket) return;
    if (!data?.rows) {total.textContent='暂时无法读取';rows.replaceChildren();return;}
    total.textContent=data.enabled?duration(data.total):'已关闭';
    if (data.enabled) {
      const count=document.createElement('small');
      count.textContent=data.rows.length+' 款应用';
      total.append(count);
    }
    preview(rows,data);
  }
  window.refreshHavenUsage=refreshHaven;
  window.addEventListener('focus',refreshHaven);
  window.addEventListener('app-usage-changed',refreshHaven);
  setInterval(()=>{
    if(document.hidden || document.documentElement.hasAttribute('data-window-hidden'))return;
    if(!document.getElementById('tab-haven')?.classList.contains('active'))return;
    refreshHaven();
  },15000);
  refreshHaven();

  let current, rev=0;
  const message=()=>current.warning?'部分时段未能读取或保存，请检查本机存储。':
    !current.enabled?'统计已关闭，历史记录保留在本机。':'仅在本机记录前台进程名与时长。锁屏、睡眠时暂停。';
  function renderList() {
    if (!current) return;
    const filter=$('uaSearch').value.trim().toLowerCase();
    const list=$('uaList'), frag=document.createDocumentFragment();
    current.rows.forEach(({exe,label,seconds},i)=>{
      if (filter && !exe.toLowerCase().includes(filter) && !label.toLowerCase().includes(filter)) return;
      const row=document.createElement('div');
      row.className='ua-grid ua-row'; row.setAttribute('role','listitem');
      row.innerHTML='<span></span><div><b></b><small></small></div><div class="ua-part"><i><em></em></i><span></span></div><time></time>';
      row.firstElementChild.textContent=pad(i+1);
      if (i<3) row.dataset.rank=i+1;
      row.querySelector('b').textContent=label;
      row.querySelector('small').textContent=exe;
      row.title=label+' · '+exe+' · '+duration(seconds);
      const ratio=current.total?100*seconds/current.total:0;
      row.querySelector('em').style.width=ratio+'%';
      row.querySelector('.ua-part span').textContent=ratio<.1?'<0.1%':ratio.toFixed(1)+'%';
      row.querySelector('time').textContent=duration(seconds,true);
      frag.append(row);
    });
    $('uaMatches').textContent=filter?'应用 · 匹配 '+frag.childElementCount+' 款':'应用';
    if (!frag.childElementCount) {
      const empty=document.createElement('div');
      empty.className='ua-empty';
      empty.textContent=filter?'没有匹配的应用':!current.enabled?'统计已关闭':current.warning?'应用统计暂时不可用':'所选时段还没有前台应用记录';
      frag.append(empty);
    }
    list.replaceChildren(frag);list.scrollTop=0;
  }
  function show(data) {
    current=data;
    $('uaDay').min=data.min;$('uaDay').max=data.today;$('uaDay').value=data.date;
    $('uaDay').title=data.period==='week'?'选择近七天的截止日期':'选择统计日期';
    $('uaDay').setAttribute('aria-label',$('uaDay').title);
    $('uaPrev').disabled=data.date<=data.min;
    $('uaNext').disabled=data.date>=data.today;
    $('uaEnabled').checked=data.enabled;
    $('uaStatus').textContent=message();
    $('uaTotal').textContent=duration(data.total);
    const dates=data.start===data.date?data.date:data.start+' 至 '+data.date;
    $('uaCount').textContent=dates+'　·　'+data.rows.length+' 款应用';
    for(const b of dialog.querySelectorAll('[data-range]'))b.setAttribute('aria-pressed',String(data.period===b.dataset.range));
    renderList();
  }
  async function read(period, date) {
    const ticket=++rev;
    $('uaList').setAttribute('aria-busy','true');
    const data=await api.report('apps',{period,date}).catch(()=>null);
    if (!dialog.open || ticket!==rev) return;
    $('uaList').removeAttribute('aria-busy');
    if (!data?.rows) {
      $('uaStatus').textContent='未能读取该日期的记录。';
      if(current)$('uaDay').value=current.date;
      return;
    }
    show(data);
  }
  function open(data) {
    if(dialog.open)return;
    $('uaSearch').value='';$('uaMatches').textContent='应用';
    dialog.showModal();
    if(data) show(data);
    else {
      $('uaTotal').textContent='读取中…';$('uaList').replaceChildren();$('uaCount').textContent='';
      $('uaStatus').textContent='';read('day');
    }
  }
  dialog.addEventListener('close',()=>{
    rev++;current=null;$('uaList').removeAttribute('aria-busy');$('uaList').replaceChildren();
    refreshHaven();
  });
  $('uaClose').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  $('uaSearch').oninput=renderList;
  $('uaDay').onchange=()=>{
    if(!current)return;
    if($('uaDay').value && $('uaDay').validity.valid)read(current.period,$('uaDay').value);
    else $('uaDay').value=current.date;
  };
  $('uaToday').onclick=()=>read(current?.period || 'day');
  for(const b of dialog.querySelectorAll('[data-range]'))b.onclick=()=>read(b.dataset.range,current?.date);
  function shift(days) {
    if(!current)return;
    const d=new Date(current.date+'T12:00');
    d.setDate(d.getDate()+days);read(current.period,window.shoreLocalDay(d));
  }
  $('uaPrev').onclick=()=>shift(-1);
  $('uaNext').onclick=()=>shift(1);
  $('uaEnabled').onchange=async()=>{
    const b=$('uaEnabled');
    b.disabled=true;
    const result=await api.update({trackAppUsage:b.checked}).catch(()=>null);
    b.disabled=false;
    if(!result?.ok){b.checked=!!current?.enabled;$('uaStatus').textContent='设置未能保存，请重试。';return;}
    if(current)read(current.period,current.date);
    window.dispatchEvent(new Event('app-usage-changed'));
  };
  window.addEventListener('focus',()=>{
    if(dialog.open && current)read(current.period,current.date===current.today?undefined:current.date);
  });
  window.ShoreUsage={open,preview,duration,compactName};
})();
