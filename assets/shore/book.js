import {connect,clock} from './link.js';
import {registerShadowHost, A, E, isReduced} from './kinetics.js';
import {localReply} from '../atlas/talk.cjs';
import {decode,day,marks,moods,voice} from '../atlas/voyage.cjs';
import {postcard} from './postcard.js';
import css from './book.css';
import home from './compass.css';

const icons={
  talk:'M4 4h16a2 2 0 012 2v9a2 2 0 01-2 2H10l-6 4v-4H3a1 1 0 01-1-1V6a2 2 0 012-2ZM7 10h.2m4.7 0h.2m4.7 0h.2',
  book:'M3 5q4-2 9 1 5-3 9-1v15q-5-2-9 0-4-2-9 0ZM12 6v14M6 9l3 1m-3 3 3 1m6-4 3-1',
  pen:'M14.5 5.5l4 4m-15 11 2-6L17 3a2.8 2.8 0 014 4L9.5 18.5zM13 21h8',
  mail:'M3 5h18v14H3zM3 6l9 7 9-7M3 18l6-7m12 7-6-7',
  time:'M9 2h6m-3 0v3m7 2 2-2M12 8v5l3 2M3.5 13.5a8.5 8.5 0 1117 0 8.5 8.5 0 11-17 0',
  prefs:'M3 7h10m4 0h4M3 17h4m4 0h10M13 7a2 2 0 104 0 2 2 0 10-4 0M7 17a2 2 0 104 0 2 2 0 10-4 0',
  sun:'M7 12a5 5 0 1010 0 5 5 0 10-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  sea:'M2 12q3-4 7 0t7 0q3-3 6-1M2 17q3-4 7 0t7 0q3-3 6-1M7 7q4-7 10 0',
  moon:'M20 15a9 9 0 11-11-11q-2 12 11 11ZM17 3v6m-3-3h6',
  rain:'M5 14a4 4 0 010-8 6.5 6.5 0 0112.8 1A3.5 3.5 0 0119 14M8 13l-2 5m7-5-3 8m8-8-2 5',
  spark:'M10 3Q11 11 18 12Q11 13 10 21Q9 13 2 12Q9 11 10 3ZM19 2v6m-3-3h6m-2 11v5m-2.5-2.5h5',
  close:'M5 5l14 14M19 5 5 19',
  arrow:'M3 12h18M14 5l7 7-7 7',
  gift:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8Q2 7 6 3q4-3 6 5 2-8 6-5 4 4-6 5Z',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  plant:'M12 21V12q1-9 9-9 0 9-9 9ZM12 17Q3 17 3 8q9 0 9 9Z',
  sword:'M5 19 18 6l3-3-1 6-11 10M4 13l7 7M3 21l4-4M4 3l5 1 3 4m4 6 5 6',
  check:'M4 12l5 5L20 6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 118 0v3m-4 4v3',
  heart:'M12 21S2 15 2 8a5.2 5.2 0 0110-1 5.2 5.2 0 0110 1q0 7-10 13Z',
  back:'M20 12H4m7-7-7 7 7 7',
  play:'M7 4v16l13-8Z',pause:'M8 5v14M16 5v14'
};
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[n]+'"/></svg>';
const format=d=>day(d).slice(5).replace('-',' / ');
const escape=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const status=['初识','熟悉','默契','知己','相伴','长久'];
const modes=['tide','meteor','bloom','plain'];
const vibe=['sun','sea','moon','rain','spark'];
const tiny=(s)=>'<small>'+s+'</small>';
const go=icon('arrow');
const base=new URL('.',document.currentScript.src || location.href).href;
const asset=file=>window.soundsAndArt?.[file]||base+'scenes/'+file;
const tabs=[['mail','此刻'],['time','专注'],['book','收藏'],['prefs','偏好'],['talk','轻聊']];
const hidden=()=>document.documentElement.classList.contains('atlas-visible');

export function installBook(opts) {
  const pc=!!window.settingsAPI;
  const $=id=>document.getElementById(id);
  const host=document.createElement('div');
  const root=host.attachShadow({mode:'open'});
  host.id='shore-book';host.hidden=true;
  const style=document.createElement('style');style.textContent=home;document.head.append(style);
  root.innerHTML='<style>'+css+'</style><section class="wrap" role="dialog" aria-modal="true" aria-label="同行手记">'+
    '<header><b>'+icon('book')+'同行手记</b><nav aria-label="手记页面">'+[0,4,1,2,3].map(i=>{const [name,text]=tabs[i];return '<button data-page="'+i+'">'+icon(name)+text+'</button>';}).join('')+
    '</nav><button id="exit" aria-label="关闭手记">'+icon('close')+'</button></header>'+
    '<div id="scroll"><div id="layout"><aside><div class="where"><span>BLACK SHORES</span><span id="date"></span></div>'+
    '<div class="orbit"><div class="ring"></div><img id="face" alt=""></div>'+
    '<div class="byline"><div id="rank"></div><h1 id="who"></h1><div id="greet"></div></div><div id="numbers"></div></aside>'+
    '<main id="page"></main></div></div><div role="status" id="message"></div></section>';
  document.body.append(host);
  if (pc) {
    host.setAttribute('desktop', '');
    registerShadowHost(host);
  }
  const q=id=>root.getElementById(id);
  const page=q('page'),scroll=q('scroll'),shell=pc?document.querySelector('.app'):document.querySelector('.shell');
  const openKey=document.createElement('button');
  openKey.id='shore-key';openKey.type='button';
  openKey.innerHTML=icon('book')+'<b>同行手记</b><span></span>';
  (pc?$('tab-home'):$('hero')).append(openKey);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let tab=0,source,selection,mo=0,duration=25,draft='',topic='',messageTimer,cardRev=0,currentCard,latest,preview,sub='',pageSize=10,confirm,portrait='',hasPending=false;
  let messages=[],requestPage=null,chatDraft='';
  const displayName=()=>link.name.split(' (')[0];
  const report=msg=>{
    if(host.hidden)return opts.error(msg);
    q('message').textContent=msg;clearTimeout(messageTimer);
    messageTimer=setTimeout(()=>q('message').textContent='',3100);
  };
  const showCard=async(index)=>{
    const v=link.value,rev=++cardRev;
    sub='card';currentCard=index;
    page.innerHTML='<button data-do="list" class="back">'+icon('back')+'全部收藏</button><div class="post"><canvas role="img"></canvas></div><div class="postFoot"><div><strong>'+marks[index][0]+'</strong><p>'+marks[index][1]+'</p></div><button class="primary" data-do="save" disabled>'+icon('save')+(pc?'保存图片':'存到相册')+'</button></div>';
    toTop();
    const canvas=page.querySelector('canvas');
    const draw=src=>postcard(canvas,v.id,displayName(),index,v.p.stamps[index],src);
    try{await draw(portrait||await opts.portrait(v.id));}
    catch{await draw('');}
    if(rev!==cardRev||!canvas.isConnected)return;
    page.querySelector('[data-do=save]').disabled=false;
    focusFirst();
  };
  function tick(t,stamp){
    const short=t?(t.left?'已暂停':stamp):'';
    const label=openKey.querySelector('span');
    label.textContent=short || (link.value?'Lv.'+link.value.level:'');
    openKey.classList.toggle('timed',!!t);
    if(pc){
      const ft=$('focusTxt');
      if(ft)ft.textContent=t?'专注 '+short:'专注 25:00';
      else if($('focusPet')?.lastChild)$('focusPet').lastChild.textContent=t?'专注 · '+short:'陪我专注';
      const fp=$('focusProg');
      if(fp){
        const pct=t?100*(1-Math.min(1,Math.max(t.left,t.end-Date.now())/(t.minutes*60000))):0;
        fp.style.width=pct.toFixed(1)+'%';
      }
      const fs=$('focusState');
      if(fs)fs.textContent=t?(t.left?'PAUSE':'ACTIVE'):'READY';
    }
    else $('btnPomo').textContent=t?'专注 · '+short:'陪我专注';
    if(!host.hidden && tab===1){
      if(q('time')&&t)q('time').textContent=stamp;
      if(q('arc')&&t)q('arc').style.strokeDashoffset=String(100-100*Math.min(1,Math.max(t.left,t.end-Date.now())/(t.minutes*60000)));
    }
  }
  async function capture(id){
    if (opts.ready?.(id)!==false) {
      try{
        const snap=opts.pet.printPortrait?.();
        if(snap)return snap;
      }catch{}
    }
    return opts.portrait(id);
  }
  function identity(v) {
    if(host.hidden)return;
    q('date').textContent=day(Date.now()).replaceAll('-',' . ');
    if (pc && window.Lettering) window.Lettering.name(q('who'), displayName(), 46);
    else q('who').textContent=displayName();
    q('rank').innerHTML=icon('spark')+status[v.level-1]+'　Lv.'+v.level;
    q('greet').textContent=v.greet;
    q('rank').title='默契 '+v.bond+(v.nextLevel?' / '+v.nextLevel:' · 已满级');
    q('numbers').innerHTML=[[v.p.days,'同行天数'],[v.p.touches,'互动次数'],[v.p.minutes,'专注分钟']].map(([n,label])=>'<span><b>'+n+'</b>'+label+'</span>').join('');
    if(selection!==v.id){
      selection=v.id;portrait='';q('face').removeAttribute('src');
      capture(v.id).then(url=>{
        if(url&&selection===v.id){portrait=url;q('face').src=url;q('face').alt=displayName();}
      }).catch(()=>{});
    }
  }
  const link=connect({
    stage:opts.stage,pet:opts.pet,change(v,op,old){
      if(old?.id!==v.id){messages=[];chatDraft='';latest=null;draft=topic='';mo=0;sub='';preview=null;pageSize=10;}
      if(!host.hidden){
        identity(v);
        if(!old || v.id!==old.id || tab===1 && (!!old.timer!==!!v.timer||old.timer?.end!==v.timer?.end) ||
          tab===2&&!sub&&op==='read'&&JSON.stringify(old.p)!==JSON.stringify(v.p))render();
      }
      if(!host.hidden&&tab===0&&latest&&!v.p.entries.some(e=>e.at===latest.at)){latest=null;render();}
      opts.greet?.(v.greet,v.id);
      if(requestPage!==null){const target=requestPage;requestPage=null;queueMicrotask(()=>open(target));}
      if(op==='touch' && !old?.p.stamps[0] && v.p.stamps[0]) {
        openKey.classList.add('unread');
        openKey.setAttribute('aria-label','同行手记，已获得初见明信片');
      }
    },
    say:opts.say,showError:report,tick,
    visible:()=>!pc&&host.hidden&&!hidden()&&!document.body.matches('.toolsOpen,.framing,.sheet-up'),
    done(){
      opts.pet.play?.('cheer');
      report('专注完成，起来走两步吧。');
    }
  });
  function request(i,minutes){
    if(i===1&&Number.isInteger(minutes)&&minutes>=1&&minutes<=180)duration=minutes;
    if(link.value)open(i);
    else requestPage=i;
  }
  function focusFirst(){
    page.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  function toTop(){scroll.scrollTop=0;page.scrollTop=0;}
  function hide(){
    if(host.hidden)return false;
    host.hidden=true;cardRev++;sub='';confirm=preview=null;messages=[];chatDraft='';page.replaceChildren();
    shell.inert=false;document.documentElement.classList.remove('journal-open');
    document.dispatchEvent(new CustomEvent('shore-view'));window.dispatchEvent(new Event('pet-page'));
    source?.focus?.({preventScroll:true});
    return true;
  }
  function back(){
    if(host.hidden)return false;
    if(sub||confirm||preview){sub='';confirm=preview=null;render();return true;}
    return hide();
  }
  function open(i=0){
    if(!link.value){link.sync();return opts.error('正在读取同行手记');}
    source=document.activeElement;
    host.hidden=false;shell.inert=true;
    openKey.classList.remove('unread');openKey.removeAttribute('aria-label');
    const theme=document.documentElement.dataset.theme;
    host.toggleAttribute('light',pc || theme==='light');
    document.documentElement.classList.add('journal-open');
    window.dispatchEvent(new Event('pet-page'));
    host.style.setProperty('--photo','url("'+asset(['beacon.png','shores.png','mist.webp','rinascita.jpg'][opts.scene?.()??0]||'beacon.png')+'")');
    identity(link.value);switchTo(i);
    root.querySelector('nav [aria-current]').focus({preventScroll:true});
    link.act('visit');
  }
  function switchTo(i) {
    tab=i;confirm=null;sub='';preview=null;
    host.dataset.view=i;
    root.querySelectorAll('nav [data-page]').forEach(el=>{
      if(+el.dataset.page===i)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
    });
    render();toTop();
    if(pc && !isReduced()){
      const grid=document.createElement('div');
      grid.className='v37-book-tiles';
      for(let k=0;k<80;k++){
        const cell=document.createElement('i');
        cell.style.background=Math.random()<.08?'var(--acc)':'var(--ink3)';
        const col=k%10,row=(k/10)|0;
        A(cell,[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.4)'}],{duration:220,delay:col*22+Math.random()*90+row*6,easing:E.out,fill:'forwards'});
        grid.append(cell);
      }
      page.style.position='relative';
      page.append(grid);
      setTimeout(()=>grid.remove(),650);
    }else if(!reduce.matches)page.animate([{opacity:.4,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});
  }
  function heading(en,title) {return '<div class="kicker">'+en+'</div><h2>'+title+'</h2>';}
  function pick(group,choices,active){
    return '<div class="choices '+group+'">'+choices.map((label,i)=>'<button data-'+group+'="'+i+'" aria-pressed="'+(active===i)+'">'+label+'</button>').join('')+'</div>';
  }
  function nowPage(v) {
    const e=latest||v.p.entries.find(e=>e.kind==='mood'&&day(e.at)===day(Date.now()));
    let s=heading('01　/　DEAR '+escape(displayName()),'今天过得怎么样？');
    if(e&&!sub){
      s+='<div class="letter"><div>'+icon(vibe[e.mood])+moods[e.mood]+'<small>'+format(e.at)+'</small></div>'+
        (e.text?'<p>'+escape(e.text)+'</p>':'')+'<blockquote>'+escape(e.reply)+'</blockquote><b>— '+escape(displayName())+'</b></div>'+
        '<div class="row"><button class="ghost" data-do="again">'+icon('pen')+'再写一条</button><button data-page="2" class="primary">'+icon('mail')+'查看收藏</button></div>';
    } else {
      s+=pick('mood',moods.map((text,i)=>icon(vibe[i])+text),mo)+
        '<label class="note"><textarea id="note" rows="3" aria-label="写给桌宠的话" maxlength="96" placeholder="留一句话给我吧，也可以只选心情。">'+escape(draft)+'</textarea><span id="len">'+draft.length+' / 96</span></label>'+
        '<div class="row"><p>仅保存在本机手记</p><button class="primary" data-do="send">'+icon('mail')+'写给'+escape(displayName())+'</button></div>';
    }
    return s+'<div class="trips">'+
      '<button data-nav="garden">'+icon('plant')+'<span>岛上菜圃'+tiny(v.ready?v.ready+' 块可收获':'已投喂 '+v.feeds+' 份')+'</span>'+go+'</button>'+
      '<button data-nav="trial">'+icon('sword')+'<span>深潮远征'+tiny(v.floor?'已通过第 '+v.floor+' 层':'挑战第一层')+'</span>'+go+'</button></div>';
  }
  function noticeOption(){
    if (!window.AndroidPet?.focusNotices)return '';
    return '<label class="switch">后台专注完成通知<span>仅此设备</span><input type="checkbox" id="focusNotice" '+(window.AndroidPet.focusNotices()?'checked':'')+'></label>';
  }
  window.onFocusNotice=(enabled,changed)=>{
    if(q('focusNotice'))q('focusNotice').checked=enabled;
    if(changed)report(enabled?'已开启后台专注通知':'请在系统设置中允许黑海岸终端发送通知');
  };
  function focusPage(v){
    const t=v.timer;
    let s=heading('02　/　FOCUS',t?(t.left?'休息一会儿':'我陪你专注'):'给自己留点时间');
    if(!t){
      s+='<label class="field">想完成什么？<input id="task" type="text" value="'+escape(topic)+'" maxlength="32" placeholder="例如，读完下一章（选填）"></label>'+
        '<div class="timeOptions">'+pick('minutes',[5,15,25,45].map(n=>n+' 分'),[5,15,25,45].indexOf(duration))+
        '<label><input id="duration" type="number" min="1" max="180" inputmode="numeric" aria-label="自定义专注分钟" value="'+duration+'"> 分</label></div>'+
        '<button class="primary wide" data-do="start">'+icon('play')+'开始专注</button>';
    }else{
      s+='<div class="running"><svg viewBox="0 0 176 176" aria-hidden="true"><circle cx="88" cy="88" r="82"/><circle id="arc" pathLength="100" cx="88" cy="88" r="82"/></svg><div><strong id="time">'+clock(t)+'</strong>'+tiny(t.left?'已暂停':'共 '+t.minutes+' 分钟')+'</div></div>'+
        '<div class="subject">'+escape(t.title||'一起专注')+' · '+escape(opts.resolve(t.owner)||'伙伴')+'</div>'+
        (confirm==='stop'?'<div class="row"><button class="ghost" data-do="cancel">继续保留</button><button class="danger" data-do="stop">结束且不计入</button></div>':
        '<div class="row"><button class="ghost" data-do="askStop">提前结束</button><button class="primary" data-do="'+(t.left?'resume':'pause')+'">'+icon(t.left?'play':'pause')+(t.left?'继续计时':'暂停')+'</button></div>');
    }
    const dates=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return d;});
    const amounts=dates.map(d=>v.p.week[day(d)]||0);
    const max=Math.max(...amounts,1);
    return s+noticeOption()+'<h3>近七天 <span>'+amounts.reduce((a,b)=>a+b,0)+' 分钟</span></h3><div class="week">'+dates.map((d,i)=>'<div><b>'+amounts[i]+'</b><i style="height:'+(2+amounts[i]/max*36)+'px"></i><span>'+(i===6?'今天':'周'+'日一二三四五六'[d.getDay()])+'</span></div>').join('')+'</div>';
  }
  function collection(v){
    const p=v.p;
    const s=heading('03　/　SHORE MAIL','来自'+escape(displayName())+'的明信片')+
      '<div class="stamps">'+marks.map(([label,how],i)=>{
        const owned=!!p.stamps[i];
        return '<button data-card="'+i+'" class="stamp '+(owned?'owned':'')+'" title="'+how+'">'+
          icon(owned?['heart','mail','time','plant','sword','spark'][i]:'lock')+'<b>'+label+'</b>'+tiny(owned?format(p.stamps[i]):how)+'</button>';
      }).join('')+'</div><h3>同行足迹<span>共 '+p.entries.length+' 条</span></h3>';
    return s+(p.entries.length?p.entries.slice(0,pageSize).map((e,i)=>{
      const mood=e.kind==='mood';
      const [art,text]=mood?[vibe[e.mood],moods[e.mood]]:e.kind==='focus'?['time','专注 '+e.minutes+' 分钟']:e.kind==='feed'?['plant','分享了'+['樱桃萝卜','金穗麦','蜜糖南瓜'][e.crop]]:['sword','通过第 '+e.floor+' 层'];
      return '<article>'+icon(art)+'<div><b>'+text+'</b>'+tiny(format(e.at)+'　'+new Date(e.at).toTimeString().slice(0,5))+
        (e.text?'<p>'+escape(e.text)+'</p>':'')+(mood?'<p class="reply">'+escape(e.reply)+'</p>':'')+'</div>'+
        (confirm===e.at?'<div><button class="danger" data-erase="'+i+'">移除</button><button data-do="cancel">取消</button></div>':'<button aria-label="移除此条记录" data-del="'+i+'">'+icon('close')+'</button>')+'</article>';
    }).join('')+(p.entries.length>pageSize?'<button class="ghost wide" data-do="more">查看更多</button>':''):
    '<p>写下心情、完成专注、分享作物或首次通关后，就能在这里回看。</p>');
  }
  function talkPage(v){
    const messagesHTML=messages.map(row=>{
      const j=row.answer.jump,buttons={garden:'看看菜圃',trial:'深潮远征',focus:'去专注',history:'看足迹',prefs:'设置称呼',now:'写心情'};
      return '<div class="mine">'+escape(row.text)+'</div><div class="theirs">'+escape(row.answer.reply)+
        (j?'<button data-jump="'+j+'" data-length="'+row.answer.minutes+'">'+buttons[j]+go+'</button>':'')+'</div>';
    }).join('');
    const options=['我们认识多久了？','能收菜了吗？','陪我专注 15 分钟','给我打气','讲个笑话'];
    return '<div class="talkHead"><div>'+heading('LOCAL　/　离线轻聊','和'+escape(displayName())+'聊聊')+'</div><button data-do="clear">清空</button></div>'+
      '<p>本地关键词回应 · 关闭手记或切换角色后清空</p>'+
      '<div id="talkStream" role="log"><div class="theirs">'+escape(voice(v.id)[0])+'</div>'+messagesHTML+'</div>'+
      '<div class="prompts">'+options.map(s=>'<button data-say="'+s+'">'+s+'</button>').join('')+'</div>'+
      '<form id="composer"><input aria-label="轻聊消息" placeholder="聊一句，或者问问今天的进度…" maxlength="160" value="'+escape(chatDraft)+'" autocomplete="off"><button type="submit" class="primary" aria-label="发送消息">'+go+'</button></form>';
  }
  function toLast(){
    const stream=q('talkStream');
    if(stream)stream.scrollTop=stream.scrollHeight;
  }
  async function speak(raw){
    const text=raw.trim();
    if(!text||host.hidden||tab!==4)return;
    const id=link.id;
    const v=await link.act('read');
    if(!v||id!==link.id||host.hidden||tab!==4)return;
    const answer=localReply(v,displayName(),text,messages.length);
    messages.push({text,answer});
    if(messages.length>30)messages.shift();
    chatDraft='';opts.react(answer.clip);render();toLast();
    if(pc)q('composer').querySelector('input').focus({preventScroll:true});
  }
  page.addEventListener('submit',e=>{
    e.preventDefault();if(e.target.id==='composer')speak(e.target.querySelector('input').value);
  });
  function settings(v){
    const p=v.prefs;
    let s=heading('04　/　PREFERENCES','相处方式')+
      '<label class="nick">怎么称呼你<input id="nick" maxlength="12" value="'+escape(p.nick)+'" placeholder="你的昵称"><button class="ghost" data-do="name">记住</button></label>'+
      '<h3>陪伴主页装饰</h3>'+pick('sky',['月潮','流星','花雨','素净'],modes.indexOf(p.sky))+
      '<h3>主动问候<span>专注中自动安静</span></h3>'+pick('pace',['关闭','15 分','30 分','60 分'],[0,15,30,60].indexOf(p.frequency))+
      ['quiet','economy'].map((key,i)=>'<label class="switch">'+['夜间不主动问候 · 23:00 – 07:00','节能模式 · 减少待机动效'][i]+'<input type="checkbox" id="'+key+'" '+(p[key]?'checked':'')+'></label>').join('')+
      '<h3>双端存档<span>本地文件</span></h3><p>包含所有角色的手记原文、计时历史、偏好、菜圃和试炼。不会导出账号、聊天或正在进行的计时。</p>';
    if(preview||confirm==='undo'){
      s+='<div class="prompt"><b>'+(preview?'导入 '+day(preview.summary.at)+' 的存档？':'换回上一次替换前的进度？')+'</b>'+
        (preview?'<p>'+preview.summary.people+' 位同行角色 · '+preview.summary.items+' 件装备 · '+preview.summary.stock+' 份作物</p>':'')+
        '<p>将整体替换上述数据，并保留本次替换前的副本。</p><div class="row"><button class="ghost" data-do="cancel">取消</button>'+
        '<button class="danger" data-do="'+(preview?'import':'undo')+'">确认替换</button></div></div>';
    }else{
      s+='<div class="row transfers"><button class="ghost" data-do="export">'+icon('save')+'导出存档</button><button class="ghost" data-do="pick">导入存档</button>'+
       (v.canUndo?'<button class="ghost" data-do="askUndo">撤回替换</button>':'')+'</div>';
    }
    return s+'<h3>悬浮窗操作</h3><p>'+(pc?'长按抱抱，双击眨眼。右键打开轮盘，按住 Shift 右键展开更多操作。':'轻点互动，长按后松手打开菜单，双击切换角色。拖到屏幕边缘可以收起。')+'</p>';
  }
  function render(){
    const v=link.value;if(!v||host.hidden)return;
    const keep=page.scrollTop,scrollPos=scroll.scrollTop;
    page.innerHTML=[nowPage,focusPage,collection,settings,talkPage][tab](v);toLast();
    tick(v.timer,clock(v.timer));
    page.scrollTop=keep;scroll.scrollTop=scrollPos;
  }
  async function action(op){
    const v=link.value;
    if(!v)return;
    if(op==='clear'){messages=[];chatDraft='';render();return;}
    if(op==='again'){sub='write';render();q('note').focus();return;}
    if(op==='send'){
      const next=await link.act('mood',{mood:mo,text:draft});
      if(!next)return;
      draft='';latest=next.p.entries[0];sub='';
      opts.react(mo===0||mo===4?'starry':'cuddle');
      render();toTop();focusFirst();
    }else if(op==='start'){
      duration=Number(q('duration').value);
      if(!Number.isInteger(duration)||duration<1||duration>180){report('请填 1 至 180 的整数分钟');return;}
      if(!await link.act('start',{title:topic,minutes:duration}))return;
      topic='';toTop();
    }else if(op==='askStop'){confirm='stop';render();}
    else if(['stop','pause','resume'].includes(op)){confirm=null;await link.act(op);render();}
    else if(op==='name'){if(await link.act('prefs',{nick:q('nick').value})){report('称呼已更新');render();}}
    else if(op==='list'||op==='cancel'){preview=confirm=null;sub='';render();}
    else if(op==='more'){pageSize+=15;render();}
    else if(op==='save'){
      const bytes=page.querySelector('canvas').toDataURL('image/png').split(',')[1];
      const file=await link.act('card',{data:bytes});if(file)report(file==='picture'?'已存到相册 · BlackShores':'明信片已保存');
    }else if(op==='export'){
      const file=await link.act('export');if(file)report(file==='download'?'已存到 Download / BlackShores':'已导出同行存档');
    }else if(op==='pick'){
      const raw=await link.act('pick');
      if(raw){preview={raw,summary:decode(raw).summary};render();page.querySelector('.prompt')?.scrollIntoView({block:'nearest'});}
    }else if(op==='askUndo'){confirm='undo';render();page.querySelector('.prompt')?.scrollIntoView({block:'nearest'});}
    else if(op==='import'||op==='undo'){
      if(!await link.act(op,{raw:preview?.raw}))return;
      preview=latest=confirm=null;messages=[];chatDraft=draft=topic='';render();report(op==='undo'?'已换回上一份存档':'导入完成，原进度可撤回');
    }
  }
  function select(btn){
    for(const peer of btn.parentElement.children)peer.setAttribute('aria-pressed',String(peer===btn));
  }
  page.addEventListener('input',e=>{
    const el=e.target;
    if(el.id==='note'){draft=el.value;q('len').textContent=draft.length+' / 96';}
    if(el.id==='task')topic=el.value;
    if(el.closest('#composer'))chatDraft=el.value;
    if(el.id==='duration'){
      duration=Number(el.value);
      for(const b of page.querySelectorAll('[data-minutes]'))b.setAttribute('aria-pressed',String([5,15,25,45][+b.dataset.minutes]===duration));
    }
  });
  page.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='focusNotice')window.AndroidPet?.setFocusNotices(el.checked);
    if(['quiet','economy'].includes(el.id))link.act('prefs',{[el.id]:el.checked});
  });
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b||hasPending)return;
    window.petHaptic?.('tick');
    const d=b.dataset;
    if(b.id==='exit')return hide();
    if(d.say)return speak(d.say);
    if(d.jump){
      if(d.jump==='trial'||d.jump==='garden'){hide();opts.go(d.jump);return;}
      if(d.jump==='focus'&&Number(d.length))duration=+d.length;
      switchTo(({now:0,focus:1,history:2,prefs:3})[d.jump]);return;
    }
    if(d.page!==undefined)return switchTo(+d.page);
    if(d.nav){hide();opts.go(d.nav);return;}
    if(d.mood!==undefined){mo=+d.mood;select(b);return;}
    if(d.minutes!==undefined){duration=[5,15,25,45][+d.minutes];q('duration').value=duration;select(b);return;}
    if(d.card!==undefined){
      if(!link.value.p.stamps[d.card])return report(marks[d.card][1]+'后解锁');
      return showCard(+d.card);
    }
    if(d.del!==undefined){confirm=link.value.p.entries[+d.del].at;render();return;}
    hasPending=true;
    try{
      if(d.sky!==undefined||d.pace!==undefined){
        const p=d.sky!==undefined?{sky:modes[+d.sky]}:{frequency:[0,15,30,60][+d.pace]};
        if(await link.act('prefs',p))select(b);
      }
      if(d.erase!==undefined){
        const r=link.value.p.entries[+d.erase];
        if(r.at===confirm&&await link.act('erase',{at:r.at,kind:r.kind})){confirm=latest=null;render();}
      }
      if(d.do)await action(d.do);
    }catch(err){report(/^[\u4e00-\u9fff]/.test(err.message)?err.message:'操作未完成，请重试');}
    finally{hasPending=false;}
  });
  window.addEventListener('keydown',e=>{
    if(host.hidden)return;
    if(e.key==='Escape'&&!e.isComposing){e.stopImmediatePropagation();e.preventDefault();back();return;}
    if(e.key==='Tab'){
      const all=[...root.querySelectorAll('button:enabled,input,textarea')].filter(b=>b.offsetWidth>0);
      const next=all.indexOf(root.activeElement)+(e.shiftKey?-1:1);
      if(next<0||next===all.length){e.preventDefault();all[next<0?all.length-1:0]?.focus();}
    }
    e.stopImmediatePropagation();
  },true);
  openKey.onclick=()=>open(link.value?.timer?1:0);
  return {open,hide,request,back,link,identify:(id,name)=>link.identify(id,name),touch:kind=>link.touch(kind),get visible(){return !host.hidden;}};
}
