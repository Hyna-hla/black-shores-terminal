import {panelMotion} from './instruments.js';
import {openPatrol} from './patrol.js';
import {openPier,pierMenu} from './pier.js';
import {players} from './players.js';
import {mechanical} from './foley.js';
import {lobby,field,curtain} from './playfield.js';
import * as G from './challenge.js';


const button=(op,label,cl='',index=0)=>`<button type="button" data-play="${op}" data-n="${index}" class="${cl}">${label}</button>`;
const storage='black-shores.arcade.1';
const read=()=>{try{return JSON.parse(localStorage.getItem(storage))||{};}catch{return {};}};
const write=data=>{try{localStorage.setItem(storage,JSON.stringify(data));return true;}catch{return false;}};
const clock=1/120;
const pad=t=>Math.max(0,Math.ceil(t))+' s';
function set(el,v){if(el.textContent!==String(v))el.textContent=v;}
function disable(el,v){if(el.disabled!==v)el.disabled=v;}
const meters=(name,value,max,id)=>`<div class="arcMeter"><span>${name}</span><b id="${id}Num"></b><i><i id="${id}Bar" style="width:${100*value/max}%"></i></i></div>`;

export function installArcade({root,desktop,brawl,harbor,settingsAPI,refreshPatrol}){
 const app=root.querySelector('.app');
 const motion=panelMotion(root);
 const pane=document.createElement('section');
 pane.id='islePlay';pane.hidden=true;pane.setAttribute('aria-label','群岛游乐场');pane.setAttribute('role','dialog');
 pane.setAttribute('aria-modal','true');
 root.append(pane);
 const $=id=>pane.querySelector('#'+id);
 let patrol,pier,paintIdle;
 let caller,engine,game=0,state,actors=[],epoch=0,raf=0,t0,elapsed,bank,screen='',paused=false;
 let squad,grid,charm,hard,selected,local,origin,available,drag=null,swallowed=false;
 function release(){actors.forEach(a=>a.release());actors=[];}
 function stop(){
  epoch++;cancelAnimationFrame(raf);raf=0;paused=false;drag=null;swallowed=false;paintIdle=null;
  pane.classList.remove('cinema');pane.removeAttribute('data-phase');
 }
 function close(){
  if(pane.hidden)return;
  pier?.dispose();pier=null;
  patrol?.dispose();patrol=null;stop();release();screen='';state=null;pane.replaceChildren();pane.hidden=true;app.inert=false;
  caller?.focus({preventScroll:true});window.dispatchEvent(new CustomEvent('isle-play',{detail:false}));
 }
 function back(){
  if(pane.hidden)return false;
  if(pier){pier.back();return true;}
  if(patrol){patrol.back();return true;}
  if(screen==='run'&&state.film&&!paused)G.project(state,0,true);
  else if(screen==='run'&&!paused&&state.phase!=='pick')pause(true);
  else if(screen==='run'&&paused)pause(false);
  else if(screen==='run'||screen==='result'||screen==='demo')prepare();
  else close();
  return true;
 }
 function failure(err){
  stop();release();screen='failed';pane.dataset.screen='failed';pane.innerHTML='<div class="arcMessage"><h2>暂时无法进入游乐场</h2><p>请检查角色素材，或重新打开。</p>'+button('exit','返回终端')+'</div>';
  console.error('isle play',err);
 }
 async function open(event){
  if(!pane.hidden)return;
  caller=event.currentTarget;const direct=caller?.dataset.arcade==='patrol';origin=desktop.page;
  app.inert=true;pane.hidden=false;pane.dataset.screen='load';
  window.dispatchEvent(new CustomEvent('isle-play',{detail:true}));
  pane.innerHTML='<div class="arcMessage">正在展开海图…　'+button('exit','返回')+'</div>';
  const key=++epoch;screen='load';
  try{
   const library=await players(desktop.scenes);
   if(key!==epoch)return;
   engine=library;
   available=library.roster;local=read();
   const valid=id=>available.some(a=>a.id===id);
   const current=desktop.snapshot.current.character;
   const first=valid(current)?current:'shorekeeper';
   squad=[first,[local?.pairs?.[first],'qingxiao','shorekeeper'].find(k=>valid(k)&&k!==first)];
   grid=Array.isArray(local.grid)&&local.grid.length===3&&new Set(local.grid).size===3&&
    local.grid.every(n=>Number.isInteger(n)&&n>=0&&n<=8)?local.grid.slice():[3,5,4];
   charm=Number.isInteger(local.charm)&&G.charms[local.charm]?local.charm:0;
   hard=local.hard===true;game=0;selected=-1;
   if(direct)roam();else prepare();
  }catch(e){if(key===epoch)failure(e);}
 }
 // Keep tower scores on their original storage key.
 const bestKey=()=>game?'2':hard?'hard':'0';
 function remember(){
  const data=read();data.pairs={...data.pairs,[squad[0]]:squad[1]};
  data.grid=grid;data.charm=charm;data.hard=hard;
  if(state?.won&&screen==='result'){
   const best=data.best||{},k=bestKey();
   data.best={...best,[k]:Math.max(Number(best[k])||0,state.score)};
  }
  local=data;return write(data);
 }
 const mast=(title,extra,op='exit',label='返回终端')=>`<div class="arcHead">${button(op,'‹　'+label,'arcBack')}<h2>${title}</h2>${extra}</div>`;
 function frame(fn){
  let before=-100;t0=performance.now();elapsed=0;bank=0;
  function step(t){
   if(paused)return;
   const dt=Math.max(0,Math.min(.15,(t-t0)/1000));
   if(t-before>=(screen==='lobby'?32:8)){
    before=t;t0=t;elapsed+=dt;
    if(fn(dt)===false)return;
   }
   if(screen==='result'&&(motion.still()||elapsed>3.85))return;
   if(screen==='lobby'&&motion.still())return;
   raf=requestAnimationFrame(step);
  }
  raf=requestAnimationFrame(step);
 }
 // Static previews need one paint on resize. Turning motion back on should
 // resume that preview without ever resetting the game clock.
 function paintLobby(){
  const canvas=$('arcStage');
  frame(()=>lobby(canvas,engine,actors,game,motion.still()?0:elapsed));
 }
 motion.onChange(()=>{
   if(screen==='lobby'){cancelAnimationFrame(raf);paintLobby();}
   paintIdle?.();
 });
 function names(i){return available.find(a=>a.id===squad[i]).name;}
 function setupSlot(i){
  const [type,desc]=G.classes[G.job(squad[i])];
  const namesList=available.map(({id,name})=>`<option value="${id}" ${id===squad[i]?'selected':''}>${name}</option>`).join('');
  return `<div class="arcSlot"><label><b>${game?'出战':i?'乙':'甲'}</b><select aria-label="选择第${i+1}位角色" data-hero="${i}">${namesList}</select></label>
   ${game?'':`<p>${type} · ${desc}</p>`}
   ${button('demo','动作演练　›','linkPlay',i)}</div>`;
 }
 function roam(){
   stop();release();screen='patrol';pane.scrollTop=0;
   const id=desktop.snapshot.current.character;
   const hero=desktop.snapshot.characters.find(c=>c.id===id);
   patrol=openPatrol({pane,api:settingsAPI,id,name:hero?.name?.split(' (')[0]||id,engine,
     exit(){patrol=null;close();refreshPatrol?.();}});
 }
 async function prepare(focusSelector='.arcNav .here'){
  stop();state=null;release();selected=-1;screen='loading';const n=epoch;
  pane.dataset.screen='lobby';pane.scrollTop=0;
  try{
   const ids=squad.slice(0,game?1:2);
   const nav=button('patrol','巡潮行')+button('harbor','沉钟遗港')+G.games.map(([label],i)=>button('mode',label,i===game?'here':'',i)).join('')+button('brawl','背包乱斗');
   const best=Number(local.best?.[bestKey()])||0;
   pane.innerHTML=`<div class="arcLobby">${mast('群岛游乐场','<div class="arcNav" role="group" aria-label="挑战模式">'+nav+'</div>')}
    ${pierMenu()}<div class="arcColumns">
    <div class="arcCast"><div class="arcIllustration"><canvas id="arcStage"></canvas><div class="arcLetter">${['01　/　堤岸','02　/　灯塔'][game]}</div></div>
    <div class="arcActors">${ids.map((_,i)=>setupSlot(i)).join('')}</div></div>
    <div class="arcRules">
    <div class="arcTag">${game?'最高分':'双人组队'}　·　${best?best+' 分':'暂无纪录'}</div>
    <div class="arcTitle"><h3>${G.games[game][0]}</h3>${!game?button('hard',hard?'深潮难度　⇄':'普通难度　⇄','linkPlay'):''}</div>
    <p>${G.games[game][1]}</p>
    ${!game?`<div class="armory"><div class="arcGrid" id="cells" role="group" aria-label="队伍和装备位置"></div><div class="arcGear">
    <b>随队装备</b><div>${G.charms.map(([name],i)=>button('charm',name,'',i)).join('')}</div><p id="charmStat"></p><small id="charmLink" role="status"></small>
    </div></div><small id="boardTip"></small>`:briefing()}
    <div class="arcFoot"><small>${!game?'每局独立，仅记录分数':'按空格暂停，成绩单独保存'}</small>
    ${button('start',!game?'出战':'开始挑战','arcPrimary')}</div></div></div></div>`;
   const start=pane.querySelector('[data-play=start]');start.disabled=true;
   for(const mode of pane.querySelectorAll('[data-play=mode]'))mode.setAttribute('aria-pressed',String(+mode.dataset.n===game));
   if(!game)board();
   pane.querySelector(focusSelector)?.focus({preventScroll:true});
   const batch=await Promise.allSettled([...ids.map(id=>engine.load(id)),...(game?[]:[engine.prepareEnemy()])]);
   const loaded=batch.slice(0,ids.length).flatMap(v=>v.status==='fulfilled'?[v.value]:[]);
   if(n!==epoch||batch.some(v=>v.status==='rejected')){
    loaded.forEach(a=>a.release());
    if(n===epoch)failure(batch.find(v=>v.status==='rejected').reason);return;
   }
   actors=loaded;screen='lobby';start.disabled=false;
   paintLobby();
  }catch(err){if(n===epoch)failure(err);}
 }
 function briefing(){
  return `<div class="brief"><b>36 秒登顶</b><p>点击场地或按 Enter 投刃。准星会预测刀刃到达时的位置。</p><p><strong>◆ 青色</strong>　现在出手，连续命中加分。</p><p><em>◆ 红色</em>　等护板滑开。失误三次结束。</p></div>`;
 }
 function board(){
  const gridEl=$('cells');
  const focused=gridEl.contains(root.activeElement)?root.activeElement.dataset.n:null;
  gridEl.innerHTML=Array.from({length:9},(_,pos)=>{
   const j=grid.indexOf(pos);
   const btn=button('cell',j===-1?'·':['甲','乙',G.charms[charm][0]][j],
    (j===selected&&j!==-1?'marked ':'')+(j===2?'item ':j>=0?'unit ':'')+(G.linked(pos,grid[2])?'lit':''),pos);
   return btn.replace('<button','<button aria-pressed="'+(j>=0&&j===selected)+'" aria-label="第'+(pos+1)+'格　'+(j===-1?'空位':j===2?G.charms[charm][0]:names(j))+'"');
  }).join('');
  if(focused!=null)gridEl.children[focused]?.focus({preventScroll:true});
  const who=[0,1].filter(i=>G.linked(grid[i],grid[2])).map(names);
  set($('charmLink'),who.length?'生效　'+who.join('、'):'未相邻　斜角不生效');
  $('charmLink').classList.toggle('dim',!who.length);
  set($('charmStat'),G.charms[charm][1]);
  set($('boardTip'),selected<0?'拖动或点选换位。左列强化技能，右列强化普攻。':'再点目标格换位，装备仅对上下左右生效。');
  markChoice('charm',charm);
 }
 function markChoice(op,value){
  for(const b of pane.querySelectorAll('[data-play='+op+']')){
    const active=+b.dataset.n===value;
    b.classList.toggle('on',active);
    b.setAttribute('aria-pressed',String(active));
  }
 }
 function demo(i){
  stop();screen='demo';pane.dataset.screen=screen;
  const a=actors[i];let move=0;
  pane.innerHTML=mast(a.name,'<span id="demoName"></span>','lobby','返回组队')+
   '<div class="arcDemo"><canvas id="showcase"></canvas></div><div class="arcMoves">'+
   ['待机','普攻','技能','大招','战败','胜利'].map((k,j)=>button('pose',k,'',j)).join('')+'</div>';
  const canvas=$('showcase');
  function selectMove(j){
    move=j;
    set($('demoName'),a.motions[j].name);
    markChoice('pose',j);
  }
  function draw(){
    const w=Math.ceil(Math.min(1440,canvas.clientWidth*devicePixelRatio)/16)*16;
    if(w!==canvas.width){canvas.width=w;canvas.height=w*9/16;}
    if(move&&elapsed>a.motions[move].duration+.55)selectMove(0);
    const still=!move&&motion.still();
    a.scene(canvas.getContext('2d'),move,still?0:elapsed);
    return !still;
  }
  // Explicitly requested demonstrations still play. The idle pose needs
  // only a single frame when motion is off, even after resizing.
  function play(j){
    cancelAnimationFrame(raf);
    selectMove(j);
    frame(draw);
  }
  paintIdle=()=>{if(!move)play(0);};
  pane.querySelector('.arcMoves').onclick=e=>{const b=e.target.closest('[data-play=pose]');if(b)play(+b.dataset.n);};
  play(0);
  pane.querySelector('[data-play=pose]').focus({preventScroll:true});
 }
 function start(){
  if(!actors.length)return;
  stop();remember();screen='run';pane.dataset.screen=screen;pane.dataset.mode=game;pane.scrollTop=0;
  state=!game?G.combat(actors,grid,charm,hard):G.tower();
  const s=state;
  const stats=game?'<div class="arcStats"><b id="arcScore"></b><span id="arcDetail"></span></div>':
   `<div class="arcMeters">${meters('堤岸耐久',s.hp,s.capacity,'base')}${meters('潮汐寄居蟹',s.life,s.max,'shell')}</div>`;
  const actions=!game?actors.map((a,i)=>`<div class="tactic">
   ${button('skill',`<b>${a.motions[2].name}</b><small></small>`,'ability',i)}
   ${button('ult',`<b>${a.motions[3].name}</b><small></small>`,'finisher',i)}</div>`).join(''):
   button('blade','投刃','blade');
  pane.innerHTML=`<div class="arcMatch">
   ${mast(G.games[game][0],button('pause','暂停　Ⅱ'),'pause','退出挑战')}
   ${stats}
   <div class="arcWorld"><canvas id="arenaCanvas"></canvas><div id="arcCue" role="status"></div>
   <div class="arcWarning" id="arcWarning" hidden></div></div>
   <div class="arcConsole">${actions}</div></div>
   ${button('skip','跳过分镜　›','arcSkip')}
   <div id="arcVeil" hidden></div>`;
  const canvas=$('arenaCanvas'),cue=$('arcCue'),alert=$('arcWarning'),veil=$('arcVeil');
  const get=kind=>[...pane.querySelectorAll('[data-play='+kind+']')];
  const skill=get('skill'),ult=get('ult'),blade=get('blade')[0];
  const status=$('arcScore'),detail=$('arcDetail'),met=['base','shell'].map(prefix=>[$(prefix+'Num'),$(prefix+'Bar')]);
  let sound=0,lastHit=-10,lastHurt=-10,charged=false,stamp=-1,wasFilm=false;
  const advance=game?G.climb:G.defend;
  function render(dt){
   if(screen!=='run')return false;
   if(motion.still()&&s.film)G.project(s,0,true);
   bank+=dt;
   while(bank>=clock){advance(s,clock);bank-=clock;}
   if(s.phase==='over'){result();return false;}
   if(s.phase==='pick'){
    pane.classList.remove('cinema');pane.dataset.phase='pick';pane.querySelector('.arcMatch').inert=true;
    veil.hidden=false;
    veil.innerHTML=`<div class="arcCard"><small>第二波已守住</small><h3>选择一项增援</h3>
     ${G.perks.map(([title,desc],j)=>button('pick','<b>'+title+'</b><span>'+desc+'</span>','perk',j)).join('')}
     ${button('lobby','放弃本局','linkPlay')}</div>`;
    mechanical('rise');veil.querySelector('button').focus({preventScroll:true});return false;
   }
   if(pane.dataset.phase!==s.phase)pane.dataset.phase=s.phase;
   if(!!s.film!==wasFilm){wasFilm=!!s.film;pane.classList.toggle('cinema',wasFilm);}
   field(canvas,engine,s,actors,motion.still());
   if(!game){
    for(const [i,[label,bar]] of met.entries()){
     const v=i?s.life:s.hp,max=i?s.max:s.capacity;
     const value=(i?'第 '+(s.wave+1)+' / 3 波　':'')+v+' / '+max;
     if(label.textContent!==value){set(label,value);bar.style.width=v/max*100+'%';}
    }
    const warn=G.warning(s);
    if(warn!==charged){charged=warn;if(warn)mechanical('release');}
    alert.hidden=!warn;
    if(warn)set(alert,'重钳蓄力　'+(s.smash-s.t).toFixed(1)+' s　用技能打断');
    if(s.hit!==lastHit){if(s.hit>lastHit+.13)mechanical('guide');lastHit=s.hit;}
    if(s.hitSelf!==lastHurt){mechanical('shatter');lastHurt=s.hitSelf;}
    for(const [i,a] of s.heroes.entries()){
     const cd=a.cd-s.t,locked=!!s.film||s.phase!=='play';
     disable(skill[i],locked||cd>0||a.action?.k===2);
     skill[i].classList.toggle('breakNow',warn&&!skill[i].disabled);
     set(skill[i].lastElementChild,(i?'W':'Q')+'　'+(cd>0?pad(cd):names(i)));
     disable(ult[i],locked||s.used||s.wave!==2);
     set(ult[i].lastElementChild,s.used?'已释放':s.wave!==2?'终潮解锁':(i?'R':'E')+'　大招');
    }
    set(cue,warn?'':s.until>s.t?s.notice:s.vulnerable>s.t?'破甲　伤害 +35%':s.wave===2&&!s.used?'选择一人施放大招':'');
   }else{
    set(status,'第 '+s.floor+' / 12 层　'+'♥'.repeat(s.hearts));
    set(detail,pad(36-s.t)+'　·　'+s.score+' 分');
    const ready=G.aim(s),valid=ready==='准'&&!s.blade&&s.t>=s.ready;
    blade.classList.toggle('on',valid);
    set(blade,s.blade?'飞行中':s.t<s.ready?'准备中':valid?'◆　投刃！':ready==='挡'?'护板滑动中':'等待起跳');
    set(cue,s.t<s.until?s.notice:valid?'现在出手':'');
   }
   if(game&&s.sequence!==sound){sound=s.sequence;mechanical(s.good?'lock':'release');}
   if(s.film&&s.film.dealt&&stamp<0){stamp=s.t;mechanical('rise');}
   return true;
  }
  state.draw=render;
  pane.querySelector('[data-play=pause]:last-child').focus({preventScroll:true});
  frame(render);
 }
 function pause(on){
  if(screen!=='run'||state.phase==='pick'||on===paused)return;
  paused=on;
  cancelAnimationFrame(raf);
  const veil=$('arcVeil');veil.hidden=!on;pane.querySelector('.arcMatch').inert=on;
  if(on){
   pane.dataset.phase='paused';
   veil.innerHTML='<div class="arcCard"><h3>已暂停</h3>'+button('resume','继续挑战','arcPrimary')+button('restart','重新开始')+button('lobby','返回组队')+'</div>';
   veil.querySelector('button').focus({preventScroll:true});
  }else{
   veil.replaceChildren();
   pane.querySelector('[data-play=pause]:last-child').focus({preventScroll:true});
   frame(state.draw);
  }
 }
 function result(){
  stop();screen='result';pane.dataset.screen=screen;
  const s=state;
  const best=Number(local.best?.[bestKey()])||0,ok=remember();
  const title=s.won?(game?'登顶成功':'堤岸守住了'):!game?'堤岸失守':s.hearts?'时间到':'没接住';
  const details=!game?'打断 '+s.shattered+' 次　·　耐久 '+s.hp+' / '+s.capacity+'<br>'+s.heroes.map((a,i)=>names(i)+'　'+a.damage).join('　·　'):
   '登上 '+s.floor+' 层　·　最高 '+s.best+' 连击';
  const recap=s.won?(ok?s.score>best?'刷新纪录':'最高 '+best+' 分':'未能保存纪录'):!game?'预留一人的技能，等巨钳亮红再出手。':'等投刃提示变青再出手。';
  pane.innerHTML=`<div class="arcEnd"><small>${G.games[game][0]}　 /　 ${s.t.toFixed(1)} 秒</small>
   <h3>${title}</h3><canvas id="bow"></canvas><strong>${s.won?s.score+' 分　·　':''}${recap}</strong><p>${details}</p>
   <div>${button('lobby','返回组队')+button('restart','再来一局','arcPrimary')}</div></div>`;
  pane.querySelector('[data-play=restart]').focus({preventScroll:true});
  mechanical(s.won?'rise':'shatter');
  const canvas=$('bow');frame(()=>curtain(canvas,actors,s.won,motion.still()?3.6:elapsed));
 }
 pane.addEventListener('change',e=>{
   const i=e.target.dataset.hero;if(i==null)return;
   const j=1-i;
   if(squad[j]===e.target.value)squad[j]=squad[i];
   squad[i]=e.target.value;prepare('[data-hero="'+i+'"]');
 });
 pane.addEventListener('click',e=>{
  const el=e.target.closest('[data-play]');if(!el||el.disabled)return;
  const op=el.dataset.play,n=+el.dataset.n;
  if(op==='pier'){
   stop();release();screen='pier';pane.scrollTop=0;
   pier=openPier({pane,scenes:desktop.scenes,offline:desktop.offlinePier,index:n,exit(){
    pier=null;prepare();
    pane.querySelector('[data-play=pier][data-n="'+n+'"]')?.focus({preventScroll:true});
   }});
   return;
  }
  if(op==='exit'){close();return;}
  if(op==='lobby'){prepare();return;}
  if(op==='patrol'){roam();return;}
  if(op==='harbor'){close();harbor();return;}
  if(op==='brawl'){close();brawl(squad[0]);return;}
  if(op==='mode'){game=n;prepare();return;}
  if(op==='hard'){hard=!hard;prepare('[data-play=hard]');return;}
  if(op==='restart'){start();return;}
  if(screen==='lobby'){
   if(op==='cell'){
    if(swallowed){swallowed=false;return;}
    if(selected===-1)selected=grid.indexOf(n);else{G.position(grid,selected,n);selected=-1;}
    board();
   }else if(op==='charm'){charm=n;board();}
   else if(op==='start')start();
   else if(op==='demo')demo(n);
   return;
  }
  if(screen!=='run')return;
  if(op==='resume'){pause(false);return;}
  if(paused)return;
  if(op==='pause'){pause(true);return;}
  if(op==='pick'){
    pane.querySelector('.arcMatch').inert=false;G.pick(state,n);$('arcVeil').hidden=true;
    pane.querySelector('[data-play=pause]:last-child').focus({preventScroll:true});
    frame(state.draw);return;
  }
  if(state.film){if(op==='skip')G.project(state,0,true);return;}
  if(op==='skill'||op==='ult')G.cast(state,n,op==='ult');
  if(op==='blade')G.throwBlade(state);
 });
 function place(e){
   const pos=root.elementFromPoint(e.clientX,e.clientY)?.closest('[data-play=cell]');
   return pos&&pane.contains(pos)?+pos.dataset.n:-1;
 }
 pane.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary)return;
   swallowed=false;
   const b=e.target.closest('[data-play=cell]');
   if(b&&grid.includes(+b.dataset.n)){
    drag={id:e.pointerId,i:grid.indexOf(+b.dataset.n),from:+b.dataset.n};
    b.setPointerCapture(e.pointerId);
   }else if(e.target.id==='arenaCanvas'&&game&&!paused){
    G.throwBlade(state);
   }
 });
 pane.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const over=place(e);
  pane.querySelectorAll('[data-play=cell]').forEach(b=>b.classList.toggle('drop',+b.dataset.n===over));
  if(over>=0&&over!==drag.from){
   const next=grid.slice();G.position(next,drag.i,over);
   const near=[0,1].filter(i=>G.linked(next[i],next[2])).map(names);
   set($('charmLink'),near.length?'生效　'+near.join('、'):'未相邻　斜角不生效');
  }
 });
 pane.addEventListener('pointerup',e=>{
  if(drag?.id!==e.pointerId)return;
  const to=place(e);
  if(to!==drag.from){
    G.position(grid,drag.i,to);selected=-1;swallowed=true;board();
  }else pane.querySelector('.drop')?.classList.remove('drop');
  drag=null;
 });
 pane.addEventListener('pointercancel',()=>{if(drag){drag=null;board();}});
 window.addEventListener('keydown',e=>{
  if(pane.hidden||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)back();return;}
  if(screen!=='run'||state.phase==='pick')return;
  const k=e.key.toLowerCase();
  if(!['q','w','e','r',' ','enter'].includes(k))return;
  if(k==='enter'&&(!game||paused||state.film))return;
  e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
  if(k===' '){pause(!paused);return;}
  if(paused||state.film)return;
  if(!game&&'qwer'.includes(k))G.cast(state,'qwer'.indexOf(k)%2,'er'.includes(k));
  else if(game&&k==='enter')G.throwBlade(state);
 },true);
 window.addEventListener('pet-page',()=>{if(!pane.hidden&&desktop.page!==origin)close();});
 window.addEventListener('blur',()=>pause(true));
 window.addEventListener('resize',()=>{
   if(screen==='lobby'&&motion.still())lobby($('arcStage'),engine,actors,game,0);
   if(motion.still())paintIdle?.();
   if(screen==='result')curtain($('bow'),actors,state.won,3.8);
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true);});
 for(const el of root.querySelectorAll('[data-arcade]'))el.onclick=open;
 return {back,close};
}
