'use strict';
(() => {
  const $=id=>document.getElementById('ac-'+id);
  const page=document.getElementById('tab-accounts'), api=window.settingsAPI, dialog=$('dialog');
  const shapes={
    star:'M12 2L15 8.5 22 9 17 14 18.5 21 12 17.5 5.5 21 7 14 2 9 9 8.5Z',
    terminal:'M4 4H20Q22 4 22 6V18Q22 20 20 20H4Q2 20 2 18V6Q2 4 4 4 M6 9L9 12 6 15M12 15H17',
    orbit:'M18 12A6 6 0 1 1 6 12A6 6 0 1 1 18 12ZM3 14Q-2 21 7 19Q21 15 22 7Q22 3 15 6',
    code:'M7 6L1 12 7 18M17 6L23 12 17 18M14 4L10 20',
    box:'M12 2L21 7V17L12 22 3 17V7L12 2M3 7L12 12 21 7M12 12V22M7.5 4.5L16.5 9',
    grid:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
    waves:'M2 7Q5 4 9 7T16 7T22 7M2 12Q5 9 9 12T16 12T22 12M2 17Q5 14 9 17T16 17T22 17',
    sun:'M12 2V6M12 18V22M2 12H6M18 12H22M5 5L8 8M16 16L19 19M5 19L8 16M16 8L19 5M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
    case:'M3 7H21V20H3ZM8 7V4H16V7M3 12Q12 15 21 12M12 12V15',
    plus:'M4 12H20M12 4V20',close:'M6 6L18 18M18 6L6 18',
    search:'M16 10a6.5 6.5 0 1 0-13 0 6.5 6.5 0 1 0 13 0M14 15L21 22',
    reload:'M20 11a8 8 0 0 0-14-4L3 10M3 4V10H9M4 13a8 8 0 0 0 14 4L21 14M21 20V14H15',
    external:'M6 18L19 5M7 5H19V17',shield:'M12 2L21 6L20 14Q18 20 12 22Q4 19 4 14L3 6ZM8 12L11 15 16 9',
    folder:'M2 6H10L12 8H22V20H2ZM2 11H22',edit:'M3 21L8 20 21 7 17 3 4 16ZM14 6L18 10',
    tune:'M3 7H7M11 7H21M3 17H13M17 17H21M11 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0M17 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
    swap:'M3 8H20L15 3M21 16H4L9 21', tick:'M4 12L10 18 20 6',more:'M5 12h.1M12 12h.1M19 12h.1',
    time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    arrow:'M9 5l7 7-7 7'
  };
  const node=(type,cls='',text='')=>{
    const el=document.createElement(type);if(cls)el.className=cls;
    if(text)el.textContent=text;return el;
  };
  function icon(id){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const path=document.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',shapes[id]);svg.append(path);return svg;
  }
  page.querySelectorAll('[data-ac-icon]').forEach(el=>el.replaceWith(icon(el.dataset.acIcon)));
  page.querySelector('.ac-title h2').textContent='AI 账号中心';
  const tokens=node('button','ac-btn ac-plain','Token 统计');
  tokens.type='button';tokens.setAttribute('data-token-usage','');tokens.setAttribute('aria-haspopup','dialog');
  tokens.prepend(icon('waves'));
  $('summary').after(tokens);
  $('summary').setAttribute('role','status');
  $('filter').setAttribute('aria-keyshortcuts','Control+f Meta+f');
  const button=(op,text,id='',cls='',glyph='')=>{
    const b=node('button','ac-btn '+cls,text);b.type='button';b.dataset.op=op;
    if (id)b.dataset.id=id;
    if (glyph)b.prepend(icon(glyph));
    return b;
  };
  let data,pid='',modalVersion=0,alertMsg='',problem=false,clearNotice,mode='',editId='',inFlight=false;
  const platform=()=>data.platforms.find(p=>p.id===pid);
  const row=id=>data.items.find(a=>a.id===id);
  const method=id=>data.platforms.flatMap(p=>p.methods).find(m=>m.id===id);
  const nativeAccount=a=>['codex','codexApp','t3'].includes(a?.method);
  const hasCLI=a=>a.method==='t3'?method('t3')?.found:method('codex')?.found;
  const normalize=s=>s.toLowerCase().replace(/[\s_·-]/g,'');
  const launchTerms={
    web:['web','网页版'],cli:['cli','命令行'],app:['app','桌面版'],
    ide:['ide','桌面版','编辑器'],zed:['app','桌面版']
  };
  // Each word must match the same platform, account and launch method.
  function hits(p,q,all){
    if(!q)return {platform:true,items:all};
    const terms=q.split(/\s+/).filter(Boolean).map(t=>normalize(t)||t);
    const info=[p.name,p.id,p.id==='antigravity'?'反重力':''].map(normalize),hint=normalize(p.hint);
    const methods=new Map(p.methods.map(m=>[m.id,[normalize(m.label),...(launchTerms[m.type]||[])]]));
    const contains=(keys,t)=>keys.some(k=>k.includes(t));
    const mentionsMethod=t=>p.methods.some(m=>contains(methods.get(m.id),t));
    // Hints can list several choices, e.g. “桌面版与命令行”. Do not assign all of them to every account.
    const words=terms.filter(t=>!contains(info,t)&&(!hint.includes(t)||mentionsMethod(t)));
    if(!words.length)return {platform:true,items:all};
    const match=(id,keys=[])=>words.every(t=>contains(methods.get(id),t)||contains(keys,t));
    return {
      platform:!all.length&&p.methods.some(m=>match(m.id)),
      items:all.filter(a=>match(a.method,[normalize(a.name),normalize(a.tag)]))
    };
  }
  const when=(ts)=>new Date(ts).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  const active=()=>document.querySelector('.app')?.dataset.active==='accounts';
  const query=()=>$('filter').value.toLowerCase().trim();
  // Highlight literal matches only. Normalized aliases are still handled by hits().
  function highlight(el){
    const words=query().split(/\s+/).filter(Boolean);
    if(!words.length)return el;
    const text=el.textContent, lower=text.toLowerCase(), parts=[];
    let start=0;
    while(start<text.length){
      let pos=text.length,end=text.length;
      for(const word of words){
        const i=lower.indexOf(word,start);
        if(i>=0&&(i<pos||i===pos&&i+word.length>end)){pos=i;end=i+word.length;}
      }
      parts.push(text.slice(start,pos));
      if(pos<text.length)parts.push(node('mark','',text.slice(pos,end)));
      start=end;
    }
    el.replaceChildren(...parts);
    return el;
  }
  function feedback(msg,err=false){
    clearTimeout(clearNotice);
    alertMsg=msg;problem=err;
    if(msg&&!err)clearNotice=setTimeout(()=>{alertMsg='';notice();},6200);
    notice();
  }
  function notice(){
    const b=data?.busy,a=b?.id&&row(b.id),p=a&&data.platforms.find(v=>v.id===a.platform);
    const msg=b?((p?p.name+' · '+a.name+'　':'')+b.text):alertMsg;
    const n=$('notice');
    n.hidden=!msg;n.querySelector('span').textContent=msg;
    n.classList.toggle('ac-alert',problem&&!b);
    const stop=n.querySelector('button');stop.hidden=!b?.cancellable;stop.disabled=!b?.cancellable;
    n.classList.toggle('ac-wait',!!b);
  }
  function firstLoad(failed=false){
    $('summary').textContent=failed?'检测未完成':'正在检测客户端…';
    $('detail').setAttribute('aria-busy',String(!failed));
    $('filter').disabled=$('overview').disabled=true;
    page.querySelector('[data-op=refresh]').disabled=!failed;
    const hero=$('hero'),copy=node('div','ac-hcopy');
    hero.className='ac-placeholder';
    copy.append(node('h3','',failed?'暂时无法载入账号':'正在读取本地账号'),
      node('p','',failed?'请点击「重新检测」再试一次。':'正在检查可用的启动方式。'));
    hero.replaceChildren(icon(failed?'reload':'time'),copy);
  }
  async function call(op='list',payload={},silent=false) {
    if(!data){feedback('');firstLoad();}
    let res;
    try {res=await api.accounts(op,payload);} catch {res={ok:false,msg:'暂时无法连接到账号管理。'};}
    if (!res) res={ok:false,msg:'账号服务未响应，请重试。'};
    if (res.data && (!data||res.data.revision>=data.revision)) {
      if(!data){
        $('detail').setAttribute('aria-busy','false');
        $('filter').disabled=$('overview').disabled=false;
        feedback('');
      }
      data=res.data;
      if(pid!=='overview' && (!pid || !platform()))pid=data.focus;
      render();
    }
    if(!data)firstLoad(true);
    if (!silent && res.msg)feedback(res.msg,!res.ok);
    else if (!res.ok&&!data)feedback(res.msg,true);
    return res;
  }
  function mark(p){
    if(p.logo){
      const img=node('img','ac-logo');img.alt='';img.src=p.logo;return img;
    }
    const badge=node('span','ac-mark');
    badge.dataset.family=p.id.replace(/_cn$/,'');
    badge.append(icon(p.icon));return badge;
  }
  function platformList(){
    const q=query(), list=$('platforms'), old=list.scrollTop,groups=[[],[],[],[]];
    const results=[];
    $('overview').setAttribute('aria-pressed',String(!q&&pid==='overview'));
    for(const p of data.platforms){
      const all=data.items.filter(a=>a.platform===p.id);
      const {platform:include,items}=hits(p,q,all);
      if(!include&&!items.length)continue;
      if(q)results.push({p,items});
      const detected=p.methods.some(m=>m.found&&m.type!=='web'&&m.id!=='t3');
      const b=button('platform', '', p.id,'ac-platform');
      b.append(mark(p),node('span','ac-pname',p.name));
      b.setAttribute('aria-pressed',String(!q&&pid===p.id));b.title=p.name+' · '+p.hint;
      if(items.length)b.append(node('span','ac-count',String(items.length)));
      groups[p.pinned?0:all.length?1:detected?2:3].push(b);
    }
    list.replaceChildren();
    groups.forEach((group,i)=>{
      if (!group.length)return;
      const title=node('div','ac-group',['已置顶','我的平台','已安装应用','更多平台'][i]);
      title.prepend(icon(['star','case','box','grid'][i]));
      title.append(node('span','',String(group.length).padStart(2,'0')));
      list.append(title,...group);
    });
    if (!list.childElementCount)list.append(node('p','ac-zero','没有匹配项'));
    list.scrollTop=old;return results;
  }
  function status(a,compact=false) {
    if(nativeAccount(a)&&hasCLI(a)||a.status&&['agy','claude'].includes(a.method)) {
      const s=a.status;
      if (s?.state==='in')return [s.identity||'ChatGPT',s.plan,!compact&&'登录已确认'].filter(Boolean).join(' · ');
      return s?.state==='out'?'未登录':a.opened?'登录待检查':'待登录';
    }
    if(a.temporary)return '上次使用无痕窗口 · 暂不在托盘显示';
    if(a.confirmed)return '手动确认于 '+when(a.confirmed);
    const web=method(a.method)?.type==='web';
    if (!a.opened) return web?'首次打开后登录':'等待首次登录';
    return web?'请在网页确认登录':'请在客户端确认登录';
  }
  function shortLabel(a) {
    const m=method(a.method);
    return m.type==='web'?a.browser+' · '+m.label:m.label;
  }
  function title(p,items){
    const h=node('div','ac-hname');h.append(mark(p),node('h3','',p.name));
    const num=node('span','ac-small',items.length+' 个账号');
    const star=button('pin',p.pinned?'已置顶':'置顶',p.id,'ac-plain ac-pin','star');
    star.setAttribute('aria-pressed',String(p.pinned));
    $('head').replaceChildren(h,num,star,button('clients','启动方式','','ac-plain','tune'));
  }
  let quotaTimer;
  function updateResets(){
    clearTimeout(quotaTimer);
    if(!active()||document.hidden)return;
    let next=Infinity;
    const now=Date.now();
    for(const time of $('hero').querySelectorAll('time[data-reset]')){
      const ms=Number(time.dataset.reset)-now, card=time.closest('.ac-limit');
      if(ms<=0){
        card.dataset.level='stale';
        card.querySelector('.ac-left').textContent='待刷新';
        card.querySelector('.ac-meter').hidden=true;
        time.textContent='已到重置时间，请刷新额度';
        continue;
      }
      const mins=Math.ceil(ms/60000),hours=Math.floor(mins/60),days=Math.floor(hours/24);
      const span=days?[days+' 天',hours%24&&hours%24+' 小时']:hours?[hours+' 小时',mins%60&&mins%60+' 分']:[mins+' 分钟'];
      time.textContent=span.filter(Boolean).join(' ')+'后重置';
      next=Math.min(next,ms);
    }
    // One bounded timer for the visible hero, including clients with many model limits.
    if(Number.isFinite(next))quotaTimer=setTimeout(updateResets,Math.min(60000,next+30));
  }
  function limits(a,hero) {
    const info=a?.status;
    if(!info?.limits?.length)return;
    const strip=node('div','ac-quota');
    for (const q of info.limits) {
      const n=q.minutes;
      const title=q.title||(!n?'当前周期': n%1440===0?n/1440+' 天':n%60===0?n/60+' 小时':n+' 分钟');
      const left=Math.min(100,Math.max(0,q.left)), pct=Number(left.toFixed(1))+'%';
      const w=node('div','ac-limit'),line=node('div','ac-limit-head');
      w.dataset.level=left<20?'low':left<50?'mid':'high';
      const label=node('b','',title);label.title=title;
      const value=node('span','ac-left',left<20?'仅余 ':'剩余 ');
      value.append(node('strong','',pct));
      line.append(label,value);
      const meter=node('div','ac-meter'),bar=node('i','');
      meter.setAttribute('role','meter');
      meter.setAttribute('aria-label',title+'剩余额度');
      meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax','100');
      meter.setAttribute('aria-valuenow',String(left));meter.setAttribute('aria-valuetext',pct);
      bar.style.transform='scaleX('+left/100+')';meter.append(bar);w.append(line,meter);
      if(q.resets){
        const reset=node('small','ac-reset'),time=node('time');
        time.dateTime=new Date(q.resets).toISOString();time.dataset.reset=q.resets;
        time.title=when(q.resets)+' 重置';
        reset.append(icon('time'),time,node('span','',when(q.resets)));
        w.append(reset);
      }
      strip.append(w);
    }
    hero.append(strip);
    updateResets();
  }
  function mainAction(a,current){
    const useAuth=nativeAccount(a)&&hasCLI(a);
    const login=useAuth && a.status?.state!=='in' && (!a.opened||a.status?.state==='out');
    const op=login?'login':'open';
    const label=login?'登录':a.temporary?(current?'常规打开':'切换并常规打开'):
      current?'打开'+(method(a.method).type==='cli'?' CLI':method(a.method).type==='web'?'网页':'应用'):'切换并打开';
    return button(op,label,a.id,current?'ac-light':'ac-go',login?'external':current?'external':'swap');
  }
  function hero(p,a){
    const h=$('hero'), area=node('div','ac-hcopy'), stack=node('div','ac-stack');
    h.className=a?'ac-ready':'ac-fresh'; h.replaceChildren();
    if(!a) {
      area.append(node('div','ac-kicker',p.hint),node('h3','','添加第一个账号'),
        node('p','','为账号取个容易辨认的名字，再到独立窗口登录。'));
      h.append(area);
      return;
    }
    const kick=node('div','ac-kicker');
    kick.append(node('span','ac-signal','当前账号'),node('span','ac-launch',shortLabel(a)));
    const name=node('h3','',a.name); name.title=a.name;
    const identity=node('div','ac-identity');
    identity.append(name);
    if(a.tag){const tag=node('strong','ac-tag',a.tag);tag.title=a.tag;identity.append(tag);}
    const state=node('p','ac-status',status(a));
    if(!a.temporary&&(a.status?.state==='in'||a.confirmed))state.prepend(icon('shield'));
    area.append(kick,identity,state);
    stack.append(mainAction(a,true));
    if(nativeAccount(a)&&hasCLI(a)||a.method==='claude'){
      stack.append(button('check','检查登录',a.id,'ac-ghost','reload'));
    } else if(a.method==='agy')stack.append(button('quota','查询额度',a.id,'ac-ghost','reload'));
    else if(method(a.method).type==='web')stack.append(button('private','无痕窗口',a.id,'ac-ghost','shield'));
    else stack.append(button('edit','管理账号',a.id,'ac-ghost','tune'));
    h.append(area,stack);
    limits(a,h);
  }
  function item(a){
    const r=node('div','ac-row'),chosen=data.current[a.platform]===a.id;
    r.classList.toggle('ac-selected',chosen);
    const badge=node('span','ac-badge',Array.from(a.name)[0].toUpperCase());
    const text=node('div','ac-info'),line=node('div','ac-name'),name=node('b','',a.name);
    name.title=a.name;line.append(highlight(name));
    if(chosen){
      const current=node('strong','ac-current','当前');
      current.prepend(icon('tick'));line.append(current);
    }
    if(a.tag){const tag=node('strong','ac-cat',a.tag);tag.title=a.tag;line.append(highlight(tag));}
    const brief=node('span','ac-small',shortLabel(a)+' · '+(chosen&&a.opened&&!a.temporary?'上次打开 '+when(a.opened):status(a)));
    brief.title=brief.textContent;text.append(line,highlight(brief));r.append(badge,text);
    const tools=node('div','ac-tools');
    if (!chosen) {
      tools.append(button('select','设为当前',a.id,'ac-plain'),mainAction(a,false));
    } else if(query()){
      const action=mainAction(a,true);action.classList.replace('ac-light','ac-go');tools.append(action);
    } else if(!nativeAccount(a)&&!['agy','claude'].includes(a.method)&&a.opened&&!a.temporary)tools.append(button('confirm',a.confirmed?'取消标记':'已确认登录',a.id,'ac-plain','tick'));
    const manage=button('edit','管理',a.id,'ac-plain','edit');manage.title='管理 '+a.name;
    tools.append(manage); r.append(tools);return r;
  }
  function searchResults(results){
    const head=node('div','ac-hname'),count=results.reduce((n,v)=>n+v.items.length,0);
    const info=node('span','ac-small',count+' 个账号 · '+results.length+' 个平台');
    info.setAttribute('role','status');head.append(icon('search'),node('h3','','搜索结果'));
    $('head').replaceChildren(head,info,button('clearSearch','清空搜索','','ac-plain','close'));
    const hero=$('hero'),rows=$('rows');hero.replaceChildren();rows.replaceChildren();$('foot').replaceChildren();
    if(!results.length){
      hero.className='ac-fresh ac-empty';const text=node('div','ac-hcopy');
      text.append(node('h3','','没有匹配项'),
        node('p','','试试平台名、账号名或标签，按 Esc 回到原页面。'));hero.append(text);
    }else{
      hero.className='ac-folded';
      results.sort((x,y)=>Number(!x.items.length)-Number(!y.items.length)||Number(y.p.pinned)-Number(x.p.pinned));
      for(const {p,items} of results){
        const box=node('section','ac-rowbox ac-hits');
        const b=button('platform','',p.id,'ac-board-name ac-plain');
        b.append(mark(p),highlight(node('b','',p.name)),node('span','ac-small',items.length?items.length+' 个账号 · 管理平台':'查看启动方式'),icon('arrow'));
        box.append(b);
        for(const a of [...items].sort((x,y)=>y.opened-x.opened))box.append(item(a));
        rows.append(box);
      }
    }
    lockActions();notice();
  }
  function lockActions(){
    for(const b of page.querySelectorAll('button[data-op]')){
      if(!dialog.contains(b)&&!['platform','overview','clearSearch','cancel','dismiss'].includes(b.dataset.op))b.disabled=!!data.busy;
    }
  }
  function overview(){
    const shown=data.platforms.map(p=>({p,a:row(data.current[p.id])})).filter(v=>v.a);
    shown.sort((x,y)=>Number(y.p.pinned)-Number(x.p.pinned)||y.a.opened-x.a.opened);
    const h=node('div','ac-hname');h.append(icon('grid'),node('h3','','账号总览'));
    $('head').replaceChildren(h,node('span','ac-small','每个平台显示当前选择'));
    if(data.items.some(a=>(nativeAccount(a)&&hasCLI(a))||(a.method==='claude'&&method('claude')?.found))){
      const check=button('checkAll','检查登录','','ac-plain','reload');
      check.title='检查所有可读取状态的 Codex 和 Claude Code 账号';
      check.disabled=!!data.busy;$('head').append(check);
    }
    const hero=$('hero'),area=node('div','ac-hcopy');
    const count=Object.keys(data.current).length;
    hero.className='ac-fresh ac-overview-hero';
    area.append(node('h3','',count?count+' 个平台 · '+data.items.length+' 个账号':'从左侧选择平台'),
      node('p','',count?'点击平台管理账号，或直接打开当前选择。':'可按名称、地区或用途搜索，把常用平台置顶。'));
    hero.replaceChildren(area);$('rows').replaceChildren();
    const box=node('div','ac-rowbox ac-board');
    for(const {p,a} of shown){
      const line=node('div','ac-row'),b=button('platform','',p.id,'ac-plain ac-board-name');
      const copy=node('div','ac-info'),name=node('b','',p.name+' · '+a.name);
      name.title=name.textContent;
      const detail=node('span','ac-small',shortLabel(a)+' · '+status(a,true));
      detail.title=shortLabel(a)+' · '+status(a);
      copy.append(name,detail);
      b.append(mark(p),copy);b.title=p.hint;
      const verified=!a.temporary&&a.status?.state==='in';
      const state=node('span','ac-check',verified?'登录已确认':a.temporary?'无痕窗口':a.confirmed?'手动确认':a.status?.state==='out'?'未登录':'待确认');
      state.dataset.state=verified?'verified':a.temporary||a.confirmed?'manual':'pending';
      state.prepend(icon(verified?'shield':a.confirmed?'tick':'time'));
      line.append(b,state,button('platform','管理',p.id,'ac-plain','edit'));
      const go=mainAction(a,true);
      go.classList.remove('ac-light');go.classList.add('ac-go');
      line.append(go);box.append(line);
    }
    if(shown.length)$('rows').append(box);
    if(count&&!shown.length)$('rows').append(node('p','ac-zero','没有匹配的账号。'));
    $('foot').replaceChildren(node('p','',count?'登录状态按上次检查显示。手动确认的时间仅作记录。':'「国内版」「办公」「编程」「Windsurf」都可以直接搜索。'));
    $('create').disabled=true;
    lockActions();
    notice();
  }
  function render(){
    if(!data)return;
    clearTimeout(quotaTimer);
    const p=platform(), items=data.items.filter(a=>a.platform===pid);
    const a=items.find(r=>r.id===data.current[pid]);
    $('summary').textContent=data.items.length+' 个账号 · '+data.platforms.length+' 个平台';
    $('create').hidden=pid==='overview'||!!query();
    $('create').disabled=false;
    const results=platformList();
    if(query())return searchResults(results);
    if(pid==='overview')return overview();
    title(p,items);hero(p,a);
    const rows=$('rows'),foot=$('foot');rows.replaceChildren();foot.replaceChildren();
    if(items.length){
      const tools=node('div','ac-tools-line'), heading=node('h4','','账号列表');
      tools.append(heading);
      if(nativeAccount(a) && a.method!=='t3'){
        const alt=a.method==='codex'?'codexApp':'codex';
        if (method(alt)?.found && a.status?.state==='in') {
          const b=button('open',alt==='codex'?'用 CLI 打开':'用桌面版打开',a.id,'ac-plain','external');
          b.dataset.method=alt;tools.append(b);
        }
      }
      if(nativeAccount(a)&&a.status?.state==='in'&&hasCLI(a)) {
        tools.append(button('quota','查询额度',a.id,'ac-plain','reload'));
      }
      rows.append(tools);
      const visible=items;
      const group=node('div','ac-rowbox');
      for(const r of [...visible].sort((x,y)=>Number(y===a)-Number(x===a)||y.opened-x.opened)) group.append(item(r));
      rows.append(group);
      if (a?.method==='t3')rows.append(button('copyHome','复制 CODEX_HOME',a.id,'','folder'));
    } else {
      const h=node('div','ac-tools-line');h.append(node('h4','','可选启动方式'));rows.append(h);
      const group=node('div','ac-rowbox');
      for(const m of p.methods){
        const r=node('div','ac-row'), t=node('div','ac-info');
        const text=m.type==='web'?(data.browser?'独立 '+data.browser+' 浏览器资料':'需要 Chrome 或 Edge'):
          (m.problem?'已有程序不兼容，请改选原版':m.found?'已找到程序，启动时验证':'未找到程序，可手动选择');
        if (m.problem)t.title=m.problem;
        t.append(node('b','',m.label),node('span','ac-small',text));
        const add=button('create','添加',m.id,'ac-plain','plus');add.title='添加 '+m.label+' 账号';
        r.append(icon(m.type==='web'?'orbit':m.type==='cli'?'terminal':'box'),t);
        if(!m.found&&m.type!=='web')r.append(button('choose','选择程序',m.id,'ac-plain'));
        r.append(add);group.append(r);
      }
      rows.append(group);
    }
    if(a?.status?.checked)foot.append(node('p','', '登录检查于 '+when(a.status.checked)+(a.status.limits?.length?' · 额度查询于 '+when(a.status.quotaAt):'')));
    if (p.info||items.length)foot.append(node('p','',p.info||p.hint));
    const msg=node('div','ac-local');
    msg.append(icon('shield'),node('span','',items.length?'当前账号只影响从这里新开的窗口。其他窗口保持原登录。':'登录由官方客户端完成。这里无需填写密码或密钥。'));
    foot.append(msg);
    notice();
    lockActions();
  }
  function dismiss(){modalVersion++;if(dialog.open)dialog.close();mode='';editId='';}
  function openModal(which,id=''){
    const target=row(id);
    const p=target?data.platforms.find(v=>v.id===target.platform):platform();
    modalVersion++;$('error').classList.remove('ac-saved');
    if(!p)return;
    const a=which==='edit'?row(id):null,body=$('fields'),actions=$('actions');
    mode=which;editId=a?.id||'';body.replaceChildren();actions.replaceChildren();$('error').hidden=true;
    $('dialog-title').textContent=(which==='clients'?'启动方式':a?'管理账号':'添加账号')+' · '+p.name;
    if(which==='login'||which==='private'){
      const target=row(id),auth=which==='login';
      $('dialog-title').textContent=(auth?'登录 ':'打开 ')+p.name;
      const account=node('div','ac-dialog-account');
      account.append(node('span','ac-badge',Array.from(target.name)[0]),node('b','',target.name),node('span','ac-small',shortLabel(target)));
      body.append(account);
      if(auth) {
        const normal=button('authorize','在浏览器中打开',id,'ac-dark ac-auth','external');
        normal.title='使用此账号的独立 '+target.browser+' 资料';
        body.append(normal);
      }
      const privateRow=node('div','ac-private-row');
      const start=button('authorizePrivate','无痕窗口',id,'ac-auth','shield');
      const select=node('select');select.id='ac-private-browser';select.setAttribute('aria-label','无痕浏览器');
      for(const browser of data.browsers) {
        const opt=node('option','',browser.name);opt.value=browser.key;opt.selected=browser.name===target.browser;
        select.append(opt);
      }
      if(!data.browsers.length){start.disabled=true;select.hidden=true;modalError('需要 Chrome 或 Edge 才能打开无痕窗口。');}
      privateRow.append(start,select);body.append(privateRow);
      body.append(node('p','ac-hint',auth?'授权由 ChatGPT 官方页面完成。关闭无痕窗口后，这个账号的 Codex 客户端仍然保持登录。':'关闭该账号的所有无痕窗口后，网页会话结束。再次常规打开前，托盘会隐藏此账号。'));
      actions.append(button('dismiss','取消','','ac-plain'));
    }else if(which==='clients'){
      for(const m of p.methods){
        const r=node('div','ac-method'),copy=node('div','ac-info');
        const status=m.type==='web'?(data.browser||'未找到浏览器'):m.problem?'当前程序不可用':m.found?(m.configured?'已手动指定':'自动检测到程序'):'未找到 '+m.filename;
        copy.append(node('b','',m.label),node('span','ac-small',status));r.append(copy);
        if(m.configured)r.append(button('auto','恢复自动',m.id,'ac-plain'));
        if(m.type!=='web')r.append(button('choose','选择程序',m.id));
        body.append(r);
        if (m.problem)body.append(node('p','ac-hint',m.problem));
      }
      body.append(node('p','ac-hint',p.info||'只使用已安装的官方程序。启动前检查程序签名和所需的独立目录选项。'));
      actions.append(button('dismiss','完成','','ac-dark'));
    } else {
      if(!a){
        const label=node('label','ac-field','启动方式'),select=node('select');
        select.id='ac-method';
        const def=method(id)||p.methods.find(m=>m.found)||p.methods[0];
        for(const m of p.methods){
          const option=node('option','',m.label+(m.problem?' · 需更换程序':m.found?'':' · 暂未检测到'));
          option.value=m.id;option.selected=m.id===def.id;select.append(option);
        }
        label.append(select);body.append(label);
      } else {
        const summary=node('p','ac-hint ac-account-status',shortLabel(a)+' · '+status(a));
        summary.prepend(mark(p));body.append(summary);
      }
      const addInput=(title,id,value,limit,placeholder)=>{
        const label=node('label','ac-field',title),input=node('input');input.id='ac-'+id;
        input.value=value||'';input.type='text';input.maxLength=limit;input.autocomplete='off';
        input.spellcheck=false;input.required=id==='name';input.placeholder=placeholder;
        label.append(input);body.append(label);
      };
      addInput('本地名称','name',a?.name,28,'例如 工作、个人');
      addInput('标签（选填）','tag',a?.tag,16,'例如 开发、学习');
      if(!a){
        body.append(node('p','ac-hint','这里只创建本地条目。添加后在独立的官方窗口完成登录。'));
      } else {
        const controls=node('div','ac-more');
        const m=method(a.method);
        if (['cli','ide'].includes(m.type)||a.method==='codexApp') {
          const choose=button('folder',(a.method==='codexApp'?'CLI · ':'')+(a.folder||'选工作目录'),a.id,'ac-plain','folder');choose.title='为 CLI 或编辑器选择工作目录';
          controls.append(choose);
          if(a.folder)controls.append(button('clearFolder','恢复默认目录',a.id,'ac-plain'));
        }
        if(nativeAccount(a)){
          controls.append(button('copyHome','复制 CODEX_HOME',a.id,'ac-plain'));
          if(hasCLI(a)) {
            controls.append(button('check','检查登录',a.id,'ac-plain'));
            if(a.status?.state!=='in')controls.append(button('login','登录',a.id,'ac-plain'));
            else controls.append(button('quota','查询额度',a.id,'ac-plain'));
          }
        } else if(a.method==='claude')controls.append(button('check','检查登录',a.id,'ac-plain'));
        else if(a.method==='agy')controls.append(button('quota','查询额度',a.id,'ac-plain'));
        else if(a.opened&&!a.temporary)controls.append(button('confirm',a.confirmed?'取消手动标记':'手动确认已登录',a.id,'ac-plain'));
        if(m.type==='web')controls.append(button('private','无痕窗口',a.id,'ac-plain','shield'));
        body.append(controls);
        actions.append(button('remove','移除账号',a.id,'ac-plain ac-remove','trash'));
      }
      const save=button('save',a?'保存':'添加账号','','ac-dark');save.type='submit';
      actions.append(button('dismiss','取消','','ac-plain'),save);
    }
    if(!dialog.open)dialog.showModal();
    if(which==='create'||which==='edit'){$('name').focus();$('name').select();}
    else body.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  function modalError(text){
    $('error').classList.remove('ac-saved');$('error').textContent=text||'操作失败，请重试。';$('error').hidden=false;
  }
  function navigate(next,focus=false){
    const fromRail=document.activeElement?.matches('.ac-platform');
    pid=next;$('filter').value='';feedback('');$('detail').scrollTop=0;render();
    const target=page.querySelector('.ac-platform[aria-pressed=true]');
    target?.scrollIntoView({block:'nearest'});
    if(focus)$('filter').focus({preventScroll:true});
    else if(fromRail)target?.focus({preventScroll:true});
  }
  async function run(op,payload,el,silent=false){
    inFlight=true;el.disabled=true;
    try{return await call(op,payload,silent)}
    finally{inFlight=false;if(el.isConnected)el.disabled=!!data?.busy&&!dialog.contains(el)}
  }
  $('form').addEventListener('submit',async e=>{
    e.preventDefault();
    if(!['edit','create'].includes(mode)||inFlight||data?.busy)return;
    const version=modalVersion,old=editId&&row(editId),save=$('actions').querySelector('[data-op=save]');
    const r=await run(mode==='edit'?'edit':'add',{id:editId,name:$('name').value,tag:$('tag').value,method:$('method')?.value},save,true);
    if(!dialog.open||version!==modalVersion){if(r.msg)feedback(r.msg,!r.ok);return}
    if(r.ok){dismiss();navigate(old?.platform||data.focus);feedback(r.msg)}else modalError(r.msg);
  });
  page.addEventListener('click',async e=>{
    const el=e.target.closest('button[data-op]');if(!el||el.disabled)return;
    const {op,id,method:launch}=el.dataset;
    if(op==='dismiss')return dismiss();
    if(op==='save')return;
    if(op==='cancel'){
      if(!data?.busy?.cancellable)return;
      el.disabled=true;const result=await call('cancel');
      if(!result.ok)notice();return;
    }
    if(!data&&op!=='refresh')return;
    if(op==='clearSearch')return navigate(pid,true);
    if(op==='platform'||op==='overview')return navigate(op==='overview'?'overview':id);
    if(inFlight||data?.busy)return;
    if(['create','edit','clients','login','private'].includes(op))return openModal(op,id);
    if(op==='authorizePrivate'||op==='authorize'){
      const kind=mode==='login'?'login':'privateWeb';
      const browser=op==='authorizePrivate'?$('private-browser').value:undefined;
      if(op==='authorizePrivate'&&!browser)return;
      dismiss();$('detail').scrollTop=0;
      await run(kind,{id,browser},el);return;
    }
    const inside=dialog.open,old=mode,version=modalVersion;
    if(inside&&['quota','check','remove'].includes(op))dismiss();
    if(!dialog.open)$('detail').scrollTop=0;
    const r=await run(op,{id,method:['choose','auto'].includes(op)?id:launch},el,dialog.open);
    if(op==='pin')$('platforms').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    if(dialog.open&&inside&&version===modalVersion){
      if(!r.ok)return modalError(r.msg);
      if(old==='clients')openModal('clients');
      else if(old==='edit'&&row(id)){
        const name=$('name').value,tag=$('tag').value;
        openModal(old,id);$('name').value=name;$('tag').value=tag;
        if(r.msg){modalError(r.msg);$('error').classList.add('ac-saved');}
      }
    }
  });
  dialog.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'&&!e.isComposing){e.preventDefault();dismiss()}});
  $('filter').title='可组合搜索平台、账号、标签和启动方式，例如 Codex 网页版';
  $('filter').addEventListener('input',()=>{
    if(!data)return;
    feedback('');$('detail').scrollTop=0;$('platforms').scrollTop=0;render();
  });
  window.addEventListener('keydown',e=>{
    if(!active()||document.querySelector('dialog[open]')||e.isComposing||!data)return;
    if(e.key==='Enter'&&e.repeat&&query()){e.preventDefault();return}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){
      e.preventDefault();e.stopPropagation();$('filter').focus();$('filter').select();
    }else if(e.key==='Escape'&&query()){
      e.preventDefault();e.stopPropagation();navigate(pid,true);
    }else if(e.key==='Enter'&&e.target===$('filter')&&query()){
      e.preventDefault();e.stopPropagation();
      const actions=$('rows').querySelectorAll('.ac-row [data-op=open],.ac-row [data-op=login]');
      if(actions.length){
        const first=actions[0],a=row(first.dataset.id);
        if(!a||first.disabled)return;
        // Navigating to a different current account would discard the actual match.
        if(actions.length===1&&data.current[a.platform]===a.id)navigate(a.platform);
        else first.focus();
        return;
      }
      const first=$('rows').querySelector('[data-op=platform]');
      if(first)navigate(first.dataset.id);
    }
  },true);
  api.onAccountChange(()=>{if(active())call('list',{},true);});
  document.addEventListener('visibilitychange',updateResets);
  window.ShoreAccounts={enter(){updateResets();call();},dismiss(){clearTimeout(quotaTimer);dismiss();}};
})();
