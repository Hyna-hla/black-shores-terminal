'use strict';

(() => {
  const api=window.settingsAPI;
  const root=document.getElementById('tab-haven'),rail=document.querySelector('[data-tab="haven"]');
  const paths={
    water:'M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM8.5 15q0 3 3.5 3.5',
    stretch:'M14 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM4 4l5 5h6l5-5M10 9v5l-4 7m8-12v5l4 7m-8-7h4',
    eyes:'M2 12q10-15 20 0-10 15-20 0ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0Z',
    add:'M5 12h14M12 5v14', back:'m14 6-6 6 6 6',next:'m10 6 6 6-6 6',close:'M5 5l14 14M5 19 19 5',
    more:'M5 12h.2M11.9 12h.2M18.8 12h.2',check:'m4 12 5 5L20 6',
    flag:'M5 21V4c4-5 10 4 15 0v11c-5 4-10-5-15 0',
    sticky:'M5 3h14a2 2 0 0 1 2 2v9l-7 7H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm9 18v-5a2 2 0 0 1 2-2h5M8 8h8m-8 4h3',
    bin:'M3 6h18m-13 0 1-3h6l1 3m-11 0 1 14q0 1 1 1h10q1 0 1-1l1-14m-9 4v7m4-7v7',
    bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4l-2 4Zm6 3q2 3 4 0M12 1v2',
    sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.6 1.6m12.8 12.8L20 20M4 20l1.6-1.6M18.4 5.6 20 4',
    moon:'M20 15A9 9 0 0 1 9 3a9.4 9.4 0 1 0 11 12ZM18 3v6m-3-3h6',
    chart:'M3 16l5-9 8 9 5-10M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    star:'M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2ZM19 2v5m-2.5-2.5h5',
    image:'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1ZM3 16l5-6 6 6 3-3 4 4M17 8a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',
    edit:'M4 16L17 3l4 4L8 20l-5 1 1-5ZM14 6l4 4M12 21h9',book:'M12 6Q6 2 2 5v15q5-3 10 0 5-3 10 0V5q-5-3-10 1v14',
    wind:'M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2-4M4 16h9a3 3 0 1 1-3 3'
  };
  const icon=name=>`<svg class="hv-ico" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
  const rituals={water:['喝水','杯','慢慢喝一口水。'],stretch:['起身','次','站起来，轻轻舒展一下。'],eyes:['远眺','次','把目光留给屏幕以外的风景。']};
  const $=s=>document.getElementById(s),pad=n=>String(n).padStart(2,'0');
  const time=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
  const dateTime=(t,today)=>{if(!t)return '';const d=new Date(t);return (window.shoreLocalDay(d)===today?'今天 ':(d.getMonth()+1)+'月'+d.getDate()+'日 ')+time(t)};
  const note=(msg,bad=false)=>window.__BS_CONTROL__?.showToast(msg,bad);
  const hidden=()=>document.hidden||document.documentElement.hasAttribute('data-window-hidden');
  const lowMotion=()=>document.documentElement.dataset.motion!=='full'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const idName=()=>{const s=window.__BS_CONTROL__.getSnapshot();return s?.characters.find(x=>x.id===s.current.character)?.name||'伙伴'};
  const dayPart=hr=>hr<6?'夜深了':hr<11?'早上好':hr<14?'中午好':hr<18?'下午好':'晚上好';
  let current,shown=false,built=false,wakeTimer,restTimer,rest,restStart=0,taskMode='today',dialogType='',pendingRead=0;
  const dialog=document.createElement('dialog');dialog.id='havenDialog';
  dialog.setAttribute('aria-labelledby','havenTitle');document.body.append(dialog);
  function mount(){
    if(built)return;
    built=true;
    root.innerHTML=`<div class="hv-wrap">
      <section class="hv-cove">
        <div class="hv-art" aria-hidden="true"></div>
        <div class="hv-welcome">
          <div class="hv-date" id="hvDate"></div>
          <h2 id="hvHello"></h2>
          <p id="hvSub"></p>
          <div class="hv-hero-buttons">
            <button class="hv-break" data-hv="rest">${icon('wind')}远眺 20 秒</button>
            <button class="hv-set" data-hv="scene" title="把灯塔湾设为陪伴主页的昼夜场景">${icon('image')}设为主页场景</button>
            <button type="button" class="hv-report" data-open-report aria-haspopup="dialog">${icon('chart')}数字生活报告</button>
          </div>
        </div>
      </section>
      <div class="hv-alert" id="hvWarning" role="alert" hidden></div>
      <div class="hv-panels">
        <div class="hv-col">
          <section class="hv-card hv-care">
            <header><h3>今日小憩</h3><button class="hv-link" id="hvPlan" data-hv="plan">${icon('bell')}设置提醒</button></header>
            <div class="hv-habits">${Object.entries(rituals).map(([key,[title,unit]])=>`<button data-hv="log" data-kind="${key}" title="记录一次${title}" class="hv-ritual">
              <span class="hv-sign">${icon(key)}${title}</span><strong><b id="hv-${key}">0</b> ${unit}</strong><i aria-hidden="true">${icon('add')}${icon('check')}</i>
            </button>`).join('')}</div>
            <div class="hv-footnote"><span id="hvLast" role="status" aria-atomic="true"></span><button id="hvUndo" data-hv="undo" hidden>撤销</button></div>
          </section>
          <section class="hv-card hv-tasks">
            <header><div class="hv-tabs" id="hvTabs" role="group" aria-label="待办筛选"><button data-hv="today" aria-pressed="true">待办 <b id="hvTaskCount">0</b></button><button data-hv="finished" aria-pressed="false">已完成</button></div>
              <div class="hv-task-tools"><button class="hv-link" data-hv="notes" aria-haspopup="dialog" title="写便签，让桌宠隔一段时间提醒你">${icon('sticky')}便签<span id="hvNoteCount"></span></button><button class="hv-link" data-hv="add" title="添加待办并设置提醒时间">${icon('add')}添加待办</button></div>
            </header>
            <div class="hv-quick">${icon('add')}<input id="hvQuick" maxlength="40" autocomplete="off" placeholder="写下待办，按回车保存" aria-label="速记待办，按回车保存"><button type="button" data-hv="quick" aria-label="保存速记待办" title="保存待办（Enter）" disabled>↵</button></div>
            <div id="hvList"></div>
          </section>
        </div>
        <div class="hv-col">
          <section class="hv-card hv-apps">
            <header><h3>${icon('clock')}今日应用时长</h3><button type="button" class="hv-link" data-open-report="apps" aria-haspopup="dialog">查看全部 ${icon('next')}</button></header>
            <div id="hvAppTotal">读取中…</div><div id="hvAppRows"></div>
            <div class="hv-tokens"><span>今日 Token</span><strong id="hvTokenTotal">读取中…</strong>
              <button type="button" class="hv-link" data-token-usage aria-haspopup="dialog">查看详情 ${icon('next')}</button></div>
          </section>
          <section class="hv-card hv-week"><header><h3>近七天<small>小憩次数</small></h3><button class="hv-link" data-hv="history">今日记录 ${icon('next')}</button></header>
            <div id="hvWeek" role="group" aria-label="近七天的小憩和专注，用左右方向键查看每天的记录"></div>
            <p id="hvWeekText">${icon('wind')}小憩 <b></b> 次 <i></i>${icon('clock')}专注 <b></b> 分钟</p>
          </section>
        </div>
      </div></div>`;
    root.addEventListener('click',e=>dispatch(e.target.closest('[data-hv]')));
    $('hvWeek').addEventListener('keydown',browseWeek);
    const quick=$('hvQuick');
    const save=root.querySelector('[data-hv="quick"]');
    quick.addEventListener('input',()=>{save.disabled=!quick.value.trim()});
    quick.addEventListener('keydown',e=>{
      if(e.key!=='Enter'||e.isComposing||e.keyCode===229)return;
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)save.click();
    });
  }
  async function quickAdd(button){
    const quick=$('hvQuick'),title=quick.value.trim();
    if(!title||quick.readOnly)return;
    quick.focus();
    quick.readOnly=true;button.disabled=true;
    try{
      if(await change('add',{title,at:0})){
        quick.value='';
        note('已记下 · '+title);
      }
    }finally{quick.readOnly=false;button.disabled=!quick.value.trim()}
  }
  function paintGreeting(){
    const d=new Date(),hr=d.getHours(),night=hr<6||hr>=18;
    const cove=root.querySelector('.hv-cove');
    cove.classList.toggle('night',night);
    const date=pad(d.getMonth()+1)+' 月 '+pad(d.getDate())+' 日　星期'+'日一二三四五六'[d.getDay()];
    const stamp=$('hvDate');
    if(stamp.textContent!==date||stamp.dataset.night!==String(night)){
      stamp.dataset.night=String(night);stamp.innerHTML=icon(night?'moon':'sun')+'<span>'+date+'</span>';
    }
    $('hvHello').textContent=dayPart(hr)+'，'+(night?'灯塔还亮着。':'海风正好。');
    $('hvSub').textContent=idName()+'陪你在岸边歇一会儿。';
  }
  function taskRow(t,done){
    const row=document.createElement('div');row.className='hv-task'+(done?' done':'');
    row.dataset.id=t.id;
    row.innerHTML=`<button data-hv="${done?'undo':'finish'}" class="hv-tick" aria-label="${done?'恢复这条待办':'标记完成'}">${icon('check')}</button><button class="hv-item" data-hv="${done?'undo':'edit'}"><span></span><small></small></button><button class="hv-mini" data-hv="${done?'undo':'edit'}">${done?'恢复':icon('edit')}</button>`;
    row.querySelector('span').textContent=t.title;
    row.querySelector('.hv-item').title=(done?'恢复待办 · ':'编辑待办 · ')+t.title;
    row.querySelector('.hv-tick').setAttribute('aria-label',(done?'恢复待办，':'标记完成，')+t.title);
    row.querySelector('.hv-mini').setAttribute('aria-label',(done?'恢复，':'编辑，')+t.title);
    if(!done){
      const focus=document.createElement('button');
      focus.className='hv-focus';focus.dataset.hv='focus';
      focus.innerHTML=icon('clock')+'<span>专注 25 分钟</span>';
      focus.title='专注 25 分钟 · '+t.title;focus.setAttribute('aria-label',focus.title);
      row.querySelector('.hv-mini').before(focus);
    }
    const overdue=!done&&t.at>0&&t.at<=Date.now();
    row.classList.toggle('due',!!overdue);
    const detail=row.querySelector('small');
    detail.textContent=done?time(t.at)+' 完成':t.at?(overdue?'已到时间 · ':'')+dateTime(t.at,current.day):'';
    detail.hidden=!detail.textContent;
    if(overdue){
      const later=document.createElement('button');later.className='hv-link';later.dataset.hv='later';later.textContent='推迟 10 分钟';later.setAttribute('aria-label','推迟 10 分钟，'+t.title);row.append(later);
    }
    return row;
  }
  function paintTasks(){
    const active=taskMode==='today',list=$('hvList');
    const data=active?current.tasks.slice().sort((a,b)=>(a.at||Infinity)-(b.at||Infinity)):current.today.filter(t=>t.kind==='task');
    $('hvQuick').parentElement.hidden=!active;
    $('hvTaskCount').textContent=current.tasks.length;
    for(const b of $('hvTabs').children)b.setAttribute('aria-pressed',String(b.dataset.hv===taskMode));
    const activeRow=document.activeElement.closest('.hv-task');
    const index=Array.from(list.children).indexOf(activeRow);
    const action=document.activeElement.dataset.hv;
    list.replaceChildren(...data.map(t=>taskRow(t,!active)));
    if(!data.length){
      list.innerHTML=active?`<button class="hv-empty" data-hv="add">${icon('add')}有件事想记下来…</button>`:'<p class="hv-blank">今天还没有完成的待办</p>';
    }
    if(index>=0){
      const row=Array.from(list.children).find(a=>a.dataset.id===activeRow.dataset.id)||list.children[Math.min(index,list.childElementCount-1)];
      const next=row.querySelector('[data-hv="'+action+'"]')||row.querySelector('button')||(active?$('hvQuick'):$('hvTabs').lastElementChild);
      next.focus();
    }
  }
  function paintWeek(){
    const week=$('hvWeek'),days=current.days;
    const max=Math.max(3,...days.map(d=>d.count));
    const focused=week.contains(document.activeElement);
    const active=focused?Array.from(week.children).indexOf(document.activeElement):days.length-1;
    week.replaceChildren(...days.map((d,i)=>{
      const today=i===days.length-1,bar=document.createElement('span');
      const label=today?'今':'日一二三四五六'[new Date(d.date+'T12:00').getDay()];
      const tip=d.date.slice(5).replace('-','/')+'　小憩 '+d.count+' 次 · 专注 '+d.focus+' 分钟';
      bar.className='hv-day'+(today?' now':'');
      bar.tabIndex=i===active?0:-1;
      bar.setAttribute('role','img');
      bar.setAttribute('aria-label',d.date+'，小憩 '+d.count+' 次，专注 '+d.focus+' 分钟');
      if(today)bar.setAttribute('aria-current','date');
      bar.innerHTML='<span class="hv-track"><b></b><i></i></span><em></em><small class="hv-tip" aria-hidden="true"></small>';
      bar.querySelector('b').textContent=d.count;
      bar.querySelector('i').style.height=d.count?Math.max(4,d.count/max*100)+'%':'2px';
      bar.querySelector('em').textContent=label;
      bar.querySelector('small').textContent=tip;
      return bar;
    }));
    if(focused)week.children[active]?.focus({preventScroll:true});
    const [count,minutes]=$('hvWeekText').querySelectorAll('b');
    count.textContent=days.reduce((sum,d)=>sum+d.count,0);
    minutes.textContent=days.reduce((sum,d)=>sum+d.focus,0);
  }
  function browseWeek(e){
    const week=e.currentTarget,from=Array.from(week.children).indexOf(e.target);
    const to={ArrowLeft:from-1,ArrowRight:from+1,Home:0,End:week.childElementCount-1}[e.key];
    if(from<0||to==null)return;
    e.preventDefault();e.stopPropagation();
    const next=week.children[Math.min(week.childElementCount-1,Math.max(0,to))];
    e.target.tabIndex=-1;next.tabIndex=0;next.focus({preventScroll:true});
  }
  function paint(){
    if(!shown||!built||!current)return;
    paintGreeting();
    $('hvWarning').hidden=!current.warning;$('hvWarning').textContent=current.warning;
    for(const [k,[title,unit]] of Object.entries(rituals)){
      const count=$('hv-'+k);
      count.textContent=current.counts[k];
      count.closest('button').setAttribute('aria-label',`记录一次${title}，今天已记录 ${current.counts[k]} ${unit}`);
    }
    const latest=current.today.find(e=>e.kind in rituals);
    const last=latest?`${time(latest.at)}  ${latest.title} · 今天 ${current.counts[latest.kind]} ${rituals[latest.kind][1]}`:'点一下，记下这次小憩。';
    if($('hvLast').textContent!==last)$('hvLast').textContent=last;
    $('hvUndo').hidden=!latest;$('hvUndo').dataset.id=latest?.id||'';
    const next=Object.entries(current.plans).filter(([,p])=>p.minutes).sort((a,b)=>a[1].due-b[1].due)[0];
    $('hvPlan').innerHTML=icon('bell')+(next?'提醒已开启':'设置提醒');
    $('hvPlan').title=next?'管理提醒 · 自动提醒在 23:00 至 07:00 静音':'设置自动提醒';
    $('hvNoteCount').textContent=current.notes.filter(n=>!n.done).length||'';
    paintTasks();
    paintWeek();
  }
  function apply(v,op){
    current=v;
    const overdue=v.tasks.filter(t=>t.at&&t.at<=Date.now()).length;
    rail.toggleAttribute('data-has-due',!!overdue);
    rail.title=overdue?'潮间小站 · '+overdue+' 件待办已到时间':'潮间小站 · 待办、休息和数字生活报告　8';
    if(op==='focus'){
      window.ShorePlanet?.react?.('complete');
      if(root.classList.contains('active'))note('专注完成，今天的记录已更新');
    }
    if(dialog.open&&dialogType==='notes')paintNotes();
    paint();schedule();
  }
  async function refresh(){
    const rev=++pendingRead;
    try {
      const v=await api.haven('view');
      if (rev===pendingRead && v&&!v.error)apply(v,'view');
      return v;
    } catch { if(shown)note('暂时无法读取小站记录',true); }
  }
  // Wake once at the nearest change. Static pages have no ticking UI loop.
  function schedule(){
    clearTimeout(wakeTimer);
    if(!current || hidden())return;
    const now=Date.now(),d=new Date(now);
    const hr=d.getHours();d.setHours(hr<6?6:hr<11?11:hr<14?14:hr<18?18:24,0,0,0);
    const next=Math.min(+d,...current.tasks.filter(t=>t.at>now).map(t=>t.at));
    wakeTimer=setTimeout(refresh,Math.max(40,next-now+45));
  }
  async function change(op,a={}){
    const v=await api.haven(op,a).catch(()=>({error:'操作暂时无法完成'}));
    if(!v||v.error){note(v?.error||'小站暂时不可用',true);return null}
    return v;
  }
  api.onHaven((v,op)=>{++pendingRead;apply(v,op)});
  function enter(){mount();shown=true;if(current)paint();window.refreshHavenUsage?.();window.refreshHavenTokens?.();return refresh()}
  function leave(){shown=false;if(dialog.open&&dialogType!=='notes')dialog.close()}
  function show(type,title,html){
    clearTimeout(restTimer);rest=type==='rest'?rest:0;
    dialogType=type;
    dialog.dataset.view=type;
    dialog.innerHTML=`<div class="hv-dialog-head"><h2 id="havenTitle">${title}</h2><button class="hv-mini" data-hv="close" aria-label="关闭">${icon('close')}</button></div><div class="hv-dialog-body">${html}</div><div class="hv-d-error" role="alert"></div>`;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  const noteChoices=[[0,'只记录，不提醒'],[15,'每 15 分钟'],[30,'每 30 分钟'],[60,'每 1 小时'],[120,'每 2 小时'],[180,'每 3 小时'],[240,'每 4 小时']];
  let editingNote=0,noteDraft,taskAnchor;
  function noteRow(n){
    const row=document.createElement('div');
    row.className='hv-memo'+(n.done?' finished':'');
    row.dataset.id=n.id;
    row.classList.toggle('editing',editingNote===n.id);
    row.innerHTML=`<button class="hv-memo-check" data-hv="note-toggle">${icon('check')}</button>
      <button class="hv-memo-text" data-hv="${n.done?'note-toggle':'note-edit'}"><span></span><small></small></button>
      <button class="hv-mini" data-hv="note-remove" aria-label="删除便签" title="删除便签">${icon('bin')}</button>`;
    const check=row.firstElementChild;
    check.title=n.done?'恢复便签和原提醒':'完成并停止提醒';
    check.setAttribute('aria-label',check.title+'，'+n.text);
    row.lastElementChild.setAttribute('aria-label','删除便签，'+n.text);
    const copy=row.querySelector('.hv-memo-text');
    copy.title=n.done?'恢复这条便签':'编辑内容与提醒间隔';
    copy.querySelector('span').textContent=n.text;
    const detail=copy.querySelector('small');
    row.dataset.state=n.done?'done':!n.minutes?'saved':n.nextAt<=Date.now()?'waiting':'scheduled';
    if(n.done){detail.innerHTML=icon('check');detail.append('已完成 · 点击恢复')}
    else if(!n.minutes){detail.innerHTML=icon('sticky');detail.append('仅记录')}
    else {
      const frequency=noteChoices.find(([v])=>v===n.minutes)?.[1];
      const when=n.nextAt<=Date.now()?'等待桌宠空闲':'下次 '+dateTime(n.nextAt,current.day);
      detail.innerHTML=icon('bell');detail.append(frequency+' · '+when);
    }
    return row;
  }
  function paintNotes(){
    if(!current||!$('hvNoteList'))return;
    const list=$('hvNoteList'),completed=$('hvNoteDone');
    const open=current.notes.filter(n=>!n.done),done=current.notes.filter(n=>n.done);
    const focused=list.contains(document.activeElement)?document.activeElement:null;
    const before=focused?.closest('.hv-memo'),group=before?.parentElement;
    const index=group?Array.from(group.children).indexOf(before):-1;
    $('hvNoteActive').textContent=open.length?'便签 · '+open.length:'便签';
    $('hvNoteRows').replaceChildren(...open.map(noteRow));
    completed.hidden=!done.length;
    completed.querySelector('summary').textContent='已完成 · '+done.length;
    completed.querySelector('div').replaceChildren(...done.map(noteRow));
    list.hidden=!current.notes.length;
    if(current.warning)dialog.querySelector('.hv-d-error').textContent=current.warning;
    if(!before)return;
    // A completed or deleted row can disappear into the collapsed section.
    const same=Array.from(list.querySelectorAll('.hv-memo')).find(r=>r.dataset.id===before.dataset.id);
    const neighbor=group.children[Math.min(index,group.childElementCount-1)];
    const row=group.contains(same)?same:neighbor||same;
    const fallback=done.length?completed.querySelector('summary'):$('hvNoteText');
    const next=row&&(!completed.contains(row)||completed.open)?row.querySelector('[data-hv="'+focused.dataset.hv+'"]'):null;
    (next||fallback).focus();
  }
  function noteComposer(n){
    const input=$('hvNoteText'),interval=$('hvNoteInterval');
    if(n&&!editingNote)noteDraft={text:input.value,minutes:interval.value};
    const content=n||noteDraft;
    editingNote=n?.id||0;
    input.value=content?.text||'';
    interval.value=String(content?.minutes??60);
    if(!n)noteDraft=null;
    $('hvNoteSave').textContent=editingNote?'保存修改':'记下';
    $('hvNoteCancel').hidden=!editingNote;
    input.oninput();
    input.focus({preventScroll:true});
    dialog.querySelector('.hv-d-error').textContent='';
    paintNotes();
  }
  async function saveNote(op,payload){
    const form=$('hvNoteForm');
    if(!form||form.ariaBusy==='true')return;
    form.setAttribute('aria-busy','true');
    $('hvNoteText').readOnly=true;$('hvNoteInterval').disabled=true;
    const result=await api.haven(op,payload).catch(()=>({error:'暂时无法保存便签'}));
    form.removeAttribute('aria-busy');
    if(!form.isConnected||!dialog.open)return;
    $('hvNoteText').readOnly=false;$('hvNoteInterval').disabled=false;
    const error=dialog.querySelector('.hv-d-error');
    error.textContent=result?.error||(!result?'暂时无法保存便签':'');
    if(error.textContent)return;
    apply(result,op);
    if(op==='note-add'||op==='note-edit'||payload.id===editingNote){
      noteComposer();
      $('hvNoteList').scrollTop=0;
    }
    $('hvNoteFeedback').textContent=({'note-add':'已记下','note-edit':'修改已保存','note-remove':'已删除',
      'note-toggle':payload.done?'已完成':'已恢复'})[op];
  }
  async function openNotes(){
    if(dialog.open&&dialogType==='notes'){$('hvNoteText').focus();return}
    if(!current)await refresh();
    if(!current){note('暂时无法读取便签',true);return}
    show('notes',`<span class="hv-note-emblem">${icon('sticky')}</span>桌宠便签`,`
      <form id="hvNoteForm">
        <div class="hv-note-paper">
          <textarea id="hvNoteText" required rows="4" maxlength="96" aria-label="便签内容" aria-keyshortcuts="Control+Enter Meta+Enter" placeholder="写下想让桌宠提醒你的事…" spellcheck="false"></textarea>
          <div class="hv-note-meta"><span id="hvNoteFeedback" role="status"></span><span id="hvNoteLength" aria-hidden="true"></span></div>
        </div>
        <div class="hv-note-actions">
          <label>${icon('bell')}<select id="hvNoteInterval" aria-label="便签提醒间隔">${noteChoices.map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select></label>
          <button type="button" class="hv-link" id="hvNoteCancel" data-hv="note-cancel" hidden>取消编辑</button>
          <button id="hvNoteSave" class="hv-primary" type="submit" title="保存便签（Ctrl + Enter）">记下</button>
        </div>
      </form>
      <p class="hv-note-quiet">${icon('moon')}桌宠在 7:00 至 23:00 提醒，专注或隐藏时顺延。</p>
      <section id="hvNoteList" aria-label="已保存的便签">
        <h3 id="hvNoteActive"></h3><div id="hvNoteRows"></div>
        <details id="hvNoteDone"><summary></summary><div></div></details>
      </section>`);
    const input=$('hvNoteText'),form=$('hvNoteForm');
    input.oninput=()=>{
      $('hvNoteFeedback').textContent='';
      $('hvNoteLength').textContent=input.value.length+' / 96';
      $('hvNoteSave').disabled=!input.value.trim();
    };
    input.onkeydown=e=>{
      if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){
        e.preventDefault();if(!e.repeat&&!$('hvNoteSave').disabled)form.requestSubmit();
      }
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(!input.value.trim())return;
      saveNote(editingNote?'note-edit':'note-add',{id:editingNote,text:input.value,minutes:+$('hvNoteInterval').value});
    };
    noteComposer();
    await refresh();
  }
  function setPlans(){
    show('plans','小憩提醒',`<form id="hvPlans">${Object.entries(rituals).map(([k,[label]])=>`<label class="hv-schedule">${icon(k)}<b>${label}</b><select name="${k}">${[0,15,30,45,60,90,120].map(n=>`<option value="${n}" ${current.plans[k].minutes===n?'selected':''}>${n?'每 '+n+' 分钟':'关闭'}</option>`).join('')}</select></label>`).join('')}
      <p class="hv-fine">提醒出现在桌面主宠上。专注、锁屏或隐藏桌宠时会顺延。小憩提醒在 23:00 至 07:00 保持安静，指定时间的待办照常提醒。</p>
      <footer><button type="button" class="hv-muted" data-hv="clear">全部关闭</button><button class="hv-primary">保存提醒</button></footer></form>`);
    $('hvPlans').onsubmit=async e=>{
      e.preventDefault();
      const fields=new FormData(e.target);
      await submit('plan',Object.fromEntries([...fields].map(([k,n])=>[k,+n])),'提醒偏好已保存');
    };
  }
  async function submit(op,data,msg){
    const form=dialog.querySelector('form');
    if(form?.ariaBusy==='true')return;
    form?.setAttribute('aria-busy','true');
    const result=await api.haven(op,data).catch(()=>({error:'操作暂时无法完成'}));
    form?.removeAttribute('aria-busy');
    if(!dialog.open||form&&!form.isConnected)return;
    if(!result||result.error){dialog.querySelector('.hv-d-error').textContent=result?.error||'记录未保存';return}
    dialog.close();if(msg)note(msg);
  }
  function confirmDelete(button){
    if(button.dataset.confirm)return true;
    const label=button.getAttribute('aria-label'),content=button.innerHTML;
    button.dataset.confirm='yes';button.textContent='确认删除';
    button.setAttribute('aria-label','确认'+(label||'删除待办'));
    button.addEventListener('blur',()=>{
      delete button.dataset.confirm;button.innerHTML=content;
      if(label)button.setAttribute('aria-label',label);else button.removeAttribute('aria-label');
    },{once:true});
    return false;
  }
  function taskEditor(task){
    const row=document.activeElement.closest('.hv-task');
    taskAnchor=task?{id:task.id,index:Array.from($('hvList').children).indexOf(row)}:null;
    const at=task?.at>Date.now()?task.at:0;
    show('task',task?'编辑待办':'添加待办',`<form id="hvEditor">
      <label>要记得做什么<input id="hvTitle" maxlength="40" placeholder="例如，傍晚去取快递" required autocomplete="off"></label>
      <label>提醒时间<select id="hvWhen"><option value="0">只记下来</option><option value="5">5 分钟后</option><option value="15">15 分钟后</option><option value="30">30 分钟后</option><option value="60">1 小时后</option><option value="custom">指定日期和时间</option></select></label>
      <input id="hvAt" type="datetime-local" aria-label="指定日期和时间" hidden>
      <p class="hv-fine">在终端运行时由桌宠提醒。关闭控制中心后仍生效。</p>
      <footer>${task?'<button type="button" class="hv-danger" id="hvRemove">删除</button>':'<button type="button" class="hv-muted" data-hv="close">取消</button>'}<button class="hv-primary">${task?'保存':'添加待办'}</button></footer>
    </form>`);
    $('hvTitle').value=task?.title||'';
    $('hvWhen').value=at?'custom':'0';
    const d=at||Date.now()+30*60_000;$('hvAt').value=window.shoreLocalDay(d)+'T'+time(d);
    $('hvWhen').onchange=()=>{$('hvAt').hidden=$('hvWhen').value!=='custom'};
    $('hvWhen').onchange();$('hvTitle').focus();$('hvTitle').select();
    $('hvEditor').onsubmit=async e=>{
      e.preventDefault();
      const m=$('hvWhen').value;
      const due=m==='custom'?new Date($('hvAt').value).getTime():+m?Date.now()+Number(m)*60000:0;
      taskMode='today';
      await submit(task?'edit':'add',{id:task?.id,title:$('hvTitle').value,at:due},due?'到点时，桌宠会提醒你。':'已放进待办');
    };
    if(task)$('hvRemove').onclick=()=>{
      if(confirmDelete($('hvRemove')))submit('remove',{id:task.id},'已移除待办');
    };
  }
  function history(){
    show('history','今日记录',`<div class="hv-history"></div><p class="hv-fine">这里记录本版小憩、完成的待办和专注。七日统计按本机日期更新。</p>`);
    const box=dialog.querySelector('.hv-history');
    if(!current.today.length)box.textContent='今天还没有记录。';
    for(const item of current.today){
      const row=document.createElement('div');
      row.innerHTML=`<time>${time(item.at)}</time>${icon(item.kind==='task'?'check':item.kind==='focus'?'clock':item.kind)}<span></span>${item.kind==='focus'?'':'<button class="hv-link" data-hv="undo">撤销</button>'}`;
      row.dataset.id=item.id;row.querySelector('span').textContent=item.title;box.append(row);
    }
  }
  function breakTick(){
    clearTimeout(restTimer);
    if(!dialog.open||!rest||hidden())return;
    const elapsed=Math.max(0,Date.now()-restStart);
    const left=Math.max(0,Math.ceil((rest-elapsed)/1000));
    $('hvRemain').textContent=left?String(left):'完成';
    $('hvRestUnit').hidden=!left;
    $('hvRestArc').style.strokeDashoffset=String(100*Math.min(1,elapsed/rest));
    $('hvRestMeter').style.transform='scaleX('+Math.min(1,elapsed/rest)+')';
    const inhale=elapsed%10000<4000;
    const cue=inhale?'慢慢吸气':'轻轻呼气';
    if(!left){
      dialog.querySelector('.hv-rest-art').classList.add('finished');
      $('hvBreath').textContent='休息结束';
      $('hvRestCopy').textContent='准备好就回来吧。';
      $('hvSaveRest').hidden=false;$('hvRestCancel').textContent='不记录';rest=0;
      return;
    }
    if($('hvBreath').textContent!==cue)$('hvBreath').textContent=cue;
    dialog.querySelector('.hv-orbit').classList.toggle('inhale',inhale);
    restTimer=setTimeout(breakTick,Math.max(30,(rest-elapsed)-(left-1)*1000+8));
  }
  function startRest(){
    rest=20000;restStart=Date.now();
    show('rest','远眺一会儿',`<div class="hv-rest-art">
      <div class="hv-orbit" role="timer" aria-label="远眺倒计时">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54"/><circle cx="60" cy="60" r="54" pathLength="100" stroke-dasharray="100" id="hvRestArc"/>
        </svg>
        <div><strong id="hvRemain"></strong><small id="hvRestUnit">秒</small></div>
      </div>
      <div class="hv-guide"><b id="hvBreath" role="status"></b><p id="hvRestCopy">望向远处，放松双眼。</p></div>
      <span class="hv-rest-track" aria-hidden="true"><i id="hvRestMeter"></i></span>
    </div><footer><button class="hv-muted" id="hvRestCancel" data-hv="close">提前结束</button><button id="hvSaveRest" class="hv-primary" data-hv="confirm-rest" hidden>记下这次远眺</button></footer>`);
    breakTick();
  }
  const feedbackTimers=new WeakMap();
  function pulse(b){
    if(hidden()||!shown||!b)return;
    clearTimeout(feedbackTimers.get(b));
    b.setAttribute('data-logged','');
    feedbackTimers.set(b,setTimeout(()=>b.removeAttribute('data-logged'),1200));
  }
  async function dispatch(b){
    if(!b||b.disabled||!current||b.ariaBusy==='true')return;
    const op=b.dataset.hv,id=Number(b.closest('[data-id]')?.dataset.id);
    if(op.startsWith('note-')&&$('hvNoteForm')?.ariaBusy==='true')return;
    switch(op){
      case 'quick':return quickAdd(b);
      case 'today':case 'finished':taskMode=op;paintTasks();return;
      case 'notes':return openNotes();
      case 'note-edit':return noteComposer(current.notes.find(n=>n.id===id));
      case 'note-cancel':return noteComposer();
      case 'note-toggle':{
        const n=current.notes.find(n=>n.id===id);
        if(n)return saveNote(op,{id,done:!n.done});
        return;
      }
      case 'note-remove':{
        if(confirmDelete(b))return saveNote(op,{id});
        return;
      }
      case 'scene':window.dispatchEvent(new Event('haven-scene'));return;
      case 'plan':return setPlans();
      case 'rest':return startRest();
      case 'confirm-rest':{
        if(rest||dialogType!=='rest')return;
        b.disabled=true;
        const saved=await change('log',{kind:'eyes'});
        b.disabled=false;
        if(saved&&b.isConnected&&dialog.open){dialog.close();pulse(root.querySelector('[data-kind="eyes"]'))}
        return;
      }
      case 'clear':dialog.querySelectorAll('select').forEach(s=>s.value='0');return;
      case 'add':return taskEditor();
      case 'focus':{
        const task=current.tasks.find(t=>t.id===id);
        if(!task)return;
        b.disabled=true;
        try{
          const result=await api.journal('start',{minutes:25,title:task.title});
          if(result?.error)note(result.error,true);
          else if(result?.timer?.end)note('开始专注：'+task.title);
          else note('暂时无法开始专注',true);
        }catch{note('暂时无法开始专注',true)}
        finally{b.disabled=false}
        return;
      }
      case 'edit':return taskEditor(current.tasks.find(t=>t.id===id));
      case 'finish':case 'later':if(await change(op,{id}))note(op==='later'?'已推迟 10 分钟':'已完成，可在「已完成」中恢复');return;
      case 'undo':if(await change('undo',{id})){if(dialog.open&&dialogType==='history')history();else note('已撤销')}return;
      case 'log':{
        const k=b.dataset.kind;
        b.setAttribute('aria-busy','true');
        try{
          if(await change('log',{kind:k})){pulse(b);if(!hidden())window.ShorePlanet?.react?.(k==='water'?'snack':'cuddle')}
        }finally{b.removeAttribute('aria-busy')}
        return;
      }
      case 'history':return history();
      case 'close':return dialog.close();
    }
  }
  dialog.addEventListener('click',e=>{
    if(e.target===dialog){
      const b=dialog.getBoundingClientRect();
      if(e.clientX<b.x||e.clientX>b.right||e.clientY<b.y||e.clientY>b.bottom)dialog.close();
    }else dispatch(e.target.closest('[data-hv]'));
  });
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    // Edge can still report the closing dialog's submit button as focused.
    if(dialogType==='task'&&shown&&(document.activeElement===document.body||dialog.contains(document.activeElement))){
      const rows=Array.from($('hvList').querySelectorAll('.hv-task'));
      const next=taskAnchor&&(rows.find(row=>+row.dataset.id===taskAnchor.id)||rows[Math.min(taskAnchor.index,rows.length-1)]);
      (next?.querySelector('.hv-item')||$('hvQuick')).focus();
    }
    clearTimeout(restTimer);rest=0;dialogType='';editingNote=0;noteDraft=null;taskAnchor=null;
  });
  function visibility(){
    if(hidden()){clearTimeout(wakeTimer);clearTimeout(restTimer);return}
    refresh();if(shown)window.refreshHavenUsage?.();
    if(rest&&dialog.open){
      breakTick();
    }
  }
  document.addEventListener('visibilitychange',visibility);
  new MutationObserver(visibility).observe(document.documentElement,{attributes:true,attributeFilter:['data-window-hidden']});
  window.addEventListener('pet-page',()=>{if(shown&&root.classList.contains('active'))paintGreeting()});
  api.onChanged(()=>{if(shown&&built)paintGreeting()});
  window.ShoreHaven={enter,leave,refresh,icon,lowMotion,openNotes,get current(){return current}};
  window.ShoreHaven.ready=root.classList.contains('active')?enter():refresh();
})();
