'use strict';
// Extend the desktop atlas through its shadow root and public navigation events.
// The original transport still owns dragging, seating, ejecting and pet selection.
(() => {
  const api = window.settingsAPI;
  const toast = (s,err=false)=>window.__BS_CONTROL__.showToast(s,err);
  let installed=false;
  function mount() {
    const root=document.getElementById('omni-atlas')?.shadowRoot;
    if(installed||!root)return;
    installed=true;
    const $=id=>root.getElementById(id);
    const css=document.createElement('link');
    css.rel='stylesheet';css.href='./island-studio.css';root.append(css);
    const shelf=$('tab-shelf'), beds=$('beds'), sites=$('gardenSites');
    const selected=()=>$('bookcase').querySelector('.volume[aria-pressed=true]:not([hidden])');
    const island=()=>[...sites.children].findIndex(b=>b.getAttribute('aria-pressed')==='true');
    const labels=['萝卜','麦','南瓜'];
    let state,serial=0,busy=false,round,showing=false,attempt=[],timer;
    shelf.querySelector('.shelf-tools').insertAdjacentHTML('afterbegin',
      '<button type="button" id="repairTape"><i>▶</i> 修复卡带 <b></b></button>');
    const repair=$('repairTape');
    const panel=document.createElement('dialog');
    panel.id='signalDesk';
    panel.setAttribute('aria-labelledby','signalHeading');
    panel.innerHTML=`<div class="waveTop"><span>BS &nbsp; / &nbsp; MEMORY RECORDER</span><button id="exitTape" aria-label="关闭修复台">×</button></div>
      <h2 id="signalHeading"></h2><p id="signalRule"></p>
      <div class="tapeWindow"><i></i><div id="signalLine"></div><i></i></div>
      <div id="pads"><button data-key="0">▲ <kbd>1</kbd></button><button data-key="1">● <kbd>2</kbd></button><button data-key="2">◆ <kbd>3</kbd></button></div>
      <div id="signalMessage" role="status"></div>
      <button id="listenTape"></button><small>每面首次修复获得 1 滴晨露，三面完成解锁全息封套</small>`;
    root.append(panel);
    const pads=[...$('pads').children], glyphs=['▲','●','◆'];
    const start=$('listenTape'), msg=$('signalMessage');
    function selectTape(){
      const active=selected();
      const rank=state?.studio.masters[active?.dataset.id]||0;
      repair.disabled=!active;
      repair.querySelector('b').textContent=rank+'/3';
      for(const btn of shelf.querySelectorAll('.volume')){
        const n=state?.studio.masters[btn.dataset.id]||0;
        if(btn.dataset.rank===String(n))continue;
        btn.dataset.rank=n;
        btn.querySelector('.caseFace small').textContent=n===3?'✦ HOLOGRAPHIC':('SIDE  A    /    '+'★'.repeat(n)+'☆'.repeat(3-n));
      }
    }
    function stop(){
      clearTimeout(timer);showing=false;round=null;
      pads.forEach(p=>p.classList.remove('on'));
    }
    panel.onclose=()=>{stop();repair.focus({preventScroll:true})};
    $('exitTape').onclick=()=>panel.close();
    const enablePads=on=>pads.forEach(p=>p.disabled=!on);
    async function prepare(id,name){
      stop();
      const rev=++serial;
      const result=await api.garden('signal',id).catch(()=>null);
      if(rev!==serial||!shelf.classList.contains('active'))return;
      if(!result?.pattern){toast(result?.error||'无法读取卡带',true);return}
      round={...result,id,name};
      const side=Math.min(round.level,2);
      $('signalHeading').textContent=name+'  /  '+['A 面 · 顺录','B 面 · 倒带','隐藏轨 · 镜像'][side];
      $('signalRule').textContent=['记住亮起的符号，按相同顺序输入。','从最后一个符号开始，倒序输入。','顺序不变，互换 ▲ 和 ◆，保留 ●。'][side];
      $('signalLine').textContent='· '.repeat(round.pattern.length);
      start.textContent='播放灯号';start.disabled=false;
      msg.textContent='共 '+round.pattern.length+' 拍  ·  点击按键或用数字 1 / 2 / 3 输入';
      enablePads(false);
      if(!panel.open)panel.showModal();
      start.focus();
    }
    repair.onclick=()=>{
      const btn=selected();
      if(btn)prepare(btn.dataset.id,btn.querySelector('.caseSide strong').textContent);
    };
    start.onclick=()=>{
      if(!round)return;
      if(round.done){prepare(round.id,round.name);return}
      clearTimeout(timer);attempt=[];showing=true;start.disabled=true;enablePads(false);
      msg.textContent='记住灯号…';let i=0;
      function step(){
        if(!round||!panel.open)return;
        if(i===round.pattern.length){
          showing=false;
          $('signalLine').textContent='· '.repeat(i);
          msg.textContent='轮到你了';enablePads(true);start.disabled=false;start.textContent='重播灯号';return;
        }
        const n=round.pattern[i++];
        $('signalLine').textContent=glyphs[n]+'  '+i+'/'+round.pattern.length;
        pads[n].classList.add('on');
        timer=setTimeout(()=>{pads[n].classList.remove('on');$('signalLine').textContent='';timer=setTimeout(step,185)},520);
      }
      step();
    };
    async function input(n){
      if(!round||showing||pads[n].disabled)return;
      attempt.push(n);
      $('signalLine').textContent=attempt.map(i=>glyphs[i]).join(' ');
      if(attempt.length<round.pattern.length)return;
      enablePads(false);start.disabled=true;
      const current=round;
      const result=await run('master',round.id,attempt);
      if(!round||current!==round)return;
      start.disabled=false;
      msg.textContent=result?.error||result?.message||'写入失败，请重试';
      round.done=!!result&&!result.error;
      start.textContent=round.done?(round.level>=2?'再来一局':'下一轨'):'重新播放';
    }
    pads.forEach((p,i)=>p.onclick=()=>input(i));
    document.addEventListener('keydown',e=>{
      if(!panel.open)return;
      e.stopImmediatePropagation();
      if(e.key==='Escape'){e.preventDefault();panel.close()}
      if(!e.repeat&&/^[123]$/.test(e.key))input(Number(e.key)-1);
    },true);

    $('feedCrop').insertAdjacentHTML('beforebegin',`<div id="orderSlip">
      <div class="stampLine">本岛订单 <b id="shipped"></b></div>
      <strong id="dish"></strong><div id="ingredients"></div>
      <button type="button" id="deliver" disabled></button>
    </div>`);
    sites.insertAdjacentHTML('afterend',`<div id="dewBar">
      <button id="hasten" type="button" disabled><svg viewBox="0 0 20 24"><path fill="#81f3ff" d="M10 1Q4 9 2 14a8.3 8.3 0 1 0 16 0Q16 9 10 1"/><path fill="none" stroke="white" stroke-width="1.8" d="M5 14q-1 5 4 5"/></svg>
      晨露 <b id="dewCount">0</b><i></i>用 1 滴 · 全岛加速 45 秒</button>
      <span id="fieldNotice" role="status">同一排种齐三种作物并浇水，额外获得 1 滴晨露</span></div>`);
    $('deliver').onclick=()=>run('deliver',island(),state.studio.shipments[island()]);
    $('hasten').onclick=()=>run('hasten',island());
    function render(){
      if(!state)return;
      selectTape();
      const site=island();
      if(site<0)return;
      const {studio,orders,stock}=state, recipe=orders[site];
      $('shipped').textContent='已交付 '+studio.shipments[site]+' 单';
      $('dish').textContent=recipe.name;
      $('ingredients').replaceChildren();
      recipe.need.forEach((need,i)=>{
        if(!need)return;
        const badge=document.createElement('span');
        badge.textContent=labels[i]+' '+stock[i]+'/'+need;
        badge.classList.toggle('enough',stock[i]>=need);
        $('ingredients').append(badge);
      });
      const ready=recipe.need.every((n,i)=>n<=stock[i]);
      $('deliver').disabled=busy||!ready;
      $('deliver').textContent=(ready?'交付':'备料中')+'  ·  晨露 +'+recipe.dew;
      $('dewCount').textContent=studio.dew;
      $('hasten').disabled=busy||!studio.dew||!beds.querySelector('[data-action="grow"]');
    }
    const fieldHint=$('fieldNotice').textContent;
    let noticeTimeout;
    function report(text){
      clearTimeout(noticeTimeout);
      $('fieldNotice').dataset.feedback='true';
      $('fieldNotice').textContent=text;
      noticeTimeout=setTimeout(()=>{delete $('fieldNotice').dataset.feedback;$('fieldNotice').textContent=fieldHint},2800);
    }
    let request=0;
    async function refresh(){
      if(!['garden','shelf'].includes(window.OmniAtlas.page)){
        if(panel.open)panel.close();serial++;return;
      }
      const stamp=++request;
      const data=await api.garden('studio').catch(()=>null);
      if(stamp!==request||!data?.studio)return;
      state=data;render();
    }
    async function run(op,slot,crop){
      if(busy)return;
      busy=true;
      try{
        const res=await api.garden(op,slot,crop);
        if(op!=='master')report(res?.error||res?.message||'请重新操作');
        return res;
      }catch{toast('无法读写同行存档',true)}
      finally{busy=false;refresh()}
    }
    const bookObserver=new MutationObserver(selectTape);
    bookObserver.observe($('bookcase'),{attributes:true,subtree:true,attributeFilter:['aria-pressed','hidden']});
    const gardenObserver=new MutationObserver(records=>{
      if (records.some(r=>r.type==='childList'||r.target.getAttribute(r.attributeName)!==r.oldValue)) refresh();
    });
    gardenObserver.observe(sites,{attributes:true,subtree:true,attributeOldValue:true,attributeFilter:['aria-pressed']});
    gardenObserver.observe(beds,{attributes:true,subtree:true,attributeFilter:['data-action']});
    gardenObserver.observe($('seeds'),{childList:true,subtree:true});
    window.addEventListener('pet-page',refresh);
    api.onGardenChange(refresh);
    refresh();
  }
  window.addEventListener('pet-page',mount);
  mount();
})();
