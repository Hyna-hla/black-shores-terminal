'use strict';
(() => {
 const $=id=>document.getElementById(id),api=window.tide;
 const body=document.querySelector('.tray-body'),focus=document.querySelector('.focus');
 let data=null,pick=25,prevKey='',tipTimer,clockTimer,anchor,menu='';
 function preferences(){
   try {
     const root=document.documentElement;
     root.dataset.theme=localStorage.getItem('omni-ui-theme')==='paper'?'paper':'qinglan';
     root.dataset.tone=localStorage.getItem('omni-ui-qinglan-tone')==='low'?'low':'soft';
     const level=localStorage.getItem('omni-ui-motion');
     root.dataset.motion=['off','reduced'].includes(level)?level:'full';
   } catch {}
 }
 preferences();
 window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith('omni-ui-'))preferences()});

 // Playback belongs to the pet. Never infer an active mixer from the focus clock.
 const ambient=typeof BroadcastChannel==='function'?new BroadcastChannel('shore-ambient-status'):null;
 function showMix(state){
   const tracks=['waves','rain','chime'];
   const known=tracks.every(k=>typeof state?.[k]==='boolean');
   const names=['海浪','微雨','风铃'].filter((_,i)=>state?.[tracks[i]]);
   $('mix').textContent=known?(names.join('、')||'已关闭'):'在控制中心查看';
 }
 if(ambient)ambient.onmessage=({data})=>showMix(data);
 document.querySelectorAll('[data-icon]').forEach(el=>el.prepend(tideIcon(el.dataset.icon)));
 document.querySelectorAll('[data-menu]').forEach(b=>{
   b.setAttribute('aria-haspopup','dialog');
   b.setAttribute('aria-controls','sub');
   b.setAttribute('aria-expanded','false');
 });
 function playbackIcon(id,playing){
   const icon=$(id).querySelector('i'),key=playing?'pause':'play';
   if(icon.dataset.icon===key)return;
   icon.dataset.icon=key;
   icon.replaceChildren(tideIcon(key));
 }
 function closeSheet(){
   $('veil').hidden=true;menu='';
   body.inert=false;
   anchor?.setAttribute('aria-expanded','false');
   if(anchor?.isConnected)(anchor.hidden?$('clock'):anchor).focus({preventScroll:true});
   anchor=null;
 }
 function clock(){
   clearTimeout(clockTimer);
   if(!data)return;
   const active=data.end>0||data.left>0;
   const left=data.left||Math.max(0,data.end-Date.now());
   const seconds=active?Math.ceil(left/1000):pick*60;
   $('time').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
   // Wake only at a displayed second boundary while the panel is actually visible.
   if(!document.hidden&&data.end&&!data.left&&left>0)clockTimer=setTimeout(clock,(left%1000||1000)+5);
   const state=data.left?'paused':active?'running':'idle';
   if(focus.dataset.state===state)return;
   focus.dataset.state=state;
   $('phase').textContent=data.left?'已暂停':active?'专注中':'专注';
   $('clock').querySelector('span').textContent=data.left?'继续':active?'暂停':'开始';
   playbackIcon('clock',state==='running');
   const lostFocus=document.activeElement===(active?$('duration'):$('end'));
   $('duration').hidden=active;$('end').hidden=!active;
   if(lostFocus)$('clock').focus({preventScroll:true});
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)$('surface').classList.remove('opened');
   clock();
 });
 function sync(d){
   data=d;
   $('name').textContent=d.name;
   $('name').title=d.name+' · 打开陪伴主页';
   $('name').setAttribute('aria-label',$('name').title);
   $('status').textContent=[d.hidden?'桌宠已隐藏':d.ghost?'鼠标穿透中':'正在陪伴',d.size+' px'].join(' · ');
   $('status').classList.toggle('muted',d.hidden||d.ghost);
   const key=d.id+'@'+d.version;
   if(key!==prevKey){
     prevKey=key;
     api.portrait().then(src=>{
       if(prevKey!==key)return;
       $('face').src=src||'../vendor/app-icon.png';
     }).catch(()=>{if(prevKey===key){prevKey='';$('face').src='../vendor/app-icon.png'}});
   }
   for(const [id,on] of [['visibility',!d.hidden],['ghost',d.ghost]]){
     $(id).setAttribute('role','switch');$(id).setAttribute('aria-checked',String(on));
   }
   $('size').textContent=d.size+' px';
   $('music').classList.toggle('on',d.playing);
   playbackIcon('music',d.playing);
   const song=d.song||'海岸电台',task=d.nextTask;
   $('song').textContent=(d.playing?'播放中 · ':'待播放 · ')+song;
   $('music').title=(d.playing?'暂停配乐':'播放配乐')+' · '+song;
   if(!task && document.activeElement===$('finish'))$('task').focus({preventScroll:true});
   $('finish').hidden=!task;
   $('finish').dataset.op=task?'haven-finish/'+task.id:'';
   $('finish').title=task?'完成待办 · '+task.title:'完成待办';
   $('finish').setAttribute('aria-label',$('finish').title);
   $('task').textContent=task?(task.overdue?'已到期 · ':'')+task.title:'今日待办已清空 · 去记一件';
   $('task').title=$('task').textContent+' · 打开潮间小站';
   $('task').classList.toggle('due',!!task?.overdue);
   $('cups').textContent=d.water+' 杯';
   $('water').title='今天已喝 '+d.water+' 杯，点击记一杯';
   $('music').setAttribute('aria-label',$('music').title);
   $('music').setAttribute('aria-pressed',String(d.playing));
   $('visibleKey').textContent=$('visibleKey').title=d.hideKey||'';
   $('ghostKey').textContent=$('ghostKey').title=d.ghostKey||'';
   clock();
   if(anchor?.hidden)closeSheet();
 }
 function showSheet(id,b){
   if(id==='accounts'&&!data?.accounts?.length)return act('accounts');
   anchor=b;menu=id;
   const opts=$('options'),choices=document.createElement('div');
   choices.className='choices';
   b.setAttribute('aria-expanded','true');
   $('tip').hidden=true;
   $('heading').textContent={accounts:'切换并打开 · 最近账号',duration:'选择专注时长',sizes:'调整桌宠尺寸',end:'结束本段专注？',quit:'退出黑海岸终端？'}[id];
   opts.replaceChildren(choices);
   const option=(title,action,kind='')=>{
     const btn=document.createElement('button');btn.textContent=title;btn.className=kind;
     if(id==='accounts'){btn.textContent='';const text=document.createElement('span');text.className='ac-short';text.textContent=title;btn.title=title;btn.append(text)}
     if(kind==='selected'){btn.setAttribute('aria-current','true');btn.append(tideIcon('check'))}
     btn.onclick=()=>{closeSheet();if(action)action()};
     (kind==='cancel'?opts:choices).append(btn)
   };
   if(id==='accounts'){
     option('管理全部账号',()=>act('accounts'));
     for(const a of data.accounts)option(a.platform+'  ·  '+a.name,()=>act('account/'+a.id),a.current?'selected':'');
   }
   if(id==='duration')for(const m of [15,25,45])option(m+' 分钟',()=>{pick=m;clock()},m===pick?'selected':'');
   if(id==='sizes')for(const [n,title] of [[160,'小巧'],[220,'标准'],[290,'大号'],[360,'特大']])option(title+'　'+n+' px',()=>act('size'+n),n===data.size?'selected':'');
   if(id==='end'||id==='quit')option(id==='end'?'结束本次计时':'退出桌宠和控制中心',()=>act(id),'warning');
   option('取消',null,'cancel');
   $('veil').hidden=false;
   body.inert=true;
   const initial=opts.querySelector('.selected')||opts.querySelector('.cancel');
   initial.focus({preventScroll:true});
   initial.scrollIntoView({block:'nearest'});
 }
 async function act(name){
   if(!data)return;
   const cmd=name==='clock'?(data.left?'resume':data.end?'pause':'start'+pick):name;
   const msg=await api.action(cmd).catch(()=>'面板暂时无法响应');
   if(msg){clearTimeout(tipTimer);$('tip').textContent=msg;$('tip').hidden=false;tipTimer=setTimeout(()=>$('tip').hidden=true,2300)}
 }
 document.addEventListener('click',e=>{
   if(e.target===$('veil'))return closeSheet();
   const b=e.target.closest('button');
   if(b?.dataset.menu)showSheet(b.dataset.menu,b);
   else if(b?.dataset.op)act(b.dataset.op);
 });
 document.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
   // Native buttons activate on Enter/Space. Holding a key must not accept a
   // second action when a confirmation sheet opens or returns focus.
   if(e.repeat&&['Enter',' ','Escape'].includes(e.key)){e.preventDefault();return}
   if(e.key==='Escape'){e.preventDefault();if(menu)closeSheet();else act('dismiss');return}
   if(!['ArrowUp','ArrowDown','Tab','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   const list=Array.from((menu?$('options'):body).querySelectorAll('button')).filter(x=>!x.disabled&&x.offsetWidth);
   if(!list.length)return;
   e.preventDefault();
   const i=list.indexOf(document.activeElement);
   const step=e.key==='ArrowUp'||e.key==='ArrowLeft'||(e.key==='Tab'&&e.shiftKey)?-1:1;
   let next=i<0?(step<0?list.at(-1):list[0]):list[(i+step+list.length)%list.length];
   if(e.key==='Home')next=list[0];
   if(e.key==='End')next=list.at(-1);
   if(!menu && i>=0 && (e.key==='ArrowUp'||e.key==='ArrowDown')){
     // Match the nearest column of the adjacent visual row, including short
     // screens and the running clock's alternate controls.
     const rows=[];
     for(const button of list){
       const rect=button.getBoundingClientRect(),y=rect.top+rect.height/2;
       if(!rows.length||Math.abs(rows.at(-1)[0].y-y)>rect.height/2)rows.push([]);
       rows.at(-1).push({button,x:rect.left+rect.width/2,y});
     }
     const row=rows.findIndex(group=>group.some(item=>item.button===list[i]));
     const x=rows[row].find(item=>item.button===list[i]).x;
     const adjacent=rows[(row+step+rows.length)%rows.length];
     next=adjacent.reduce((a,b)=>Math.abs(a.x-x)<=Math.abs(b.x-x)?a:b).button;
   }
   next.focus({preventScroll:true});
   next.scrollIntoView({block:'nearest',inline:'nearest'});
 });
 api.onStatus(sync);
 api.onOpen(s=>{
   closeSheet();$('tip').hidden=true;body.scrollTop=0;
   document.activeElement?.blur?.();
   preferences();
   showMix(null);
   ambient?.postMessage('read');
   sync(s);
   $('surface').classList.add('opened');
 });
})();
