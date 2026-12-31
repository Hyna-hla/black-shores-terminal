'use strict';
window.TideCombat=(()=>{
  const engine=window.TideOrder;
  const abyss=window.TideAbyss;
  // 8144935 builds every cover before it can launch tactics. Two new cabinet
  // entries lack palettes on that base. Let the gallery's own palettes win as soon as present.
  const sky=window.ArcadeGallery?.sky;
  if(sky?.cabin){
    sky.zombie??=sky.cabin;
    sky.pizza??=sky.cabin;
  }
  // The arcade owns retry and settlement. Carry a route only across its next retry.
  const retryRoutes=new WeakMap();
  const paths={
    q:'M7 30L25 9L35 5L31 15L10 33ZM7 24L16 33M5 35L11 29M18 23L32 9',
    e:'M20 2L24 15L36 20L24 24L20 38L16 24L4 20L16 15ZM9 12L6 6L13 9M31 12L34 6L27 9M9 28L6 34L13 31M31 28L34 34L27 31',
    r:'M20 2L33 20L20 38L7 20ZM20 10L23 17L30 20L23 23L20 30L17 23L10 20L17 17ZM10 10Q1 20 10 30M30 10Q39 20 30 30',
    speed:'M5 8L21 20L5 32ZM21 8L37 20L21 32Z',mark:'M20 1L36 20L20 39L4 20ZM20 13L25 20L20 27L15 20Z',
    target:'M14 3H3V14M26 3H37V14M26 37H37V26M14 37H3V26M20 13L26 20L20 27L14 20Z'
  };
  const icon=k=>'<svg aria-hidden="true" viewBox="0 0 40 40"><path d="'+paths[k]+'"/></svg>';
  const pct=(a,b)=>Math.max(0,100*a/b)+'%';
  function create(o){
    const retry=retryRoutes.get(o.parent);
    retryRoutes.delete(o.parent);
    const store=retry?.store||abyss?.profile();
    let route=retry?.route||{mode:o.hard?'elite':'harbor',floor:0,native:false};
    const start=()=>engine.setup({...o,hard:route.mode==='elite',floor:route.mode==='abyss'?route.floor:0,
      endless:route.mode==='endless',growth:route.native?null:store?.save});
    let s=start(),panel=null,grant=null,battleSave=store?.save,resultCard=null;
    const box=document.createElement('section');
    const label=()=>route.mode==='abyss'?'深渊 '+route.floor+' 层':abyss?.modeNames[route.mode]||(o.hard?'精英连战':'海港遭遇');
    box.id='tideBattle';box.setAttribute('aria-label','潮序对决');
    const stage=o.parent.querySelector('.v38a-stage-wrap');
    o.parent.classList.add('turn-mode');
    const tabs=document.getElementById('v38aRunTabs');
    tabs.hidden=true;
    stage.prepend(box);
    box.innerHTML='<canvas class="tc-world" aria-hidden="true"></canvas><div class="tc-fade"></div>'+
      '<div class="tc-status"><button type="button" class="tc-mode" aria-label="切换战斗模式与层数">'+icon('mark')+'<span></span></button><i></i><b></b><em></em></div>'+
      '<div class="tc-tools">'+(abyss?'<button type="button" class="tc-retire" hidden>撤离</button><button type="button" class="tc-prepare">'+icon('mark')+'深渊战备</button>':'')+
      '<button type="button" class="tc-speed" aria-label="战斗动画速度">'+icon('speed')+'<b>1×</b></button><button type="button" class="tc-guide" aria-label="查看战斗说明" aria-expanded="false">?</button></div>'+
      '<ol class="tc-order" aria-label="行动顺序"></ol>'+
      '<div class="tc-targets">'+s.enemies.map((v,i)=>'<button type="button" class="tc-target" data-slot="'+i+'"><span class="tc-name"></span><span class="tc-bars"><i></i><b></b></span><span class="tc-warn"></span><em>'+icon('mark')+'</em></button>').join('')+'</div>'+
      '<div class="tc-predict" hidden><strong></strong><span></span></div>'+
      '<div class="tc-cast" role="status"></div><div class="tc-turn" aria-live="polite"></div>'+
      '<div class="tc-party">'+s.party.map(p=>'<button type="button" class="tc-ally" data-key="'+(p.slot+1)+'"><span class="tc-face"><img alt=""><kbd>'+(p.slot+1)+'</kbd></span><span class="tc-life"><strong></strong><span class="tc-health"><b></b><em></em></span><span class="tc-numbers"><b></b><small></small></span></span></button>').join('')+'</div>'+
      '<section class="tc-console"><div class="tc-points"><span>战技点</span><b></b>'+[1,2,3,4,5].map(()=>'<i></i>').join('')+'</div>'+
      '<div class="tc-commands">'+['q','e','r'].map((k,i)=>'<button type="button" data-key="'+k+'"><span class="tc-orb">'+icon(k)+'<kbd>'+k.toUpperCase()+'</kbd></span><strong>'+['普攻','战技','终结技'][i]+'</strong><small></small></button>').join('')+'</div></section>'+
      '<div class="tc-notice" role="status"></div>'+
      '<div class="tc-help" hidden><div role="dialog" aria-modal="true" aria-label="战斗说明"><h2>潮序对决</h2><p>左侧由上到下是行动顺序。点击敌人，或按 ← → 选中目标。轮到你时，敌人会等待你的指令。</p><p><b>Q　普攻</b>　回复 1 点共享战技点，上限为 5。<br><b>E　战技</b>　消耗 1 点，施放当前角色的专属战技。</p><div class="tc-help-team"></div><p><b>击破</b>　红条上方的白条是韧性。击破后取消蓄力，推迟敌人行动，使其受到的伤害提高 45%，下次只会进行弱反击。</p><p><b>终结技</b>　能量满时，按 1 / 2 或点头像可让任一队员插入群攻。R 释放当前队员的终结技。守护角色还能为全队恢复 32 点生命。</p><button type="button">继续战斗</button></div></div>';
    const $=q=>box.querySelector(q),all=q=>[...box.querySelectorAll(q)];
    const markers=all('.tc-target'),buttons=all('.tc-commands button'),cards=all('.tc-ally'),help=$('.tc-help'),guide=$('.tc-guide');
    const lens=TideCamera.create($('.tc-world'),o);
    const badges=new Map();
    const observer=new ResizeObserver(()=>{lens.resize();dirty=true});
    let dirty=true,disposed=false,frameId=0,paused=false,notice=0,speed=1;
    let focus=s.party[0],current=null,action=null,wait=0,phase='',lastTime=0,t=0;
    const portraits=p=>o.portraits.get(p.hero.id)||'';
    function badge(unit){
      const key=unit.ally?'a'+unit.slot:'f'+unit.kind;
      if(!badges.has(key)){
        const c=document.createElement('canvas');c.width=c.height=96;
        const g=c.getContext('2d');
        if(unit.ally){
          const src=portraits(unit);
          if(src){const i=new Image();i.src=src;i.alt='';badges.set(key,i);return i.cloneNode()}
          o.actors.get(unit.hero.id)?.draw(g,0,0,{x:45,y:161,height:180,effects:false});
        }else o.enemy(g,{x:54,y:unit.kind===1?90:145,h:unit.kind===1?98:154,kind:unit.kind,face:-1},0);
        const img=new Image();img.alt='';img.src=c.toDataURL();badges.set(key,img);
      }
      return badges.get(key).cloneNode();
    }
    s.party.forEach(p=>{
      const card=cards[p.slot];card.querySelector('img').replaceWith(badge(p));
      card.querySelector('strong').textContent=p.name;
      const row=document.createElement('div');row.textContent=p.name+'　'+p.hero.qName+' · '+engine.skill(p.hero).desc;$('.tc-help-team').append(row);
    });
    function updateOrder(){
      const order=$('.tc-order');order.replaceChildren();
      for(const unit of engine.queue(s)){
        const li=document.createElement('li'),wrap=document.createElement('span');
        li.dataset.side=unit.ally?'ally':'enemy';
        li.title=unit.name+' · '+(unit.ally?unit.hero.role:engine.intent(s,unit));
        li.setAttribute('aria-label',li.title);wrap.append(badge(unit));li.append(wrap);
        if(unit.broken)li.className='is-broken';
        if(unit.charged)li.className='is-danger';
        order.append(li);
      }
    }
    const preview=$('.tc-predict');
    function forecast(key){
      preview.hidden=true;
      for(const bar of box.querySelectorAll('.tc-bars .tc-cost')){
        bar.classList.remove('tc-cost');bar.style.removeProperty('--loss');
      }
      if(!key||paused||phase!=='input')return;
      const move=engine.plan(s,key);
      if(!move)return;
      for(const victim of move.victims){
        const {amount,cut,broke}=engine.forecast(move,victim);
        const bars=markers[victim.slot].querySelector('.tc-bars');
        for(const [el,max,val] of [[bars.firstElementChild,victim.armor,cut],[bars.lastElementChild,victim.hp,amount]]){
          if(!max)continue;
          el.classList.add('tc-cost');
          el.style.setProperty('--loss',pct(Math.min(val,max),max));
        }
        if(move.target===victim){
          const skillName=move.burst?(o.actors.get(move.from.hero.id)?.motions?.[3]?.name||'终结技'):move.name;
          preview.firstElementChild.textContent=skillName+'　·　'+victim.name;
          preview.lastElementChild.textContent='预计伤害 '+amount+(move.crit?.[victim.slot]?' 暴击':'')+(amount>=victim.hp?'　可击倒':broke?'　可击破':victim.broken?'　失衡增伤':'　削韧 '+cut)+(move.victims.length>1?'　·　全体':'');
        }
      }
      preview.hidden=false;
    }
    for(const b of [...cards,...buttons]){
      b.addEventListener('pointerenter',()=>forecast(b.dataset.key));
      b.addEventListener('focus',()=>forecast(b.dataset.key));
      b.addEventListener('pointerleave',()=>forecast());
      b.addEventListener('blur',()=>forecast());
    }
    function refreshTargets(){
      for(const v of s.enemies){
        const m=markers[v.slot],selected=s.target===v.slot;
        m.hidden=!v.hp;m.disabled=phase!=='input';m.setAttribute('aria-pressed',selected);
        m.querySelector('.tc-name').textContent=v.name;
        m.querySelector('.tc-bars b').style.width=pct(v.hp,v.max);
        m.querySelector('.tc-bars i').style.width=pct(v.armor,v.cap);
        m.querySelector('.tc-warn').textContent=v.broken?'已击破':v.charged?'蓄力 · '+engine.intent(s,v):selected?v.hp+' / '+v.max:'';
        m.classList.toggle('is-charged',v.charged);m.classList.toggle('is-broken',v.broken);
        m.title=v.name+'　生命 '+v.hp+'/'+v.max+'　韧性 '+v.armor+'/'+v.cap+'　'+engine.intent(s,v)+(v.fragile?'　易伤 '+v.fragile+'%':'');
        m.setAttribute('aria-label',m.title);
      }
      forecast(box.querySelector('[data-key]:is(:hover,:focus-visible)')?.dataset.key);
      dirty=true;
    }
    function hud(){
      const input=phase==='input';
      box.dataset.phase=phase;
      $('.tc-mode span').textContent=label();
      $('.tc-status b').textContent=s.endless?'第 '+s.wave+' 波':'第 '+s.wave+' / '+s.waves+' 波';
      $('.tc-status em').textContent=s.affix||'';
      $('.tc-status em').title=s.tip||'';
      box.classList.toggle('tc-deep',!!s.floor);
      if(abyss){
        $('.tc-retire').hidden=!s.endless||!s.clearedWaves;
        $('.tc-retire').disabled=!input;
        $('.tc-prepare').disabled=!input;
        $('.tc-mode').disabled=!input;
      }
      $('.tc-points b').textContent=s.sp;
      all('.tc-points i').forEach((x,i)=>x.classList.toggle('lit',i<s.sp));
      for(const p of s.party){
        const c=cards[p.slot],ready=p.energy===100&&p.hp>0;
        c.classList.toggle('current',current===p);
        c.classList.toggle('ready',ready);c.classList.toggle('defeated',!p.hp);
        c.style.setProperty('--charge',p.energy+'%');
        c.querySelector('.tc-health b').style.width=pct(p.hp,p.max);
        c.querySelector('.tc-health em').style.width=pct(p.shield,p.max);
        c.querySelector('.tc-numbers b').textContent=p.hp+(p.shield?' +'+p.shield:'');
        c.querySelector('small').textContent=!p.hp?'退场':ready?'终结技就绪':p.energy+'%';
        c.title=p.name+'　生命 '+p.hp+'/'+p.max+'　护盾 '+p.shield+'　能量 '+p.energy+'/100';
        c.setAttribute('aria-label',c.title+'　终结技');
        c.disabled=!input||!ready;
      }
      const kit=engine.skill(focus.hero);
      const labels=['战技点 +'+(1+(s.mods?.basicSP||0)),kit.label,focus.energy===100?'可插入':'能量 '+focus.energy+'%'];
      buttons.forEach((b,i)=>{
        b.disabled=!input||i===1&&!s.sp||i===2&&focus.energy<100;
        b.querySelector('small').textContent=labels[i];
        b.title=['回复 '+(1+(s.mods?.basicSP||0))+' 点战技点',focus.hero.qName+' · '+kit.desc+'，消耗 1 点战技点'+(s.mods?.free?'，'+s.mods.free+'% 免耗':''),'能量满时，对全体敌人造成伤害，不占行动'][i];
      });
      $('.tc-turn').textContent=input?focus.name+' 的回合':phase==='enemy'?'敌方行动':'';
      refreshTargets();
    }
    function message(text){
      $('.tc-notice').textContent=text;notice=1.45;dirty=true;
    }
    function next(wave=false){
      current=engine.queue(s)[0];
      if(current.ally)focus=current;
      else if(!focus.hp)focus=s.party.find(p=>p.hp);
      phase=current.ally?'input':'enemy';
      wait=phase==='enemy'?.36:0;
      action=null;
      $('.tc-cast').textContent='';
      updateOrder();hud();
      if(wave)message('第 '+s.wave+' 波 · 生命与战技点已补给');
    }
    function select(slot){
      if(phase!=='input'||s.target===slot||!engine.select(s,slot))return;
      o.tone(470,.06,'sine',.03,115);
      refreshTargets();
    }
    function perform(command){
      if(disposed||paused||!['input','enemy'].includes(phase))return;
      const move=engine.plan(s,command);
      if(!move){
        if(phase==='input')message(command==='e'?'战技点不足，先用普攻回复':'终结技能量尚未蓄满');
        return;
      }
      if(move.from.ally)focus=move.from;
      if(move.burst)move.name=o.actors.get(focus.hero.id)?.motions?.[3]?.name||'终结技';
      const duration=o.reduce()?.58:move.burst?2.12:move.from.ally?command==='e'?1.21:1.02:1.04;
      action={...move,duration,contact:move.burst?.67:.5,u:0};
      phase='acting';$('.tc-notice').textContent='';
      $('.tc-cast').textContent=move.from.name+'　·　'+move.name;
      o.tone(move.from.ally?390:130,.15,'sine',.054,move.from.ally?160:-62);
      hud();
    }
    function finish(){
      action=null;phase='end';hud();$('.tc-cast').textContent='';
      if(store&&battleSave===store.save){
        grant=abyss.settle(store.save,route.mode,route.floor,s.outcome.won,s.clearedWaves);
        if(grant)store.persist();
      }
      box.inert=true;o.finish(s.outcome);
    }
    function update(dt){
      if(notice>0&&(notice-=dt)<=0)$('.tc-notice').textContent='';
      if(phase==='enemy'&&(wait-=dt*speed)<=0)perform('enemy');
      if(!action)return;
      action.u=Math.min(1,action.u+dt*speed/action.duration);
      if(action.u>=action.contact&&!action.used){
        action.hits=engine.hit(s,action);
        const broken=action.hits.some(hit=>hit.broke);
        const feedback=[action.free?'战技免耗':'',action.hits.some(h=>h.crit)?'暴击':'',
          action.hits.some(h=>h.follow)?'击破追击 +'+action.hits.reduce((n,h)=>n+(h.follow||0),0):'',
          action.counter?'护盾反击 '+action.counter:'',action.burst&&s.mods?.teamCharge?'全队充能':''].filter(Boolean);
        if(feedback.length)message(feedback.join(' · '));
        o.tone(broken?735:210,.19,broken?'triangle':'sine',.085,broken?190:-125,broken);
        hud();
      }
      if(action.u<1)return;
      const result=engine.advance(s);
      if(result==='end')finish();
      else next(result==='wave');
    }
    function tick(now){
      if(disposed||phase==='end')return;
      frameId=requestAnimationFrame(tick);
      if(document.hidden||paused){lastTime=now;return}
      const gap=now-lastTime;
      if(!dirty&&phase==='input'&&(o.reduce()&&notice<=0||gap<32))return;
      const dt=lastTime?Math.min(.09,gap/1000):0;lastTime=now;
      if(!o.reduce())t+=dt;
      update(dt);
      if(phase!=='end')lens.render(s,focus,action,t,dt,markers,dirty);
      dirty=false;
    }
    function helpToggle(show){
      forecast();paused=show;help.hidden=!show;guide.setAttribute('aria-expanded',show);
      for(const el of box.children)if(el!==help)el.inert=show;
      (show?help.querySelector('button'):guide).focus({preventScroll:true});dirty=true;
    }
    function retryWith(nextRoute){
      retryRoutes.set(o.parent,{route:availableRoute(nextRoute),store});
      resultCard.querySelector('#v38aEndRetry').click();
    }
    function availableRoute(next){
      if(next.mode==='abyss'||next.mode==='endless'&&store.save.cleared<30){
        return {mode:'abyss',floor:Math.min(store.save.cleared+1,30,next.floor||30)};
      }
      return next;
    }
    function prepare(initial='route',openPillar=false){
      if(!abyss||panel)return;
      forecast();paused=true;
      panel=abyss.drawer({stage,store,route:availableRoute(route),initial,openPillar,tone:o.tone,reduce:o.reduce,shake:o.shake,
        close(){
          panel=null;paused=false;dirty=true;lastTime=0;
          if(resultCard){
            const open=resultCard.querySelector('.tc-open'),next=resultCard.querySelector('.tc-next');
            if(open)open.hidden=!(store.save.wallet.orders+store.save.wallet.pillars);
            if(next&&battleSave!==store.save)next.hidden=true;
          }
          if(battleSave!==store.save&&phase!=='end')message('已更换存档 · 重新出击后可领取战备奖励');
        },
        launch(nextRoute){
          panel=null;
          if(phase==='end'){retryWith(nextRoute);return}
          route=nextRoute;s=start();battleSave=store.save;grant=null;
          paused=false;lastTime=0;dirty=true;notice=0;$('.tc-notice').textContent='';
          focus=s.party[0];next();
        }});
    }
    box.addEventListener('click',event=>{
      const b=event.target.closest('button');
      if(!b||b.disabled||phase==='end')return;
      if(b===guide||help.contains(b)){helpToggle(!paused);return}
      if(paused)return;
      if(b.matches('.tc-prepare,.tc-mode'))prepare();
      else if(b.matches('.tc-retire')&&s.endless&&s.clearedWaves&&phase==='input'){
        if(engine.advance(s,true)==='end')finish();
      }else if(b.matches('.tc-speed')){
        speed=speed===1?2:1;b.querySelector('b').textContent=speed+'×';b.setAttribute('aria-pressed',speed===2);
      }else if(b.dataset.slot!==undefined)select(Number(b.dataset.slot));
      else if(b.dataset.key)perform(b.dataset.key);
    });
    function key(key,repeat){
      const k=key.toLowerCase();
      if(panel){
        if(k==='escape'){if(!repeat)panel.escape();return true}
        return false;
      }
      if(phase==='end')return false;
      if(paused){
        if(k==='escape'||k==='?')helpToggle(false);
        else if(k==='tab')help.querySelector('button').focus();
        else if(k==='enter'||k===' ')return false;
        return true;
      }
      if(!['q','e','r','1','2','arrowleft','arrowright','?'].includes(k))return false;
      if(repeat)return true;
      if(k==='?'){helpToggle(true);return true}
      if(phase!=='input')return true;
      if(k.startsWith('arrow')){
        const ids=s.enemies.filter(f=>f.hp).map(f=>f.slot);
        select(ids[(ids.indexOf(s.target)+(k==='arrowright'?1:-1)+ids.length)%ids.length]);
      }else perform(k);
      return true;
    }
    function report(card,reward,crown){
      resultCard=card;
      const won=s.outcome.won;
      card.innerHTML='<div class="tc-result-art"><canvas width="740" height="700"></canvas><canvas width="740" height="700"></canvas></div>'+
        '<div class="tc-result-text"><small>'+label()+'　/　'+(s.endless?'已清 '+s.clearedWaves:'第 '+s.wave)+' 波</small>'+
        '<h4>'+(won?'战斗胜利':'挑战结束')+'</h4>'+
        '<p><strong>'+s.outcome.score+'</strong> 分<span>✦ +'+reward+' 辉晶</span></p>'+
        '<div class="tc-stats"><span>行动<b>'+s.turns+'</b></span><span>击破<b>'+s.breaks+'</b></span><span>终结技<b>'+s.bursts+'</b></span></div>'+
        '<div class="tc-note">'+(!won?'试试优先击破正在蓄力的敌人。':crown?s.party[0].name+' 获得满星演武王冠':s.party.map(p=>p.name).join('　/　'))+'</div>'+
        '<div class="tc-replay"><button id="v38aEndLobby" type="button">返回大厅</button><button id="v38aEndRetry" type="button">再来一局</button></div></div>';
      if(abyss){
        const retryButton=card.querySelector('#v38aEndRetry');
        retryButton.addEventListener('click',()=>{
          if(!retryRoutes.has(o.parent))retryRoutes.set(o.parent,{route:availableRoute(route),store});
        });
        const extras=document.createElement('div');extras.className='tc-loot';
        const nextFloor=won&&route.mode==='abyss'&&grant;
        const earned=grant?Object.entries(grant.wallet).filter(([,n])=>n).map(([k,n])=>abyss.currencies[k]+' +'+n):[];
        if(grant)earned.push(grant.relic?abyss.echoes[grant.relic.set][0]+' · '+abyss.relicSlots[grant.relic.slot]:'满仓转化 · 回响砂 +20');
        extras.innerHTML=(grant?'<p><b>'+(grant.first?'首通奖励':'战利品')+'</b>　'+earned.map(v=>'<span>'+v+'</span>').join('　')+'</p>':'')+
          '<div><button type="button" class="tc-equip">深渊战备</button>'+
          (store.save.wallet.pillars+store.save.wallet.orders?'<button type="button" class="tc-open">开深渊柱</button>':'')+
          (nextFloor?'<button type="button" class="tc-next">'+(route.floor===30?'无尽潮汐':'挑战下一层')+'</button>':'')+'</div>';
        if(store.warning||battleSave!==store.save){
          const warning=document.createElement('p');warning.textContent=store.warning||'已更换存档，本局未发放战备奖励。';extras.append(warning);
        }
        extras.querySelector('.tc-equip').onclick=()=>prepare();
        if(extras.querySelector('.tc-open'))extras.querySelector('.tc-open').onclick=()=>prepare('arms',true);
        if(nextFloor)extras.querySelector('.tc-next').onclick=()=>retryWith(route.floor===30?{mode:'endless'}:{mode:'abyss',floor:route.floor+1});
        card.querySelector('.tc-replay').before(extras);
      }
      const [back,actors]=card.querySelectorAll('canvas'),bg=back.getContext('2d'),g=actors.getContext('2d');
      bg.scale(2,2);o.land(bg,570,350,2,1,0);
      const tint=bg.createLinearGradient(0,0,0,350);tint.addColorStop(0,'#0c1e3555');tint.addColorStop(.61,'#25496b11');tint.addColorStop(1,'#081828bc');
      bg.fillStyle=tint;bg.fillRect(0,0,370,350);
      g.save();g.scale(2,2);
      for(let i=1;i>=0;i--){
        const p=s.party[i],ac=o.actors.get(p.hero.id);
        const pose=won?5:0;
        const x=i?242:110,y=i?280:305;
        g.beginPath();g.ellipse(x,y,63,9,0,0,Math.PI*2);g.fillStyle='#021127aa';g.fill();
        ac?.draw(g,pose,(ac?.motions?.[pose]?.duration||1)*.83,{x,y,height:i?214:232,weaponSkin:o.skin,facing:i?-1:1,effects:false});
      }
      g.restore();
    }
    function state(){
      return {phase,paused,speed,mode:route.mode,floor:s.floor||0,affix:s.affix,active:current?.uid,target:s.target,wave:s.wave,sp:s.sp,turns:s.turns,
        queue:engine.queue(s).map(p=>p.uid),party:s.party.map(({hp,energy,shield})=>({hp,energy,shield})),
        enemies:s.enemies.map(({hp,armor,charged,broken})=>({hp,armor,charged,broken})),outcome:s.outcome};
    }
    observer.observe(box);
    next();frameId=requestAnimationFrame(tick);
    return {key,state,report,destroy(){
      disposed=true;panel?.destroy();cancelAnimationFrame(frameId);observer.disconnect();lens.dispose();
      box.remove();o.parent.classList.remove('turn-mode');tabs.hidden=false;
    }};
  }
  return {create};
})();
