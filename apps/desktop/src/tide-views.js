'use strict';
// Full window views have their own input scope. Intercept shortcuts before the home and game routers.
window.TideViews=(()=>{
  const stack=[];
  const active=()=>stack.at(-1);
  window.addEventListener('keydown',e=>{
    const v=active();if(!v?.el.open)return;
    e.stopImmediatePropagation();
    if(e.isComposing||e.key==='Process')return;
    if(v.key?.(e))return;
    if(e.key==='Escape'){e.preventDefault();if(!e.repeat)v.close()}
  },true);
  function show(id,label){
    if(stack.some(x=>x.el.id===id))return;
    const el=document.createElement('dialog'),control=new AbortController(),prev=document.activeElement;
    el.id=id; el.className='ts-view';el.setAttribute('aria-label',label);el.tabIndex=-1;
    const signal=control.signal,view={el,signal,visible:()=>active()===view&&!document.hidden&&!document.documentElement.hasAttribute('data-window-hidden'),
      close(){if(el.open)el.close();clean()},
      listen(node,key,fn,opts){node.addEventListener(key,fn,{...opts,signal})}};
    function clean(){
      if(signal.aborted)return;
      control.abort();
      stack.splice(stack.indexOf(view),1);el.remove();
      if(!stack.length)document.documentElement.removeAttribute('data-ts-view');
      if(prev?.isConnected)prev.focus({preventScroll:true});
      active()?.resume?.();
    }
    el.addEventListener('close',clean,{once:true});
    view.listen(el,'cancel',e=>{e.preventDefault();view.close()});
    active()?.pause?.();
    stack.push(view);document.body.append(el);document.documentElement.setAttribute('data-ts-view','');
    el.showModal();
    const update=()=>view.visible()?view.resume?.():view.pause?.();
    view.listen(document,'visibilitychange',update);
    const observer=new MutationObserver(update);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-window-hidden']});
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    return view;
  }
  const reduced=()=>window.ShoreKinetics?.isReduced?.()||window.ShoreKinetics?.isOff?.()||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const roster=()=>window.__BS_CONTROL__?.getSnapshot()?.characters||[];
  const portrait=async c=>{const src=await window.__BS_CONTROL__.portrait(c);return /^data:image\/(?:png|webp|jpeg|svg\+xml);base64,/i.test(src)?src:''};
  const assign=async c=>{
    if(!roster().some(x=>x.id===c.id))return false;
    try{return !!await window.__BS_CONTROL__.setCharacter(c.id,c.name)}catch{return false}
  };
  return {show,reduced,roster,portrait,assign};
})();
