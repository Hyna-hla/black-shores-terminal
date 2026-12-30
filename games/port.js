// This page is an opaque-origin sandbox. The parent owns persistence.
function startPier(game,run){
  'use strict';
  const channel='black-shores.pier.v1';
  const post=(kind,rest={})=>parent.postMessage({channel,kind,game,...rest},'*');
  const own={
    blackice:/^cyber_(?:zjh_(?:high|mode|trial)_v2|zhajinhua_save_v1)(?:_legacy)?$/,
    pachinko:/^cyber_pachinko_(?:save_v2|trial_[0-9]+)$/,
    overdrive:/^overdrive\.arena\.profile\.1(?:\.bak)?$/
  }[game];
  const slots=Object.create(null);
  const shade=document.getElementById('shore-hold');
  const title=shade.querySelector('h2');
  const description=shade.querySelector('p');
  let hooks,started=false,leaving=false,dirty=false,revision=0,pending=0,timer,handshake;
  function flush(sync=false){
    clearTimeout(timer);
    if(!dirty&&!sync)return;
    const data=JSON.stringify({game,v:1,slots});
    dirty=false;
    pending=++revision;
    post('save',{data,seq:pending});
  }
  function queue(){
    if(!dirty){dirty=true;timer=setTimeout(flush,120)}
  }
  const store={
    getItem(k){return slots[k]??null},
    setItem(k,v){
      if(!own.test(k))throw Error('Unexpected save slot');
      slots[k]=String(v);queue();
      if(game==='overdrive'&&k==='overdrive.arena.profile.1')flush();
    },
    removeItem(k){if(Object.hasOwn(slots,k)){delete slots[k];queue()}}
  };
  const port=window.blackShoresPier={
    store,paused:false,soundOn:true,juiceOn:true,
    progress:action=>{if(started&&!port.paused&&!leaving)post('progress',{action})},
    entered:()=>post('entered'),pause:()=>post('pierPause'),back:()=>post('back'),
    expand:value=>post('expand',{value}),
    connect(api){
      hooks=api;hooks.options();post('ready');
      if(!Object.keys(slots).length)hooks.save();
    }
  };
  function options(d){
    port.soundOn=d.soundOn!==false;port.juiceOn=d.juiceOn!==false;
    hooks?.options();
  }
  function hold(value){
    if(port.paused===value)return;
    port.paused=value;hooks.stop(value);
    if(value){
      if(!shade.open)shade.showModal();
      hooks.save();flush();
    }else{
      shade.close();title.textContent='已暂停';description.textContent='可继续当前游戏，或保存后返回游乐场。';window.focus();
    }
  }
  function problem(text){
    title.textContent='进度未保存';description.textContent=text;
    if(!shade.open)shade.showModal();
  }
  shade.addEventListener('cancel',e=>{e.preventDefault();if(!leaving)post('pierResume')});
  shade.querySelector('button').onclick=()=>{if(!leaving)post('pierResume')};
  shade.querySelector('[data-return]').onclick=()=>post('back');
  addEventListener('message',e=>{
    const d=e.data;
    if(e.source!==parent||d?.channel!==channel||(d.game&&d.game!==game))return;
    if(d.kind==='init'&&!started){
      started=true;clearInterval(handshake);
      if(d.data){
        try{
          const raw=JSON.parse(d.data);
          if(raw.game!==game||raw.v!==1||!raw.slots)throw Error('bad envelope');
          for(const [k,v] of Object.entries(raw.slots)){
            if(!own.test(k)||typeof v!=='string')throw Error('bad slot');
            slots[k]=v;
          }
        }catch{
          problem('旧记录无法读取，原记录已保留。请返回游乐场。');
          shade.querySelector('button').hidden=true;
          return;
        }
      }
      options(d);
      try { run(); } catch (error) {
        if(game!=='overdrive')throw error;
        console.error(error);
        title.textContent='战场未能启动';
        description.textContent='请确认显卡支持 WebGL 2，再从游乐场重试。存档已保留。';
        shade.querySelector('button').hidden=true;
        shade.querySelector('[data-return]').textContent='返回游乐场';
        shade.showModal();post('unavailable');
      }
      return;
    }
    if(!hooks)return;
    if(d.kind==='options')options(d);
    if(d.kind==='pause'&&!leaving)hold(true);
    if(d.kind==='resume'&&!leaving)hold(false);
    if(d.kind==='leave'){
      leaving=true;port.paused=true;hooks.stop(true);hooks.save();flush(true);
    }
    if(d.kind==='saved'&&d.seq===pending){
      if(!d.ok){
        leaving=false;hold(true);problem('请检查可用空间，再点返回重试。');
      }else if(leaving){
        if(dirty)flush();else post('left');
      }
    }
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&hooks&&!leaving){hooks.save();flush()}});
  addEventListener('pagehide',()=>{if(hooks&&!leaving){hooks.save();flush()}});
  if(parent===window){title.textContent='请从游乐场进入';description.textContent='在黑海岸终端的休闲工坊中选择此游戏。';shade.querySelectorAll('button').forEach(b=>b.hidden=true);shade.showModal();return}
  handshake=setInterval(()=>post('hello'),400);
  post('hello');
}
