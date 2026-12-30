'use strict';
const $=s=>document.querySelector(s),actor=$('#actor'),statusText=$('p');
let current='',token='',rev=0,timer,closed=false;
async function call(route,extra={}){
  const r=await fetch('/'+route,{method:'POST',headers:{'X-Screen':token,...extra},signal:AbortSignal.timeout(9500)});
  if(!r.ok)throw Error();
  return r.json();
}
function end(){
  if(closed)return;
  closed=true;clearTimeout(timer);token='';
  $('section').hidden=true;actor.removeAttribute('rig');if(current)BotAvatar.undefine(current);
  $('h1').textContent='接力已结束';
  statusText.textContent='伙伴会回到电脑，下一次接力请使用新地址。';
}
async function poll(){
  try{
    const state=await call('state');
    if(closed)return;
    if(current!==state.id){
      const pack=await call('pack',{'X-Actor':state.id});
      if(closed)return;
      const old=current;current=state.id;
      BotAvatar.define(current,pack);
      $('section').hidden=false;
      const ready=new Promise((resolve,reject)=>{
        const ac=new AbortController();
        const timeout=setTimeout(()=>{ac.abort();reject(Error('timeout'))},12500);
        const done=()=>{clearTimeout(timeout);ac.abort();resolve()};
        for(const event of ['load','avatar-fallback'])actor.addEventListener(event,done,{signal:ac.signal});
      });
      actor.setAttribute('rig',current);
      if(old)BotAvatar.undefine(old);
      $('h1').textContent=state.name;
      await ready;
      if(closed)return;
      await call('ready');
      actor.play('greet');
      statusText.textContent='点一下伙伴，让它看看你';
    }
    if(state.rev!==rev){rev=state.rev;actor.play(state.clip)}
    if(!closed)timer=setTimeout(poll,2300);
  }catch{end()}
}
$('form').onsubmit=async e=>{
  e.preventDefault();const b=$('form button');b.disabled=true;
  try{
    token=(await call('pair',{'X-Code':$('input').value.trim()})).token;
    $('input').value='';$('form').hidden=true;statusText.textContent='正在过来…';await poll();
  }catch{b.disabled=false;statusText.textContent='配对码错误或已过期，请查看电脑上的接力状态。'}
};
$('#pet').onclick=actor.onclick=()=>{actor.play('happy');statusText.textContent='我在呢。'};
$('#leave').onclick=async()=>{try{await call('return')}finally{end()}};
addEventListener('pagehide',()=>{if(token)fetch('/return',{method:'POST',headers:{'X-Screen':token},keepalive:true}).catch(()=>{})});

