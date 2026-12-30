import H from './harbor.cjs';
import G from './tidepack.cjs';
import {players} from './players.js';
import {relic} from './relics.js';
import {mechanical} from './foley.js';
import {harborRenderer,prepareHarborArt} from './harbor-paint.js';

const bindings = {
  KeyW:4, ArrowUp:4, KeyS:8, ArrowDown:8, KeyA:1, ArrowLeft:1, KeyD:2, ArrowRight:2,
  KeyJ:16, KeyK:32, Space:64, KeyL:128
};
const format=n=>String(n).padStart(2,'0');
const sets=G.sets.map((set,i)=>set[2]+'，'+H.setExtras[i]);
const btn=(id,v,cl='')=>'<button type="button" class="'+cl+'" data-port="'+id+'">'+v+'</button>';
const names=['连斩','战技','闪避','终式'];
const hot=['J','K','空格','L'];
const icons=[
 'M5 24 22 7l6-3-2 7-16 16m-6-9 10 10m-8-1-3 3',
 'M3 22C16 19 23 11 26 4c1 15-11 26-21 22M4 14 13 5m-3-1 4 1-1 5',
 'M3 16h9M7 10h10M4 22h10m3-15 10 9-10 9',
 'M16 2l4 10 10 4-10 4-4 10-4-10-10-4 10-4z'
];
const controls=names.map((n,i)=>'<button data-hold="'+(16<<i)+'" type="button">'+
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+icons[i]+'"/></svg><b>'+n+'</b><small>'+hot[i]+'</small></button>').join('');
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
function set(el,text){if(el.textContent!==text)el.textContent=text;}
function charge(el,amount){
  const value='scaleX('+Math.max(0,Math.min(1,amount))+')';
  if(el.style.transform!==value)el.style.transform=value;
}
// Keep the white edge still for the impact, then ease it into the live bar.
function lifeBar(holder){
  const live=holder.querySelector('i i'),trail=holder.querySelector('.portTrail');
  let from=1,to=1,at=0;
  return (amount,now,reduced)=>{
    const progress=Math.min(1,Math.max(0,(now-at-8)/25));
    const edge=to+(from-to)*(1-progress)**3;
    if(amount!==to){from=edge;to=amount;at=now;}
    if(reduced||amount>=edge)from=to;
    charge(live,amount);charge(trail,from===to?to:edge);
  };
}
const startDepth=p=>Math.min(H.maxDepth,1+(p.harbor||0));
export function openHarbor({arena,id,name,pack,focus,scenes,getPortrait,exit,submit}) {
  const abort=new AbortController();
  const on=(target,event,fn,capture=false)=>target.addEventListener(event,fn,{signal:abort.signal,capture});
  const $=selector=>arena.querySelector(selector);
  const highest=startDepth(pack);
  const build=G.build(pack,id,true);
  let depth=highest,actor,portrait,art,draw,s,ui,raf=0,t0=0,bank=0,mode='loading',ending=0,stageTick=0;
  let slot=0,tape=[],mask=0,held=0,tapped=0,finger,stick=0,fx=[],muted=reduce.matches;
  const touches=new Map();
  const airborne=new Set();
  arena.classList.add('portOpen');
  arena.classList.toggle('portReduced',muted);
  arena.setAttribute('role','dialog');
  arena.setAttribute('aria-label','沉钟遗港');
  arena.innerHTML='<div class="portMsg">正在装载战场… '+btn('exit','返回远征')+'</div>';
  function reset(){
    held=tapped=stick=0;touches.clear();finger=null;
    if(ui)ui.stick.style.transform='';
  }
  function dispose(){
    mode='closed';cancelAnimationFrame(raf);abort.abort();reset();actor?.release();
    arena.classList.remove('portOpen','portReduced');arena.removeAttribute('role');arena.removeAttribute('aria-label');
  }
  function briefing(){
    cancelAnimationFrame(raf);reset();mode='brief';ui=draw=null;
    const triggers=build.set.flatMap((n,i)=>n>=2?[G.sets[i][0]+' '+n+' 件 · '+(n>=4?sets[i]:G.sets[i][1])]:[]);
    const focusRow=G.gear.map(([v],i)=>btn('loot'+i,relic({t:i,s:i%3},i===0?-42:0)+'<span>'+v+'</span>')).join('');
    arena.innerHTML=`<section class="portBrief">
      <div class="portStory">
        <div class="portSup">深潮远征　 /　 手动副本</div>
        <h2>沉钟遗港</h2>
        <div class="portCast"><canvas></canvas><span></span><small>${actor?'全身出战':'浮灵出战'}</small></div>
        <div class="portStats">${['攻击','防御','生命'].map((label,i)=>'<span>'+label+'<b>'+build.a[i]+'</b></span>').join('')}</div>
        <div class="portTraits">${triggers.join('　/　')||'同套装备穿戴 2 件、4 件时激活特效'}</div>
      </div>
      <div class="portPlan">
        <div class="portLevel">${btn('prev','‹')}<div><b></b><small></small></div>${btn('next','›')}</div>
        <div class="portAim"><b>定向掉落</b><small>三选一，首件锁定部位 +${G.peak(pack)}</small></div>
        <div class="portItems">${focusRow}</div>
        <p class="portGuide">100 秒攻破三道防线。先解决远程哨兵，再打碎守港人的护甲，趁虚弱放终式。</p>
        <div class="portKeys"><div><span><b>WASD / 摇杆</b> 走位</span><span><b>J</b> 按住连斩</span><span><b>K</b> 战技</span><span><b>L</b> 终式</span></div><b>空格</b> 闪避。红区变金时闪避，可重置战技并短时增伤。</div>
        <div class="portActions">${btn('exit','返回配装')}${btn('begin','进入遗港','launch')}</div>
      </div></section>`;
    $('.portCast span').textContent=name;
    const preview=H.create(build,1);
    preview.room=2;preview.hero.x=260;preview.hero.inv=0;
    preview.actors=[{...preview.actors[0],kind:2,x:732,y:114,max:1000,hp:1000}];
    const paint=harborRenderer($('.portCast canvas'),art,actor,portrait);
    let last=-100;
    function idle(now) {
      if(mode!=='brief')return;
      if(now-last>39){last=now;preview.tick=preview.elapsed=muted?0:now*.06;paint(preview,[],muted);}
      if(!muted)raf=requestAnimationFrame(idle);
    }
    refresh();raf=requestAnimationFrame(idle);$('[data-port=begin]').focus({preventScroll:true});
  }
  function refresh(){
    set($('.portLevel b'),'难度 '+format(depth)+'　/　'+H.maxDepth);
    set($('.portLevel small'),(depth>(pack.harbor||0)?'首通 ':'复战 ')+(10+depth*2+(depth>(pack.harbor||0)?10:0))+' 晶砂'+' · '+H.threats(depth));
    $('[data-port=prev]').disabled=depth<=1;
    $('[data-port=next]').disabled=depth>=highest;
    arena.querySelectorAll('.portItems button').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===focus)));
  }
  function start(){
    cancelAnimationFrame(raf);reset();mode='play';s=H.create(build,depth);
    // Unlock audio on the launch gesture, before the combat clock starts.
    mechanical('lock');
    bank=ending=mask=stageTick=slot=0;tape=[];fx=[];airborne.clear();
    arena.innerHTML=`<section class="portGame">
      <div class="portHead">
        <div class="portVitals"><div><b></b><strong></strong></div><i><em class="portTrail"></em><i></i></i><i><i></i></i></div>
        <div class="portClock"><b></b><span></span></div>
        ${btn('pause','Ⅱ　暂停')}
      </div>
      <div class="portLand">
        <canvas></canvas>
        <div class="portBoss" hidden><span></span><i><em class="portTrail"></em><i></i></i><i><i></i></i></div>
        <div class="portHits"></div>
        <div class="portSignal"></div>
      </div>
      <div class="portPad">
        <div class="portStick" aria-label="移动摇杆"><i></i></div>
        <div class="portHelp"></div>
        <div class="portKeysLive">${controls}</div>
      </div>
      <div class="portCurtain" hidden></div>
    </section>`;
    ui={stick:$('.portStick i'),health:$('.portVitals strong'),life:lifeBar($('.portVitals')),energy:$('.portVitals>i:last-child i'),
      room:$('.portClock b'),clock:$('.portClock span'),boss:$('.portBoss'),title:$('.portBoss span'),
      bossLife:lifeBar($('.portBoss')),armor:$('.portBoss>i:last-child i'),hits:$('.portHits'),combo:0,note:$('.portSignal'),hint:$('.portHelp'),
      buttons:arena.querySelectorAll('[data-hold]'),curtain:$('.portCurtain')};
    $('.portVitals b').textContent=name;
    draw=harborRenderer($('.portLand canvas'),art,actor,portrait);
    resume();
  }
  function display(){
    const h=s.hero,now=s.tick+ending+bank;
    set(ui.room,format(s.room+1)+'　'+H.rooms[s.room]);
    set(ui.clock,Math.ceil((H.limit-s.tick)/60)+' s');
    set(ui.health,h.hp+' / '+h.max);
    ui.life(h.hp/h.max,now,muted);charge(ui.energy,h.energy/100);
    const boss=s.actors.find(a=>a.kind===2);
    if(boss){
      ui.boss.hidden=false;
      set(ui.title,(!boss.hp?'守港人 · 击破':boss.broken?'破甲 · 伤害 +65%':(s.depth>=21||boss.hp<=boss.max*.5)?'守港人 · 狂暴':'沉钟守港人')+'　'+boss.hp+' / '+boss.max);
      ui.bossLife(boss.hp/boss.max,now,muted);
      ui.boss.classList.toggle('portBroken',!!(boss.hp&&boss.broken));
      charge(ui.armor,!boss.hp?0:boss.broken?boss.broken/170:boss.guard/boss.armor);
    }
    if(s.combo!==ui.combo){
      ui.combo=s.combo;
      set(ui.hits,s.combo>=2?s.combo+' 连击':'');
      ui.hits.dataset.rank=s.combo>=50?3:s.combo>=25?2:s.combo>=10?1:0;
      if(s.combo>=2&&!muted){
        ui.pop?.cancel();
        ui.pop=ui.hits.animate([{transform:'scale(1.2) rotate(-3deg)'},{transform:'scale(.96)',offset:.64},{transform:'none'}],
          {duration:200,easing:'ease-out'});
      }
    }
    const note=s.wait?'战区肃清':s.rush?'极限闪避　伤害 +40%':h.shield?'月湾护盾':
      s.tick-stageTick<115&&s.room===1?'优先攻击两侧哨兵':s.room===0&&s.tick<220?'靠近目标，按住连斩':h.energy>=100?'终式就绪':'';
    set(ui.note,note);
    set(ui.hint,h.energy>=100?'终式已就绪 · 按 L 释放':s.room===1?'闪开红色光束，接近哨兵':s.room===2?'连斩破甲，虚弱时释放终式':'WASD 或方向键移动 · 按住 J 连斩');
    ui.buttons.forEach((el,i)=>{
      const cooldown=i===1?h.skillCD:i===2?h.dashCD:0;
      const text=cooldown?(cooldown/60).toFixed(1)+'s':i===3&&h.energy<100?h.energy+'%':hot[i];
      if(el.lastChild.textContent!==text)el.lastChild.textContent=text;
      el.classList.toggle('portCooling',!!cooldown);
      if(cooldown)el.style.setProperty('--cooling',cooldown/(i===1?228:64));
      el.classList.toggle('portReady',i===3&&h.energy>=100);
      el.classList.toggle('portHeld',!!(mask&(16<<i)));
    });
    draw(s,fx,muted,ending,bank);
  }
  function tick(){
    let next=held|stick|tapped;tapped=0;
    for(const v of touches.values())next|=v;
    if(next!==mask){tape.push(s.tick,next);mask=next;}
    const old=s.room;
    H.step(s,mask);
    if(s.room!==old){stageTick=s.tick;fx=[];airborne.clear();mechanical('guide');}
    // Sample every simulation step so skipped display frames never miss a landing
    // or extrapolate a dash through the edge of the quay.
    if(!muted){
      for(const a of s.actors){
        if(a.air)airborne.add(a);
        else if(airborne.delete(a)&&a.hp)fx.push({type:'落地',x:a.x,y:a.y,tick:s.tick});
      }
      const h=s.hero;
      if(h.dash&&h.dash%3===0&&!s.freeze)fx.push({type:'残影',x:h.x,y:h.y,face:h.face,dx:h.dx,dy:h.dy,tick:s.tick});
    }
    let sound='';
    for(const e of s.events){
      fx.push({...e,slot:slot++,direction:Math.sign(e.x-s.hero.x)||s.hero.face});
      if(e.type==='破甲'||e.type==='终式')sound='crash';
      else if(e.type==='极限闪避')sound='spark';
      else if(e.type==='闪身')sound='evade';
      else if(e.type==='受击')sound='feed';
      else if(e.type==='预警')sound='warn';
      else if(e.tier&&!sound)sound=e.tier>1?'cleave':'cut';
    }
    if(sound)mechanical(sound);
    while(fx.length&&s.tick-fx[0].tick>=42)fx.shift();
    if(s.phase!=='play'){
      mode='finish';reset();
      mechanical(s.phase==='won'?'rise':'shatter');
    }
  }
  function frame(now){
    bank+=Math.min(125,Math.max(0,now-t0))*60/1000;t0=now;
    while(bank>=1&&mode==='play'){tick();bank--;}
    if(mode==='finish'){ending+=Math.max(0,Math.floor(bank));bank%=1;}
    display();
    if(mode==='finish'&&(ending>=56||muted)){end();return;}
    if(mode==='play'||mode==='finish')raf=requestAnimationFrame(frame);
  }
  function end(){
    mode='result';
    if(s.phase==='won'){
      mode='saving';panel('战区肃清','正在核对战果…','');
      submit({depth,focus,tape});
    }else{
      const fail=s.hero.hp?'时间耗尽':'撤离遗港';
      const hint=['靠近敌人再连斩，第三段挑空后用战技追击。','哨兵留在远处，沿纵深避开光束，优先解决它们。','金色预警时使用闪避。破甲后再用终式。'][s.room];
      panel(fail,H.rooms[s.room]+' · 击破 '+s.score.kills+' · 最高 '+s.score.best+' 连击<br>'+hint,
        btn('plan','重选难度')+btn('exit','调整装备')+btn('begin','再战','launch'));
    }
  }
  function panel(title,detail,actions){
    ui.curtain.hidden=false;
    ui.curtain.innerHTML='<div class="portMsg"><h2>'+title+'</h2><p>'+detail+'</p>'+actions+'</div>';
    ui.curtain.querySelector('button')?.focus({preventScroll:true});
  }
  function pause(){
    if(mode!=='play')return;
    cancelAnimationFrame(raf);reset();mode='pause';
    panel('暂停中','退出本局不会消耗装备或晶砂。',btn('resume','继续','launch')+
      btn('motion',muted?'开启震动特效':'减少动态效果')+btn('exit','退出本局'));
  }
  function resume(){
    mode='play';ui.curtain.hidden=true;ui.curtain.replaceChildren();
    t0=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
  }
  function back(){
    if(mode==='play')pause();
    else if(mode==='pause')resume();
    else if(mode!=='saving'&&mode!=='finish')exit();
    return true;
  }
  function motion(reduced){
    muted=reduced;arena.classList.toggle('portReduced',muted);
    airborne.clear();
    ui?.pop?.cancel();
    if(mode==='brief')briefing();
    if(mode==='pause'){
      set($('[data-port=motion]'),muted?'开启震动特效':'减少动态效果');
      display();
    }
  }
  on(reduce,'change',e=>motion(e.matches));
  on(arena,'click',e=>{
    const op=e.target.closest('[data-port]')?.dataset.port;if(!op)return;
    if(op==='exit')exit();
    else if(op==='begin')start();
    else if(op==='plan')briefing();
    else if(op==='pause')pause();
    else if(op==='resume')resume();
    else if(op==='motion')motion(!muted);
    else if(op==='retry')end();
    else if(mode==='brief'){
      if(op.startsWith('loot'))focus=Number(op.slice(4));
      else depth=Math.min(highest,Math.max(1,depth+(op==='next'?1:-1)));
      refresh();mechanical('lock');
    }
  });
  on(window,'keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if(e.key==='Escape'||(e.code==='KeyP'&&['play','pause'].includes(mode))){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)back();return;
    }
    const flag=bindings[e.code];if(!flag||mode!=='play')return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat){held|=flag;tapped|=flag;}
  },true);
  on(window,'keyup',e=>{held&=~(bindings[e.code]||0);},true);
  function steer(e){
    const r=ui.stick.parentElement.getBoundingClientRect();
    let x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
    const len=Math.hypot(x,y);
    if(len>.33){x*=.33/len;y*=.33/len;}
    ui.stick.style.transform='translate('+x*r.width+'px,'+y*r.height+'px)';
    stick=(x<-.106?1:x>.106?2:0)|(y<-.106?4:y>.106?8:0);
  }
  on(arena,'pointerdown',e=>{
    if(mode!=='play'||e.button!==0)return;
    const el=e.target.closest('[data-hold],.portStick');if(!el)return;
    e.preventDefault();el.setPointerCapture(e.pointerId);
    if(el.dataset.hold){
      const flag=Number(el.dataset.hold);
      touches.set(e.pointerId,flag);tapped|=flag;
    }else if(finger==null){finger=e.pointerId;steer(e);}
  });
  on(arena,'pointermove',e=>{if(e.pointerId===finger)steer(e);});
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    on(arena,type,e=>{
      touches.delete(e.pointerId);
      if(e.pointerId===finger){stick=0;finger=null;ui.stick.style.transform='';}
    });
  }
  on(window,'blur',pause);
  on(document,'visibilitychange',()=>{if(document.hidden)pause();});
  on(window,'resize',()=>{
    if(mode==='pause')display();
    if(mode==='brief'&&muted)briefing();
  });
  async function load(){
    const api=await players(scenes);
    if(mode==='closed')return;
    const harbor=await api.harborArt();
    if(abort.signal.aborted)return;
    if(api.roster.some(a=>a.id===id)){
      const art=await api.load(id);
      if(abort.signal.aborted){art.release();return;}
      actor=art;
    }else{
      const src=await getPortrait(id);
      if(src){portrait=new Image();portrait.src=src;await portrait.decode();}
    }
    if(abort.signal.aborted)return;
    art=prepareHarborArt(harbor,actor,portrait);
    briefing();
  }
  load().catch(e=>{
    if(abort.signal.aborted)return;
    console.error('Harbor',e);
    arena.innerHTML='<div class="portMsg">无法加载战场资源。'+btn('exit','返回远征')+'</div>';
  });
  return {dispose,back,failed(){
    mode='result';
    panel('未完成结算','保留了本次战斗记录，可以再次尝试。',btn('retry','重试结算','launch')+btn('exit','返回远征'));
  }};
}
