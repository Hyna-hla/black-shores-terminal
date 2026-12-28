// The frame has an opaque origin. Identify the sender by its own WindowProxy,
// never by an id supplied by the game. Storage is scoped to a single cabinet.
const channel='black-shores.pier.v1';
const games=[
  ['tank','赛博鱼缸','生物留影与造景','<path d="M8 29Q21 9 40 24L52 16V42L40 34Q19 49 8 29Z" fill="#56e1df"/><path d="M23 18L33 11L37 22M23 37L34 44V36" fill="#ffbc78"/><circle cx="18" cy="27" r="2.8" fill="#0a2542"/><circle cx="10" cy="12" r="4" stroke="#b3fff0" fill="none" stroke-width="2.5"/>'],
  ['drill','掘地求芯','钻矿脉，破星核','<path d="M11 8L29 10L42 23L25 41L11 27Z" fill="#93caff"/><path d="M28 41L42 26L53 51Z" fill="#ffb949"/><path d="M26 9L41 6L49 17L40 21M10 26L6 40L17 48L24 39" fill="#4c83d7"/><path d="M20 23L27 16L35 24L28 31Z" fill="#143454"/><path d="M35 44L45 34M41 47L48 40" stroke="#402523" stroke-width="2.6"/>'],
  ['mint','硬币工厂','合成与限时冲压','<g fill="#f29c36" stroke="#ffcf67" stroke-width="3"><path d="M6 42V48Q20 54 33 48V42M6 34V40Q20 46 33 40V34"/><ellipse cx="19.5" cy="33" rx="13.5" ry="5"/><circle cx="35" cy="21" r="15"/></g><path d="M35 12L43 21L35 30L27 21Z" fill="#ffeaa0"/>'],
  ['dust','3D物理粉尘沙盒','从盐水到晶簇','<path fill="#ad8dff" d="M7 29l21 11 22-11v9L28 51 7 39Z"/><path fill="#8265c7" d="M7 25l21-11 22 11-22 11Z"/><path fill="#f3c4ff" d="M13 6h6v6h-6zm16 5h5v6h-5zm12-6h9v9h-9zm-19 15h6v6h-6z"/>'],
  ['legs','画腿狂飙','画腿闯关，挑战纪录','<path fill="none" stroke="#ff80b0" stroke-width="5" stroke-linecap="round" d="M28 30q-12 27-20 13m23-16q18 3 12 19m-30-29H7m5 7H3"/><path d="M20 8h24l6 6v14l-6 6H20l-6-6V14Z" fill="#ff9bbf"/><path d="M31 15h16v11H31Z" fill="#192d50"/><path fill="#91fcf8" d="M34 18h4v5h-4zm7 0h3v5h-3z"/>'],
  ['timber','疯狂林场','伐木与车队调度','<path fill="#46c596" d="M6 42l10-14h-6L23 6l12 22h-6l10 14Z"/><path fill="#a0f1b2" d="M26 39l9-11h-5l10-15 12 15h-5l8 11Z"/><path stroke="#ffca82" stroke-width="7" d="M23 42v9m17-12v12"/>'],
  ['tribe','部落背包大作战','邻接配装，战术三选一','<path fill="none" stroke="#f29c71" stroke-width="5" d="M20 14q9-18 18 0"/><path fill="#ee8851" d="M10 16l8-5h22l8 5v33H10Z"/><path fill="#a4453c" d="M12 26h34v10H12Z"/><path fill="#ffdf8d" d="M21 24h16v12H21ZM7 28h6v15H7Zm38 0h6v15h-6z"/>'],
];
const storage=id=>'black-shores.pier.'+id+'.1';
function raw(id){
  try {return localStorage.getItem(storage(id));} catch {return null;}
}
function read(id){
  try {return JSON.parse(raw(id)) || {};} catch {return {};}
}
function awards(){
  return {crystal:read('drill').veinBest>=3,coin:read('mint').rushBest>=8};
}
export function pierMenu(){
  return '<div class="pierMenu" aria-label="休闲游戏">'+games.map(([id,title,tip,art],i)=>{
    const s=read(id);
    const note=id==='tank' && s.scene ? '已入住 '+(s.scene.population || 6)+' 只' :
      id==='drill' && s.totalBlocks ? '累计采掘 '+s.totalBlocks+' 块' :
      id==='mint' && s.stageId ? '第 '+s.stageId+' 关 · 连击 '+(s.rushBest||0) :
      id==='dust' && s.medals ? '实验 '+Object.values(s.medals).filter(Boolean).length+' / 3' :
      id==='legs' && s.laps ? '赛道 '+(Number(s.index)+1)+' · 完赛 '+Object.keys(s.laps).length+'/4' :
      id==='timber' && s.trucksOwned ? '重卡 '+s.trucksOwned+' 辆 · 委托 '+(s.vip?.completedCount||0) :
      id==='tribe' && s.wave ? '第 '+s.wave+' 波 · 击败 '+s.totalKills : tip;
    return `<button type="button" data-play="pier" data-pier="${id}" data-n="${i}">
      <svg aria-hidden="true" viewBox="0 0 58 58">${art}</svg>
      <span><b aria-label="${title}">${id==='dust'?'<em>3D</em>粉尘沙盒':title}</b><small>${note.replace(/[<>&]/g,'')}</small></span></button>`;
  }).join('')+'</div>';
}

export function openPier({pane,scenes,index,exit,offline,cartridge}){
  const [id,title]=cartridge ? [cartridge.id,cartridge.title] : games[index];
  pane.dataset.screen='pier';
  pane.innerHTML=`<div class="pierRoom">
    <div class="pierBar"><button class="arcBack" data-pier-exit>‹ 游乐场</button><b>${title}</b>
    <span class="pierStatus" role="status">载入中</span><button data-pier-pause disabled>暂停</button></div>
    <iframe sandbox="allow-scripts" allow="accelerometer; gyroscope" title="${title}" tabindex="0"></iframe>
    <div class="pierShade" hidden><div><strong></strong><p></p><button data-pier-resume class="arcPrimary">继续</button><button data-pier-return>返回游乐场</button></div></div>
    </div>`;
  const frame=pane.querySelector('iframe');
  const shade=pane.querySelector('.pierShade'),status=pane.querySelector('.pierStatus');
  const action=pane.querySelector('[data-pier-pause]'),resume=shade.querySelector('[data-pier-resume]');
  const leave=shade.querySelector('[data-pier-return]');
  let playing=false,dead=false,paused=false,leaving=false,saveFailed=false,last=raw(id),timer;
  const send=(kind,fields={})=>frame.contentWindow?.postMessage({channel,kind,...fields},'*');
  const position=()=>frame.contentWindow?.focus();
  function board(head,msg,fail=false){
    shade.hidden=false;
    frame.inert=true;
    shade.querySelector('strong').textContent=head;
    shade.querySelector('p').textContent=msg;
    resume.hidden=fail;
    (fail?leave:resume).focus({preventScroll:true});
  }
  function fail(reason){
    clearTimeout(timer);playing=false;action.disabled=true;status.textContent='载入失败';
    board('暂时无法打开'+title,reason||'请返回后重试。',true);
  }
  function toggle(next){
    if(!playing||paused===next||leaving)return;
    paused=next;
    send(paused?'pause':'resume');
    action.textContent=paused?'继续':'暂停';
    if(paused){
      board('已暂停',saveFailed?'本地空间不足，进度暂未保存。':({drill:'保留本趟矿物，下次从基地出发。',mint:'保留工厂进度和完赛纪录，退出会放弃未完成的挑战。',legs:'保留赛道、收藏和纪录，退出会结束本场比赛。',tribe:'交战中退出会回到本波整备，战术只在本局生效。',dust:'实验室保留已完成的成果，退出后恢复自由沙盘。'})[id]||'进度保存在本机。');
    }else{
      shade.hidden=true;frame.inert=false;position();
    }
  }
  function dispose(){
    if(dead)return;
    dead=true;clearTimeout(timer);
    window.removeEventListener('message',receive);
    document.removeEventListener('visibilitychange',visibility);
    frame.remove();
  }
  function done(){if(!dead){dispose();exit();}}
  function requestExit(){
    if(leaving||dead)return;
    if(!playing){done();return;}
    if(saveFailed && leave.textContent==='放弃未存进度' && paused){done();return;}
    if(saveFailed && leave.textContent!=='放弃未存进度'){
      toggle(true);leave.textContent='放弃未存进度';return;
    }
    leaving=true;frame.inert=true;send('leave');
    timer=setTimeout(()=>{
      leaving=false;toggle(true);saveFailed=true;
      board('进度仍在保存','可以继续游戏并稍后重试。');
    },id==='dust'?9000:3000);
  }
  function receive(event){
    const m=event.data;
    if(dead||event.source!==frame.contentWindow||m?.channel!==channel)return;
    if(m.kind==='hello'&&!playing){send('init',{data:last,awards:awards(),...cartridge?.init});return;}
    if(id==='cabin'&&m.kind==='homeAsset'){
      cartridge?.resident?.(m.id,(kind,payload,transfer=[])=>{
        if(!dead&&!leaving)frame.contentWindow?.postMessage({channel,kind,...payload},'*',transfer);
      });
      return;
    }
    if(id==='road'&&m.kind==='roadResume'&&paused)toggle(false);
    if((id==='blackice'||id==='pachinko')&&m.kind==='pierResume'&&paused)toggle(false);
    if(id==='road'&&m.kind==='expand')pane.classList.toggle('cinema');
    if(m.kind==='failed'){fail(m.reason);return;}
    if(m.kind==='ready'&&!playing){
      clearTimeout(timer);playing=true;action.disabled=false;
      status.textContent=last?'已读档':'自动保存';
      if(document.hidden)toggle(true);else position();
    }
    if(!playing)return;
    if(m.kind==='back'){back();return;}
    if(m.kind==='hidden'){toggle(true);return;}
    if(m.kind==='left'&&leaving){done();return;}
    if(m.kind!=='writeError'&&(m.kind!=='save'||typeof m.data!=='string'))return;
    try {
      if(m.kind==='writeError'||m.data.length>(id==='dust'?4150000:id==='wall60'?1400000:360000))throw Error('save too big');
      const payload=JSON.parse(m.data);
      if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('bad data');
      if(m.data!==last)localStorage.setItem(storage(id),m.data);
      last=m.data;saveFailed=false;status.textContent='已保存';leave.textContent='返回游乐场';
    } catch {
      saveFailed=true;status.textContent='存档失败';
      if(leaving&&leave.textContent!=='放弃未存进度'){
        clearTimeout(timer);leaving=false;toggle(true);leave.textContent='放弃未存进度';
        board('存档失败','请检查本地空间。继续游戏可以重试保存。');
      }
    }
    send('saved',{ok:!saveFailed,...(m.seq!==undefined?{seq:m.seq}:{})});
  }
  function back(){if(!playing||paused)requestExit();else toggle(true);}
  function visibility(){if(document.hidden)toggle(true);}
  window.addEventListener('message',receive);
  document.addEventListener('visibilitychange',visibility);
  pane.querySelector('[data-pier-exit]').onclick=requestExit;
  action.onclick=()=>toggle(!paused);
  resume.onclick=()=>toggle(false);
  leave.onclick=requestExit;
  frame.onerror=()=>fail();
  timer=setTimeout(()=>fail(),14000);
  if(offline?.[id])frame.srcdoc=offline[id];
  else frame.src=new URL('../pier/'+(cartridge?.page||id)+'.html',scenes).href;
  return {back,dispose};
}
