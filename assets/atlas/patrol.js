import G from './tidepack.cjs';
import P from './patrol.cjs';
import {mechanical} from './foley.js';
import {renderer,icon} from './patrol-paint.js';
import {spirit} from './patrol-motion.js';
import {practiceRoom} from './patrol-practice.js';

const trim=P.compact;
const b=(op,str,n='',cl='',off=false)=>'<button type="button" class="'+cl+'" data-pt="'+op+'" data-n="'+n+'" '+(off?'disabled':'')+'>'+str+'</button>';
const put=(el,v)=>{if(el.textContent!==String(v))el.textContent=v;};
const safe=str=>String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const attr=(w)=>'<em style="color:'+P.colors[w.element]+'">'+P.types[w.element]+'</em>';
const label=w=>attr(w)+' '+P.arms[w.k].name+' +'+w.plus;
const card=(op,w,active=false,extra='')=>b(op,icon(w)+'<i>+'+w.plus+'</i>'+extra,w.id,'ptCard'+(active?' ptFocus':'')+(w.plus>=3?' ptAwake':'')).replace('<button','<button aria-label="'+P.types[w.element]+P.arms[w.k].name+' +'+w.plus+' '+G.grades[w.q]+'" style="--ptgem:'+P.gems[w.q]+'"');
const num=(n,k=1)=>Number(n.toFixed(k));
// Apply the delayed layer only to losses. Healing and a fresh encounter snap.
function health(front,back,ratio){
  const value=Math.max(0,Math.min(1,ratio));
  if(value===back.lastRatio)return;
  back.classList.toggle('ptLoss',value<back.lastRatio);
  front.style.transform=back.style.transform='scaleX('+value+')';
  back.lastRatio=value;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const key='black-shores.patrol.preferences';
const keys=['arrowleft','arrowright','arrowup','arrowdown','w','a','s','d'];
const clock=1/60;
const describe=(p,i)=>P.open(p,i)?(P.cleared(p,i)?'已击破':'可进入'):['','击败锚爪将','击败锚爪将','击破落霞浦和白帆汀','击败雾巡使'][i];

export function openPatrol({pane,api,id,name,engine,exit}){
  const abort=new AbortController(),on=(el,ev,fn,cap=false)=>el.addEventListener(ev,fn,{signal:abort.signal,capture:cap});
  const $=q=>pane.querySelector(q),held=new Set();
  let actor,portrait,art,s,pack,at,tape,edits=0,t0=0,bank=0,freeze=0,frame=0,closed=false;
  let stage='load',mode='',finger,x0=0,y0=0,pad=0,focus=0,inspect=0,materials=[],dash=false;
  let practice=null,lastStop=-60,nextDoor=-1;
  let ui,stored=false,working=false,cutscene=0,toastUntil=0,last='',lastHint='',lastGear='',resultStats=null;
  let reduceFX=false,shake=.58;
  try{const opt=JSON.parse(localStorage.getItem(key));if(opt){reduceFX=!!opt.quiet;shake=Math.min(1,Math.max(0,+opt.shake||0));}}catch{}
  let quiet=reduceFX||reduced.matches;
  const prefer=()=>{try{localStorage.setItem(key,JSON.stringify({quiet:reduceFX,shake}));}catch{}};
  function motionPreference(){
    quiet=reduceFX||reduced.matches;
    if(!ui)return;
    ui.root.classList.toggle('ptQuiet',quiet);
    if(quiet)freeze=0;
    if(mode==='pause'){
      const option=ui.panel.querySelector('input[type=checkbox]');
      option.checked=quiet;option.disabled=reduced.matches;
    }
    if(mode==='practice')show('practice');
  }
  on(reduced,'change',motionPreference);
  pane.dataset.screen='patrol';
  pane.innerHTML='<div class="arcMessage">正在靠岸…</div>';
  function resetInput(){
    held.clear();pad=0;finger=null;dash=false;nextDoor=-1;
    if(ui){ui.stick.classList.remove('dragging');ui.dot.style.transform='';ui.stick.style.left=ui.stick.style.top='';}
  }
  function dispose(){
    closed=true;abort.abort();cancelAnimationFrame(frame);practice?.close();actor?.release();resetInput();
    art=null;ui=null;s=null;
  }
  function leave(){if(!closed){dispose();exit();}}
  function fail(message){
    if(closed)return;
    cancelAnimationFrame(frame);stage='fault';working=false;resetInput();
    pane.innerHTML='<div class="arcMessage"><h2>巡潮行</h2><p>'+safe(message)+'</p>'+b('leave','返回终端')+'</div>';
  }
  function mount(){
    pane.innerHTML=`<section id="pt" aria-label="巡潮行">
      <canvas class="ptWorld" aria-label="移动接敌，武器自动攻击"></canvas><canvas class="ptText" aria-hidden="true"></canvas>
      <div class="ptHead">
        ${b('pause','<svg viewBox="0 0 24 24"><path d="M7 4v16M17 4v16" fill="none" stroke="currentColor" stroke-width="5"/></svg>','','ptPause').replace('<button','<button aria-label="暂停"')}
        ${b('stats','<strong></strong><small></small><span class="ptHp"><b aria-hidden="true"></b><i></i></span><span class="ptCharge"><i></i></span>','','ptHero')}
        ${b('map','<span></span><canvas width="164" height="48"></canvas>','','ptMini').replace('<button','<button aria-label="打开航路图"')}
      </div>
      <div class="ptSignals">
        <div class="ptBoss" hidden><b></b><span><b aria-hidden="true"></b><i></i></span></div>
        <div class="ptNotice" aria-live="polite" hidden></div>
      </div>
      <div class="ptStick"><i></i></div>
      <button type="button" class="ptEvade" aria-label="闪身" title="闪身 · Shift 或 J">
        <svg viewBox="0 0 36 30" aria-hidden="true"><path d="M4 12h10L9 20h7L6 28l8-5h6L32 7l-13 4 6-9z"/></svg>
        <b>闪身</b><small></small>
      </button>
      <div class="ptHint"></div>
      <div class="ptFoot"><section></section>${b('bag','<svg viewBox="0 0 28 25"><path d="M8 9V6Q8 2 14 2Q20 2 20 6V9M4 9H24L26 21L23 23H5L2 21ZM4 14H24M12 12H16V17H12Z" fill="none" stroke="currentColor" stroke-width="2"/></svg>武器','','ptBag')}</div>
      <div class="ptShade" hidden><section class="ptPanel" role="dialog" aria-modal="true"></section></div>
    </section>`;
    ui={root:$('#pt'),world:$('.ptWorld'),labels:$('.ptText'),map:$('.ptMini canvas'),where:$('.ptMini span'),footer:$('.ptFoot section'),
      hero:$('.ptHero strong'),sub:$('.ptHero small'),life:$('.ptHp i'),lifeGhost:$('.ptHp b'),charge:$('.ptCharge i'),chargeBar:$('.ptCharge'),hint:$('.ptHint'),
      boss:$('.ptBoss'),bossName:$('.ptBoss b'),bossHP:$('.ptBoss i'),bossGhost:$('.ptBoss span b'),toast:$('.ptNotice'),stick:$('.ptStick'),
      dot:$('.ptStick i'),shade:$('.ptShade'),panel:$('.ptPanel'),evade:$('.ptEvade'),cool:$('.ptEvade b'),hotkey:$('.ptEvade small')};
    ui.root.classList.toggle('ptQuiet',quiet);
    put(ui.hotkey,matchMedia('(pointer:coarse)').matches?'点按':'Shift');
    on(ui.evade,'pointerdown',e=>{
      if(e.button===0&&stage==='field'&&!mode&&!working&&!s.hero.evadeCd){
        e.preventDefault();dash=true;
      }
    });
    on(ui.evade,'click',e=>{if(!e.detail&&!s.hero.evadeCd)dash=true;});
    art=renderer(ui.world,ui.labels,ui.map,actor,portrait);
    on(ui.world,'pointerdown',e=>{
      if(mode||working||stage!=='field'||finger!=null||e.button!==0)return;
      e.preventDefault();finger=e.pointerId;ui.world.setPointerCapture(finger);
      const box=ui.world.getBoundingClientRect();x0=e.clientX;y0=e.clientY;
      ui.stick.style.left=(x0-box.x)+'px';ui.stick.style.top=(y0-box.y)+'px';ui.stick.classList.add('dragging');
    });
    on(ui.world,'pointermove',e=>{
      if(finger!==e.pointerId)return;
      const x=e.clientX-x0,y=e.clientY-y0,len=Math.hypot(x,y);
      const r=Math.min(1,31/(len||1));pad=len<7?0:P.heading(x,y);
      ui.dot.style.transform='translate('+Math.round(x*r)+'px,'+Math.round(y*r)+'px)';
    });
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])on(ui.world,ev,e=>{
      if(finger===e.pointerId){
        pad=0;finger=null;ui.stick.classList.remove('dragging');
        ui.dot.style.transform='';ui.stick.style.left=ui.stick.style.top='';
      }
    });
  }
  async function init(){
    try{
      let data=await api.garden('read');if(closed)return;
      pack=G.read(data,id);
      if(!pack.patrol){
        data=await api.garden('tune',id,{op:'patrol',rev:pack.rev,tape:[],dest:-1,at:Date.now()});
        if(data.error)throw Error(data.error);
        pack=G.read(data,id);
      }
      if(closed)return;
      if(engine.roster.some(a=>a.id===id)){
        const loaded=await engine.load(id);
        if(closed){loaded.release();return;}
        actor=loaded;
      }else{
        portrait=await spirit(api,id);
      }
      if(closed)return;
      mount();spawn();
    }catch(err){fail('无法载入巡潮记录。'+err.message);}
  }
  function say(msg,ms=1800){
    ui.toast.textContent=msg;ui.toast.hidden=false;toastUntil=performance.now()+ms;
  }
  function spawn(){
    at=Date.now();s=P.create(G.patrolBuild(pack,id),pack.patrol,true,at);
    stage='field';tape=[];edits=0;stored=false;working=false;
    resetInput();art.reset();art.size(s);
    ui.lifeGhost.lastRatio=ui.bossGhost.lastRatio=undefined;
    lastGear=last=lastHint='';focus=0;inspect=s.p.kit[0];materials=[];resultStats=null;
    cutscene=freeze=0;lastStop=-60;ui.toast.hidden=true;
    resume();paint(0);
  }
  function paint(dt){
    art.paint(s,dt,quiet,shake,Math.min(1,bank/clock),cutscene);
    const p=s.p,h=s.hero,zone=P.zones[p.area],hp=Math.ceil(h.hp),life=s.stats.life;
    const boss=s.enemies.at(-1);
    const danger=s.local.reduce((best,a)=>P.danger(a)&&a.wind>=h.dash&&(!best||a.wind<best.wind)?a:best,null);
    const perfect=danger&&danger.wind<=P.parryWindow;
    const loss=danger?s.local.reduce((n,a)=>n+(a.hp&&a.wind===danger.wind?P.incoming(s.stats,a.power):0),0):0;
    const rooms=P.floor(s),room=rooms[s.room];
    put(ui.where,zone.name+' · '+room.name);
    const lethal=loss>=hp&&hp>0;
    const cold=h.evadeCd>0;
    put(ui.cool,cold?(Math.ceil(h.evadeCd/6)/10).toFixed(1):'闪身');
    ui.evade.disabled=cold||!!s.end;
    ui.evade.classList.toggle('ptReady',!!perfect&&!cold&&!s.end);
    ui.evade.classList.toggle('ptWarn',!!danger&&!perfect&&!cold&&!s.end);
    ui.evade.style.setProperty('--charge',Math.round(100*(1-h.evadeCd/P.evadeCooldown))+'%');
    const stamp=p.kit.map(id=>id+'-'+P.find(p,id).plus).join(',')+'-'+p.bag.length;
    if(lastGear!==stamp){
      lastGear=stamp;
      let slots=p.kit.map((id,i)=>card('slot',P.find(p,id),false).replace('data-n="'+id+'"','data-n="'+i+'"')).join('');
      for(let j=p.kit.length;j<6;j++)slots+=b('locked','<svg viewBox="0 0 20 24"><path d="M5 10V7A5 5 0 0 1 15 7V10M3 10H17V21H3ZM10 14V17" stroke="currentColor" stroke-width="2" fill="none"/></svg>',j,'ptCard ptLocked').replace('<button','<button aria-label="未解锁的槽位 '+(j+1)+'"');
      ui.footer.innerHTML=slots+'<div class="ptBeat" aria-hidden="true"><i></i></div>';
      ui.beat=ui.footer.querySelector('.ptBeat i');
      ui.slots=ui.footer.querySelectorAll('[data-pt=slot]');ui.swing=null;
      $('.ptBag').classList.toggle('new',p.bag.length>p.kit.length);
    }
    // Match the actual locked weapons, including a swap during a shared swing.
    const lead=s.end?null:s.active[0];
    if(ui.swing!==lead){
      ui.swing=lead;
      ui.slots.forEach((node,i)=>node.classList.toggle('ptFocus',!!lead&&s.active.some(m=>m.id===p.kit[i])));
    }
    put(ui.hero,name+' · '+trim(s.stats.atk)+' 攻');
    put(ui.sub,trim(hp)+' / '+trim(life)+'　'+(h.charge>=100?'回潮就绪':'回潮 '+Math.floor(h.charge)+'%'));
    health(ui.life,ui.lifeGhost,hp/life);
    ui.charge.style.transform='scaleX('+h.charge/100+')';
    ui.chargeBar.classList.toggle('ptFull',h.charge>=100);
    ui.root.classList.toggle('chargeReady',h.charge>=100);
    ui.beat.style.transform='scaleX('+Math.max(0,1-s.cd/s.period)+')';
    ui.boss.hidden=s.room!==6||!boss.hp;
    if(!ui.boss.hidden){
      put(ui.bossName,zone.boss+(boss.enraged?' · 狂暴':'')+'　'+(P.shielded(s,boss)?'剩余守卫 '+P.left(s):'弱'+P.types[zone.weak]+'　'+trim(boss.hp)+' / '+trim(boss.life)));
      ui.boss.classList.toggle('enraged',boss.enraged);
      health(ui.bossHP,ui.bossGhost,boss.hp/boss.life);
    }else ui.bossGhost.lastRatio=undefined;
    if(performance.now()>toastUntil)ui.toast.hidden=true;
    const bossGoal=Math.abs(boss.x-h.x)<50?'击败 '+zone.boss:boss.x<h.x?'← 击败 '+zone.boss:'击败 '+zone.boss+' →';
    const left=P.left(s),remaining=P.remaining(s,s.room);
    const exit=P.doors(s).find(d=>d.to===(s.room<2?s.room+1:6));
    const route=s.room===6?boss.hp?bossGoal:'首领刷新中 · 航路图可换岛':
      s.room<3&&remaining&&left?'房内守卫 '+remaining+'　·　清敌开门':
      exit&&!exit.locked?exit.arrow+' 前往'+rooms[exit.to].name+'　·　岔路可采晶':
      s.room<3?'主路剩余 '+left+' 名守卫 · 查看航路图':'支路 · 怪物掉攻击，晶体加属性';
    const hint=danger?(perfect&&!cold?'现在闪身！':cold?'锁定中 · 闪身冷却':'已锁定 · 白环亮起时闪身')+' · '+(lethal?'致命 ':'')+'−'+trim(loss):
      !h.started?(matchMedia('(pointer:coarse)').matches?'拖动走位 · 靠近自动攻击':'WASD 走位 · 自动攻击 · Shift 闪身'):
      nextDoor>=0?'正在前往'+rooms[nextDoor].name+' · 移动可取消':
      h.charge>=100&&h.walking?'松开方向，释放回潮':route;
    if(hint!==lastHint){put(ui.hint,hint);lastHint=hint;}
    ui.hint.classList.toggle('charged',h.charge>=100||!!perfect);
    ui.hint.classList.toggle('lethal',lethal);
  }
  function event(e){
    art.event(e,quiet);
    if(e.kind==='room'){
      nextDoor=-1;ui.toast.hidden=true;mechanical('guide');
    }else if(e.kind==='found'){
      const w=P.find(s.p,e.id);
      say('获得 '+G.grades[w.q]+' · '+P.types[w.element]+'系'+P.arms[w.k].name+' +'+w.plus,2100);
      mechanical('rise');
    }else if(e.kind==='full')say('武器库已满，本次掉落转为晶砂');
    else if(e.kind==='phase')say('半血 · '+e.move,1300);
    else if(e.kind==='unlock')say('主路已清，关隘的首领门已开',1500);
    else if(e.kind==='warn')mechanical('warn');
    else if(e.kind==='evade')mechanical('evade');
    else if(e.kind==='slip')mechanical('evade');
    else if(e.kind==='counter'){if(!quiet)freeze=Math.max(freeze,.072);mechanical('rise');}
    else if(e.kind==='break'){if(!quiet)freeze=Math.max(freeze,e.boss?.10:.044);mechanical(e.boss?'crash':'shatter');}
    else if(e.kind==='hurt'){if(!quiet)freeze=Math.max(freeze,.045);mechanical('cleave');}
    else if(e.kind==='recall')mechanical('evade');
    else if(e.kind==='hit'){
      if(!quiet&&(e.k===2||e.crit)&&s.tick-lastStop>=18){
        freeze=Math.max(freeze,e.k===2?.041:.024);lastStop=s.tick;
      }
      if(s.tick!==last){
        const k=s.active[0]?.k??e.k;
        mechanical(e.counter?'cleave':['cut','pierce','slam','cut','cleave','spin','slam','cut','cleave','spin','slam','pierce'][k]||'cut');
        last=s.tick;
      }
    }
  }
  const axis=(a,c)=>Number(held.has(a)||held.has(c));
  function frameStep(t){
    if(closed||mode||stage!=='field')return;
    const dt=Math.max(0,Math.min(.09,(t-t0)/1000));t0=t;
    const manual=pad||P.heading(axis('d','arrowright')-axis('a','arrowleft'),axis('s','arrowdown')-axis('w','arrowup'));
    if(manual)nextDoor=-1;
    if(!s.end){
      bank+=Math.max(0,dt-freeze);freeze=Math.max(0,freeze-dt);
      while(bank>=clock){
        bank-=clock;
        const input=manual||(nextDoor>=0?P.towardDoor(s,nextDoor):0);
        if(!s.hero.started&&!input&&!dash&&!s.p.until[s.p.area].some(v=>v>s.p.clock))continue;
        const op=input+(dash?P.evadeCode:0);
        dash=false;
        if(op===input&&tape.length&&tape[tape.length-2]===input)tape[tape.length-1]++;
        else tape.push(op,1);
        P.step(s,op);
        for(const e of s.events)event(e);
        s.events.length=0;
        if(s.end||s.tick===P.limit||freeze>0){bank=0;break;}
      }
    }else cutscene+=dt;
    paint(dt);
    if(s.end&&cutscene>1.40){bankResult();return;}
    if(!s.end){
      if(s.tick>=P.limit||edits>=500){checkpoint();return;}
    }
    frame=requestAnimationFrame(frameStep);
  }
  function resume(){
    cancelAnimationFrame(frame);resetInput();mode='';ui.shade.hidden=true;
    for(const child of ui.shade.parentElement.children)if(child!==ui.shade)child.inert=false;
    ui.panel.replaceChildren();t0=performance.now();bank=0;
    frame=requestAnimationFrame(frameStep);
  }
  function checkpoint(){
    if(working||!tape.length||stage!=='field'||s.end)return;
    const paused=document.hidden||mode==='pause';
    commit(-2,{},()=>{
      spawn();
      if(paused||document.hidden)show('pause');
      say('已保存当前位置');
    });
  }
  async function commit(dest,extra,done){
    if(working||closed)return;
    const from=stage;
    working=true;resetInput();cancelAnimationFrame(frame);
    ui.panel.inert=true;ui.panel.setAttribute('aria-busy','true');
    try{
      const data=await api.garden('tune',id,{op:'patrol',at,rev:pack.rev,tape:tape.slice(),dest,...extra});
      if(closed)return;
      if(!data||data.error)throw Error(data?.error||'暂时无法写入');
      pack=G.read(data,id);stored=true;tape=[];at=Date.now();
      ui.panel.inert=false;ui.panel.removeAttribute('aria-busy');working=false;
      done(data);
    }catch(err){
      if(closed)return;
      working=false;ui.panel.inert=false;
      stage=from;
      fail('存档未确认，请重新进入核对。'+err.message);
    }
  }
  function bankResult(){
    if(working||stage!=='field')return;
    stage='result';
    commit(-1,{},()=>{
      resultStats={won:s.end==='clear',first:s.first,count:s.earned.slice(),dust:s.dust,time:s.tick/60};
      mechanical(resultStats.won?'rise':'shatter');show('result');
    });
  }
  function back(){
    if(working)return;
    if(mode==='practice'){show('bag');return;}
    if(stage==='load'||stage==='fault'){leave();return;}
    if(s.end&&!stored){bankResult();return;}
    if(mode==='forge'||mode==='recycle'||mode==='forged'){materials=[];show('bag');return;}
    if(mode==='result'){leave();return;}
    if(stage==='result'){show('result');return;}
    if(mode)resume();else show('pause');
  }
  function head(title,desc=''){
    return '<header><div><small>巡潮行　 /　第 '+s.p.cycle+' 潮</small><h2>'+title+'</h2></div>'+b('back','×','','ptClose').replace('<button','<button aria-label="关闭"')+'</header>'+(desc?'<p>'+desc+'</p>':'');
  }
  function roomChart(){
    const rooms=P.floor(s),exits=P.doors(s);
    const cols=1+Math.max(...rooms.map(r=>r.x));
    const tiles=rooms.map(r=>{
      const here=r.id===s.room,exit=exits.find(d=>d.to===r.id),go=exit&&!exit.locked;
      const alive=s.enemies.filter(a=>a.room===r.id&&a.hp);
      const count=alive.filter(a=>!a.shell).length,ore=alive.length-count;
      const clearedRoom=!count;
      const status=exit?.locked?'未通行':r.id===6?(count?'首领在场':'等待刷新'):
        clearedRoom?(ore?'余 '+ore+' 晶':'已清理'):count+'怪'+(ore?' '+ore+'晶':'');
      const cls=r.exits.map(e=>e.dx===1?' east':e.dy===1?' south':'').join('')+
        (r.id===6?' boss':'')+(r.id>2&&r.id<6?' branch':'')+(clearedRoom?' cleared':'');
      const marker=here?'◆ ':go?exit.arrow+' ':clearedRoom?'✓ ':r.id===6?'♛ ':r.id>2?'◇ ':'';
      return '<div class="ptTile'+cls+'" style="grid-area:'+(r.y+1)+' / '+(r.x+1)+'">'+
        b('walk',marker+r.name+'<small>'+status+'</small>',r.id,
          here?'here':go?'pass':'',!go)+'</div>';
    }).join('');
    return '<h3>'+P.zones[s.p.area].name+'　·　'+(P.left(s)?'主路还剩 '+P.left(s)+' 名守卫':'首领通道已开')+'</h3>'+
      '<div class="ptRooms" style="--cols:'+cols+'">'+tiles+'</div>'+
      '<p>◆ 标记当前位置。点箭头可自动走过去，手动移动可接管。清完浅滩、木栈桥和关隘的守卫就能挑战首领，支路可以反复刷。</p>';
  }
  function mapView(p){
    const suggested=P.next(p);
    let html=head('航路图')+(s.end?'':'<div class="ptChart"><section>'+roomChart()+
      '<div class="ptKey"><span>◇ 支路</span><span>♛ 首领</span><span>✓ 已清守卫</span></div></section><section>')+
      '<h3>换岛出发</h3><p>换岛时保存收益并回到入口，双方恢复满血。单次伤害已计入防御和套装减伤。</p>';
    html+='<div class="ptRoute">'+P.zones.map((z,i)=>{
      const {boss,bossDamage}=P.scale(i,p.cycle);
      const loss=P.incoming(s.stats,bossDamage);
      const time=Math.max(0,Math.ceil((p.until[i].at(-1)-p.clock)/60));
      const has=P.open(p,i);
      const threat='<small>'+z.boss+' · 生命 '+trim(boss)+'</small><small class="'+(loss>=s.stats.life?'ptRisk':'')+'">攻击 '+(bossDamage<100000?bossDamage:trim(bossDamage))+' · 单次 −'+trim(loss)+'</small>';
      return b('travel','<i>0'+(i+1)+'</i><span><b>'+z.name+'　<em style="color:'+P.colors[z.weak]+'">弱'+P.types[z.weak]+'</em></b>'+threat+'</span><small>'+(p.area===i?'所在岛 ':describe(p,i))+(time?' · '+time+'s':'')+'</small>',i,i===suggested?'recommended':'',!has);
    }).join('')+'</div><p>橙色伤害表示满血也扛不住一击。浅滩左下方有生命红晶，站到晶体旁可优先采集。</p>';
    if(suggested===-1&&p.cycle<P.maxCycle)html+=b('travel','启航下一潮 · 保留属性与武器，重开航路',5,'ptPrimary');
    return html+(s.end?'':'</section></div>');
  }
  function statsView(p){
    const g=s.stats;
    const lines=[['通用攻击',trim(g.atk)],['生命上限',trim(g.life)],['生命恢复',(g.regen<10000?g.regen:trim(g.regen))+' / 秒'],['移动速度',num(g.pace*100)+'%'],
      ['齐击间隔',num(P.cooldown(g,p)/60,2)+' 秒'],['暴击率',g.crit+'%'],['暴击伤害',num(g.bonus*100)+'%'],['防御',g.guard]];
    const total=Object.values(s.totals).reduce((a,b)=>a+b,0);
    return head(safe(name)+' · 巡潮记录','远征穿戴与培养已生效。敌人增加通用攻击，三种潮晶分别增加生命上限、每秒恢复和移速。')+
      '<div class="ptNumbers">'+lines.map(([l,n])=>'<span>'+l+' <b>'+n+'</b></span>').join('')+'</div>'+
      '<h3>巡潮永久加成</h3><p>'+p.boost.map((x,i)=>P.attributes[i]+' +'+P.gainText(i,x)).join('　')+'</p>'+
      '<h3>本次武器伤害 · 含溢出</h3><p>闪身反击 '+s.counters+' 次 · '+trim(s.counterDamage)+' 伤害</p>'+p.bag.filter(w=>p.kit.includes(w.id)||s.totals[w.id]).map(w=>{
        const n=s.totals[w.id]||0;
        return '<div class="ptShare"><span>'+label(w)+'</span><i><i style="width:'+n/(total||1)*100+'%;background:'+P.colors[w.element]+'"></i></i><b>'+trim(n)+'</b></div>';
      }).join('')+'<p>元素命中弱点造成 1.5 倍伤害。回潮与反伤单独结算。未受伤一段时间后加速恢复。</p>'+b('resume','返回巡潮','','ptPrimary');
  }
  function bagView(p){
    const w=P.find(p,inspect)||P.find(p,p.kit[0]),arm=P.arms[w.k],pos=p.kit.indexOf(w.id);
    const equipped=pos!==-1,spare=p.bag.filter(a=>!p.kit.includes(a.id)).reverse();
    const g=s.stats;
    const mods=w.mods.map(m=>'<li>'+P.mods[m[0]][0]+'　'+P.mods[m[0]][1]+' <b>+'+P.strength(w,m)+'%</b></li>').join('');
    return head('武器库　<small>'+p.bag.length+' / '+P.maxBag+'　·　'+(pack.dust+s.dust)+' 晶砂</small>')+
      '<div class="ptBagGrid"><section><h3>出战 · 每 '+num(P.cooldown(g,p)/60,2)+' 秒齐击</h3><div class="ptRack">'+p.kit.map((id,i)=>card('select',P.find(p,id),i===focus,'<small>'+(i===0?'主':i+1)+'</small>')).join('')+
      '</div><h3>备用 · 选择一把换入第 '+(focus+1)+' 槽</h3><div class="ptRack ptReserve">'+(spare.map(a=>card('select',a,w.id===a.id)).join('')||'<p>击败敌人会掉落武器。</p>')+'</div>'+
      b('supply','兑换一件 +0 武器 · '+G.supplyCost+' 晶砂','','ptSlim',pack.dust+s.dust<G.supplyCost||p.bag.length>=P.maxBag)+
      '</section><section class="ptDesc"><div class="ptWeapon" style="--ptgem:'+P.gems[w.q]+'">'+icon(w)+
      '<div><h3>'+G.grades[w.q]+'　'+label(w)+'</h3><small>'+arm.type+'　·　伤害 <b>'+trim(P.damage(g,w))+'</b></small></div></div>'+
      '<p>'+arm.info+'</p><ul>'+mods+'</ul>'+
      '<p>'+(w.plus>=3?'已觉醒':'强化 +3')+' · '+arm.evo+'</p><div class="ptRow">'+
      (equipped?(pos?b('lead','设为主手','','ptPrimary'):''):b('equip','换入第 '+(focus+1)+' 槽','','ptPrimary'))+b('forge','强化 '+Math.min(3,P.eligible(p,w).length)+'/3')+
      (equipped?'':b('recycle','分解'))+'</div></section></div><div class="ptRow">'+b('practice','刀剑试招')+b('resume','返回巡潮','','ptPrimary')+'</div>';
  }
  function forgeView(p,w){
    const list=P.eligible(p,w).sort(P.spareOrder);
    const n=materials.length,slots=Array.from({length:G.materials},(_,i)=>materials[i]!=null?
      card('fuel',P.find(p,materials[i])):'<i class="ptSocket" aria-hidden="true">+</i>');
    return head('铁砧 · '+label(w))+
      '<div class="ptForgeStats"><span>成功率 <b>'+Math.round(G.chance*100)+'%</b></span><span>强化 <b>+'+w.plus+' → +'+(w.plus+1)+'</b></span>'+
      '<span>伤害 <b>'+trim(P.damage(s.stats,w))+' → '+trim(P.damage(s.stats,{...w,plus:w.plus+1}))+'</b></span></div>'+
      '<div class="ptAnvil">'+card('noop',w,true)+slots.join('')+'<span>'+n+' / '+G.materials+'</span></div>'+
      '<p>选择三件 +'+w.plus+' 备用武器。自动选材优先低品质。</p><div class="ptRack ptReserve">'+(list.map(a=>card('fuel',a,materials.includes(a.id))).join('')||'<p>暂无同阶备用武器</p>')+'</div>'+
      '<p class="ptRisk">三件材料必定消耗，失败时主武器也会销毁。强化后回本岛起点。</p>'+
      '<div class="ptRow">'+b('fill',n?'清空':'自动选材','', '',!list.length)+b('ignite','消耗三件 · 强化','','ptPrimary',n!==G.materials)+'</div>';
  }
  function summary(p){
    const z=P.zones[p.area],r=resultStats,n=P.next(p),title=r.won?z.boss+' 已击破':'退回岸边';
    const earned=r.count.map((v,k)=>v?P.attributes[k]+' +'+P.gainText(k,v):'').filter(Boolean);
    const fatal=s.fatal;
    const needed=fatal?Math.ceil((fatal.n+1-s.stats.life)/P.scale(p.area,p.cycle).life):0;
    return head(title)+
      (r.first&&p.cycle===1?'<h3 class="ptUnlock">解锁第 '+p.kit.length+' 武器槽　'+label(P.find(p,p.kit.at(-1)))+'</h3>':'')+
      '<p>'+z.name+'　·　'+num(r.time)+' 秒　·　晶砂 +'+r.dust+'</p><p>'+(earned.join('　')||'本次没有属性掉落')+'</p>'+
      (fatal?'<p>'+(fatal.boss?z.boss:'守卫')+'造成 '+trim(fatal.n)+' 伤害。'+(needed>0?'再采 '+needed+' 次本岛红晶，满血可扛住这一下。':'靠近入口红晶可优先采集，永久增加生命。')+'</p>':'')+
      (s.counters?'<p>闪身反击 '+s.counters+' 次，造成 '+trim(s.counterDamage)+' 伤害。</p>':'')+
      '<p>已存档。'+(r.won?(n===-1?'本潮所有航路已通。':'武器与属性可带往下一站。'):'已收取的奖励全部保留。可去旧岛采集和强化。')+'</p>'+
      '<div class="ptRow">'+b('map','航路图')+b('stats','伤害统计')+b('camp','回岛配装')+'</div>'+
      (r.won&&n>=0?b('travel','前往 '+P.zones[n].name,n,'ptPrimary'):r.won&&p.cycle<P.maxCycle?b('travel','进入下一潮 · 保留养成',5,'ptPrimary'):b('travel','重新出发',p.area,'ptPrimary'))+
      b('leave','返回终端','','ptSlim');
  }
  function pauseView(){
    return head('巡潮行 · 已暂停')+
      '<p>拖动空地或用 WASD / 方向键移动，穿过箭头进入相邻房间。点右上角或按 M 查看支路。主路守卫只需清一次。</p>'+
      '<p>敌我近战起手距离相同，起手即锁定，跑开或过门都躲不掉。刀剑共用冷却，同帧命中。蓄满后松开方向会释放回潮，仍会受伤。</p>'+
      '<p>按 Shift、J 或点闪身，沿移动方向突进，原地则后撤。最后一刻闪身能缩短冷却并积累回潮，仍在近战范围内时会反击。首领半血后会变招。</p>'+
      '<p>头顶标记为永久增益。再生旗帜显示剩余秒数，原地刷新。每次换岛、击败首领、战败或保存离开时结算。强化、分解和兑换会回到本岛起点。</p>'+
      '<label>震动幅度<input aria-label="震动幅度" type="range" min="0" max="100" value="'+Math.round(100*shake)+'"></label>'+
      '<label><input type="checkbox" '+(quiet?'checked':'')+(reduced.matches?' disabled':'')+'> 减少闪光和镜头动效</label><div class="ptRow">'+b('stats','属性与伤害')+b('map','航路图')+b('bag','武器库')+'</div>'+
      b('resume','继续巡潮','','ptPrimary')+b('bank','保存并返回终端','','ptSlim');
  }
  function show(target,forge){
    if(!ui||working||closed)return;
    practice?.close();practice=null;
    if(s.end&&stage!=='result'){bankResult();return;}
    resetInput();cancelAnimationFrame(frame);
    for(const child of ui.shade.parentElement.children)if(child!==ui.shade)child.inert=true;
    mode=target;ui.shade.hidden=false;
    const p=s.p;
    ui.panel.dataset.tab=target;
    if(target==='practice'){
      const w=P.find(p,inspect)||P.find(p,p.kit[0]);
      practice=practiceRoom(ui.panel,actor,portrait,s.build,w,quiet);
      return;
    }
    let html;
    if(target==='map')html=mapView(p);
    if(target==='stats')html=statsView(p);
    if(target==='pause')html=pauseView();
    if(target==='bag')html=bagView(p);
    if(target==='forge')html=forgeView(p,P.find(p,inspect));
    if(target==='result')html=summary(p);
    if(target==='recycle'){
      const w=P.find(p,inspect);
      html=head('分解 '+label(w))+'<p>销毁这把备用武器，获得 '+(2+3*w.q+w.plus)+' 晶砂。分解后回本岛起点。</p><div class="ptRow">'+b('back','取消')+b('confirm','确认分解')+'</div>';
    }
    if(target==='forged'){
      const {success,level,target:w}=forge;
      html=head(success?'强化成功':'强化失败')+
        '<div role="status" class="ptOutcome '+(success?'success':'failure')+'">'+icon(w)+
        '<div><h3>'+attr(w)+' '+P.arms[w.k].name+'　+'+level+(success?' → +'+(level+1):' 已损毁')+'</h3>'+
        '<p>三件材料已消耗，结果已保存。</p></div></div>'+b('bag','查看武器','','ptPrimary');
    }
    ui.panel.innerHTML=html;
    ui.panel.scrollTop=0;ui.panel.querySelector('button')?.focus({preventScroll:true});
  }
  function equip(){
    if(edits>=500){resume();checkpoint();return;}
    const code=20+focus;
    if(P.act(s,code,inspect)){
      tape.push(code,inspect);edits++;lastGear='';mechanical('lock');paint(0);show('bag');
    }
  }
  function bagChange(extra){
    const was=inspect,idx=focus;
    commit(-1,extra,data=>{
      spawn();focus=Math.min(idx,s.p.kit.length-1);
      inspect=P.find(s.p,was)?was:s.p.kit[focus];
      if(extra.supply)mechanical('guide');
      if(data.forge){
        mechanical(data.forge.success?'rise':'shatter');
        show('forged',data.forge);
      }else show('bag');
    });
  }
  function navigate(dest){
    if(stored&&dest===pack.patrol.area){spawn();return;}
    commit(dest,{},()=>{spawn();mechanical('guide');});
  }
  on(pane,'click',e=>{
    const el=e.target.closest('[data-pt]');if(!el||el.disabled||closed||working)return;
    const op=el.dataset.pt,n=Number(el.dataset.n);
    if(op==='leave'){leave();return;}
    if(stage==='fault'||!ui)return;
    if(s.end&&!stored){bankResult();return;}
    const p=s.p;
    switch(op){
      case 'pause':case 'stats':case 'map':case 'bag':case 'recycle':show(op);break;
      case 'back':back();break;
      case 'resume':if(stage==='result')show('result');else resume();break;
      case 'bank':commit(-2,{},leave);break;
      case 'walk':
        if(!s.end&&P.doors(s).some(d=>d.to===n&&!d.locked)){resume();nextDoor=n;}
        break;
      case 'travel':navigate(n);break;
      case 'slot':focus=n;inspect=p.kit[n];show('bag');break;
      case 'locked':say('首次击败新岛首领，解锁下一个武器槽');break;
      case 'select':{
        const old=$('.ptReserve').scrollTop;
        if(p.kit.includes(n))focus=p.kit.indexOf(n);
        inspect=n;show('bag');$('.ptReserve').scrollTop=old;break;
      }
      case 'lead':focus=0;equip();break;
      case 'equip':equip();break;
      case 'practice':show('practice');break;
      case 'camp':spawn();show('bag');break;
      case 'forge':materials=[];show('forge');break;
      case 'fill':materials=materials.length?[]:P.eligible(p,P.find(p,inspect)).sort(P.spareOrder).slice(0,G.materials).map(x=>x.id);show('forge');break;
      case 'fuel':{
        const old=$('.ptReserve').scrollTop;
        if(materials.includes(n))materials=materials.filter(v=>v!==n);
        else if(materials.length<G.materials)materials.push(n);
        show('forge');$('.ptReserve').scrollTop=old;break;
      }
      case 'ignite':if(materials.length===G.materials)bagChange({forgeId:inspect,materials:materials.slice()});break;
      case 'confirm':bagChange({recycle:inspect});break;
      case 'supply':bagChange({supply:true});break;
    }
  });
  on(pane,'input',e=>{
    if(mode==='practice')return;
    if(e.target.type==='checkbox'){reduceFX=e.target.checked;motionPreference();}
    if(e.target.type==='range')shake=+e.target.value/100;
    prefer();
  });
  on(window,'keydown',e=>{
    if(working||closed||stage!=='field'||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
    const k=e.key.toLowerCase();
    if(mode||!keys.includes(k)&&!['p','m','b',' ','shift','j'].includes(k))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.repeat)return;
    if(k==='shift'||k==='j'){if(!s.hero.evadeCd)dash=true;}
    else if(keys.includes(k))held.add(k);
    else show(k==='m'?'map':k==='b'?'bag':'pause');
  },true);
  on(window,'keyup',e=>held.delete(e.key.toLowerCase()),true);
  function pause(){if(stage==='field'&&!working&&!mode)show('pause');}
  on(window,'blur',pause);
  on(document,'visibilitychange',()=>{if(document.hidden){pause();if(mode==='pause')checkpoint();}});
  on(window,'resize',()=>{if(ui&&art&&stage!=='fault'){resetInput();art.size(s);paint(0);practice?.resize();}});
  init();
  return {back,dispose};
}
