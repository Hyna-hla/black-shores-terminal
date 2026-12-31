'use strict';
window.ArcadeFiles=(()=>{
  const api=window.settingsAPI, archive=window.ArcadeArchive;
  const modal=document.createElement('dialog');
  modal.id='arcadeFilesDialog';
  modal.setAttribute('aria-labelledby','arcadeFilesTitle');
  modal.setAttribute('aria-modal','true');
  modal.innerHTML=`
    <header>
      <svg class="af-mark" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M5 12h30v6H5zm3 6v15h24V18m-17 5h10M11 8h18M15 4h10"/>
        <path d="M20 26l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z" fill="currentColor" stroke="none"/>
      </svg>
      <div><small>BLACK SHORES　/　ARCADE</small><h2 id="arcadeFilesTitle">游乐场存档</h2></div>
      <button type="button" data-op="close" aria-label="关闭存档面板" aria-keyshortcuts="Escape" autofocus>×</button>
    </header>
    <div class="af-content">
      <section class="af-local" aria-labelledby="afLocalTitle">
        <div class="af-row">
          <h3 id="afLocalTitle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6"/></svg>本机进度</h3>
          <b id="afCount"></b>
        </div>
        <p id="afGames"></p>
        <div class="af-actions">
          <button data-op="export" class="af-primary">整包备份</button>
          <button data-op="pick">从文件恢复</button>
          <button data-op="previous" hidden>撤销上次恢复</button>
        </div>
        <p>包含游乐场游戏、演武战绩、王冠、赐福及长廊收藏。账号、聊天、辉晶余额与其他终端数据留在本机。</p>
      </section>
      <section class="af-cloud" aria-labelledby="afCloudTitle">
        <div class="af-row">
          <h3 id="afCloudTitle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17H6a4 4 0 0 1-1-8 7 7 0 0 1 13-1 4.6 4.6 0 0 1 0 9h-1m-8-3 3-3 3 3m-3-3v10"/></svg>跨设备同步</h3>
          <b id="afSync"></b>
        </div>
        <p id="afPath"></p>
        <p>两台电脑选择同一个云盘文件夹。打开控制中心、返回大厅时自动同步，游戏中暂缓。两边都改过时由你选版本。</p>
        <div class="af-actions">
          <button data-op="choose">选择同步文件夹</button>
          <button data-op="sync" hidden>立即同步</button>
          <button data-op="stop" hidden>断开同步</button>
        </div>
      </section>
      <section id="afReview" role="region" aria-labelledby="afReviewTitle" aria-describedby="afReviewText" tabindex="-1" hidden>
        <h3 id="afReviewTitle"></h3><p id="afReviewText"></p><div class="af-actions"></div>
      </section>
    </div>
    <footer role="status" aria-live="polite" aria-atomic="true"></footer>`;
  document.body.append(modal);
  const $=selector=>modal.querySelector(selector), btn=op=>$('[data-op="'+op+'"]');
  const when=ms=>new Date(ms).toLocaleString('zh-CN',{hour12:false});
  let busy=false,enabled=false,issue=false,syncTimer=0,notice='',reviewing=false;
  const idle=()=>window.ShoreArcadeV38?.savesIdle?.() && window.ShoreRetention?.getState;
  const collect=()=>archive.collect(localStorage,window.ShoreRetention.getState());
  const same=(a,b)=>Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>a[k]===b[k]);
  function updateBadge() {
    for (const id of ['arFiles','btnArcadeFiles','glFiles']) {
      const el=document.getElementById(id);
      if(!el)continue;
      el.classList.toggle('af-attention',issue);
      el.title=issue?notice:'整包备份、恢复与跨设备同步';
    }
  }
  function status(text,warning=false) {
    notice=text;issue=warning;
    $('footer').textContent=text;
    $('footer').classList.toggle('af-warn',warning);
    updateBadge();
  }
  async function call(op,payload) {
    const result=await api.arcadeFiles(op,payload);
    if (!result || result.error) throw Error(result?.error||'无法访问游乐场存档');
    return result;
  }
  function names(ids) {
    const titles={...window.ShoreArcadeV38.saveNames(),arena:'演武战绩',shelf:'长廊收藏',rewards:'游乐场成就'};
    return ids.map(id=>titles[id]).join('、')||'暂无游戏记录';
  }
  async function refresh() {
    const prefs=await call('status');
    enabled=!!prefs.folder;
    btn('previous').hidden=!prefs.prior;
    if(prefs.prior)btn('previous').title='恢复到 '+when(prefs.prior)+' 的本机进度';
    btn('sync').hidden=btn('stop').hidden=!enabled;
    btn('choose').textContent=enabled?'更换文件夹':'选择同步文件夹';
    $('#afSync').classList.toggle('af-connected',enabled);
    $('#afSync').textContent=enabled?'已连接 · 本机 '+prefs.device:'未连接';
    $('#afPath').textContent=prefs.folder;
    $('#afPath').hidden=!enabled;
    const data=collect(),items=Object.keys(data);
    $('#afCount').textContent=items.length+' 份记录';
    $('#afGames').textContent=items.length?names(items):'开始游戏后，可将已保存的进度备份到一份文件。';
    btn('export').disabled=!items.length;
  }
  let reviewOrigin=null;
  function hideReview() {
    const panel=$('#afReview');
    if(modal.open && panel.contains(document.activeElement)){
      const target=reviewOrigin?.isConnected && !reviewOrigin.hidden ? reviewOrigin : btn('close');
      target.focus({preventScroll:true});
    }
    reviewOrigin=null;
    reviewing=false;panel.hidden=true;
    $('#afReview .af-actions').replaceChildren();
  }
  function review(title,text,options) {
    hideReview();reviewing=true;
    const panel=$('#afReview');
    reviewOrigin=document.activeElement;
    panel.classList.toggle('af-conflict',!!options[0]?.[2]);
    $('#afReview h3').textContent=title;
    $('#afReview p').textContent=text;
    const cancel=()=>{hideReview();status('已取消，本机进度未变。',!!options[0]?.[2]);};
    for (const [label,fn,tip,version] of [...options,['取消',cancel]]) {
      const b=document.createElement('button');
      b.type='button';
      if (version) {
        // Device names, dates and save contents are text, never markup.
        const name=document.createElement('strong'),meta=document.createElement('span'),games=document.createElement('span');
        name.textContent=label;
        meta.className='af-meta';meta.textContent=version;
        games.className='af-games';games.textContent=tip;
        b.append(name,meta,games);
        b.title=tip;
      } else b.textContent=label;
      if (fn===cancel) b.className='af-cancel';
      b.onclick=()=>perform(fn);
      $('#afReview .af-actions').append(b);
    }
    panel.hidden=false;
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  async function apply(data,expected) {
    archive.validate(data);
    if(!idle() || !same(collect(),expected))throw Error('本机进度已变化，请返回大厅后重试');
    await call('protect',{data:expected});
    if(!idle() || !same(collect(),expected))throw Error('本机进度已变化，请重试');
    const core=window.ShoreRetention,old=core.getState();
    const session=archive.replace(localStorage,data,old);
    try {
      if (!await api.saveRetention(session.next))throw Error('无法写入游乐场成就');
      core.hydrate(session.next,{merge:false,persistRemote:false});
      api.flushArcadeStorage();
      window.ShoreArcadeV38.rereadSaves();
    } catch(e) {
      session.rollback();
      core.hydrate(old,{merge:false,persistRemote:false});
      await api.saveRetention(old).catch(()=>{});
      api.flushArcadeStorage();
      window.ShoreArcadeV38.rereadSaves();
      throw Error('恢复失败，已回退到本机进度。'+e.message);
    }
  }
  async function syncNow(choice,revision) {
    if(!enabled||!idle())return;
    const local=collect();
    const out=await call('sync',{data:local,choice,revision});
    if (out.kind==='conflict') {
      status('多台设备的进度不同。请选择要保留的整包版本。',true);
      if(modal.open)review('选择同步版本','选中的进度将同步到其他设备。恢复前自动保留一份本机副本。',[
        ['保留本机',()=>syncNow('local',out.revision),names(Object.keys(local)),
          '当前进度 · '+Object.keys(local).length+' 份'],
        ...out.options.map(p=>['设备 '+p.device,()=>syncNow(p.id,out.revision),names(p.items),
          when(p.savedAt)+' · '+p.items.length+' 份'])
      ]);
      return;
    }
    if(out.kind==='pull') {
      await apply(out.data,local);
      try {await call('commit',{ticket:out.ticket});}
      catch {throw Error('已恢复进度，云盘未完成同步。请稍后点「立即同步」。');}
    }
    hideReview();
    if(out.kind==='off'){enabled=false;return;}
    const msg={push:'本机进度已写入同步目录',pull:'已恢复同步目录中的新进度',same:'两端进度一致'};
    status((msg[out.kind]||'同步完成')+' · '+when(Date.now()));
  }
  async function perform(fn) {
    if(busy)return;
    busy=true;modal.setAttribute('aria-busy','true');
    try {
      await fn();
      if(modal.open)await refresh();
    } catch(e) {
      if(e?.name==='QuotaExceededError')status('本机存储空间不足，已保留原进度。',true);
      else status(String(e?.message||'存档操作未完成'),true);
    } finally {busy=false;modal.removeAttribute('aria-busy');}
  }
  async function action(op) {
    if(op==='close'){modal.close();return;}
    hideReview();
    if(!idle())throw Error('请先结束游戏并返回大厅');
    if(op==='pick'||op==='previous') {
      const before=collect(),out=await call(op);
      if(out.kind==='cancel')return;
      const summary=when(out.savedAt)+' · '+names(Object.keys(out.data));
      review(op==='pick'?'恢复整包存档？':'撤销上次恢复？',summary+'。将替换本机全部游乐场进度，恢复前会保留本机副本。'+(enabled?'此更改也会同步到其他设备。':''),[
        ['确认恢复',async()=>{
          await apply(out.data,before);
          hideReview();
          status('已恢复游乐场进度，可撤销本次操作。');
          checkpoint();
        }]
      ]);
      return;
    }
    if(op==='export') {
      const out=await call(op,{data:collect()});
      if(out.kind==='exported')status('备份已保存 · '+out.file);
    } else if(op==='choose') {
      const out=await call(op);
      if(out.kind==='cancel')return;
      enabled=true;await refresh();await syncNow();
    } else if(op==='sync')await syncNow();
    else if(op==='stop'){
      await call(op);enabled=false;
      status('已断开同步，本机和云盘文件均保留。');
    }
  }
  function open() {
    if(modal.open||busy)return;
    hideReview();modal.showModal();
    $('.af-content').scrollTop=0;
    perform(async()=>{
      await refresh();
      if(enabled)await syncNow();
      else if(!notice)status('换机时，在新电脑上选择「从文件恢复」。');
    });
  }
  function check() {
    if(!busy && !reviewing && enabled && idle())perform(()=>syncNow());
  }
  function checkpoint() {
    clearTimeout(syncTimer);
    if(enabled)syncTimer=setTimeout(check,350);
  }
  modal.addEventListener('click',e=>{
    const op=e.target.closest('button')?.dataset.op;
    if(op)perform(()=>action(op));
  });
  // A native close event can arrive after the same dialog has been reopened.
  modal.addEventListener('close',()=>{if(!modal.open)hideReview();});
  modal.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  window.addEventListener('keydown',e=>{
    if(!modal.open)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape'){e.preventDefault();if(!busy)modal.close();}
  },true);
  document.getElementById('btnArcadeFiles')?.addEventListener('click',open);
  window.addEventListener('DOMContentLoaded',()=>{
    if(!api?.arcadeFiles)return;
    call('status').then(prefs=>{
      enabled=!!prefs.folder;
      if(enabled)syncTimer=setTimeout(check,1400);
    }).catch(e=>status(e.message,true));
    setInterval(()=>{if(!document.hidden && !modal.open)check();},60000);
    window.addEventListener('focus',()=>{if(!modal.open)checkpoint();});
  },{once:true});
  return {open,checkpoint,updateBadge};
})();
