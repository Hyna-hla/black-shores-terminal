(() => {
  const doc=document.documentElement,theme=document.getElementById('theme');
  const places={shores:'黑海岸 · 余晖',beacon:'黑海岸 · 星轨',mist:'氤柔水境',rinascita:'黎那汐塔'};
  const landscape=document.getElementById('btnBg');
  const caption=document.createElement('span');
  caption.className='place-name';
  caption.innerHTML='<svg viewBox="0 0 24 24"><path d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/></svg><span></span>';
  document.querySelector('.shell').prepend(caption);
  const shell=document.querySelector('.shell');
  const sceneButton=document.getElementById('stageScene');
  const backdrop=document.createElement('div');
  backdrop.className='backdrop';
  backdrop.setAttribute('aria-hidden','true');
  shell.prepend(backdrop);
  const sceneKey = () => 'omni-backdrop-' + doc.dataset.theme;
  const positionKey = (id) => 'omni-position-' + id;
  const hasScene=id=>Object.prototype.hasOwnProperty.call(places,id);
  function focus(id) {
    const stored=localStorage.getItem(positionKey(id));
    return stored!==null && /^\d{1,3}$/.test(stored) && Number(stored)<=100 ? Number(stored) : null;
  }
  function frame(position) {
    if(position==null) doc.style.removeProperty('--position');
    else doc.style.setProperty('--position',Math.max(0,Math.min(100,position))+'%');
  }
  function applyScene(id,position) {
    if(!hasScene(id)) id=doc.dataset.theme==='light'?'mist':'shores';
    const previous=doc.dataset.sky;
    if(previous && previous!==id && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
      const old=document.createElement('div');
      old.dataset.sky=previous;
      old.style.setProperty('--position',getComputedStyle(backdrop).backgroundPositionX);
      backdrop.replaceChildren(old);
      const fade=old.animate([{opacity:1},{opacity:0}],{duration:270,easing:'ease-out'});
      fade.onfinish=()=>old.remove();
    }
    doc.dataset.sky=id;
    frame(position===undefined?focus(id):position);
    caption.lastChild.textContent=places[id];
    landscape.title='切换场景，当前为'+places[id];
    landscape.setAttribute('aria-label',landscape.title);
    sceneButton.setAttribute('aria-label',landscape.title);
    sceneButton.querySelector('.place-label').textContent=places[id];
  }
  function select(id,position) {
    if(!hasScene(id)) return;
    if(position===null) localStorage.removeItem(positionKey(id));
    else if(Number.isInteger(position)) localStorage.setItem(positionKey(id),String(position));
    localStorage.setItem(sceneKey(),id);
    applyScene(id);
  }
  window.landscapes={places,select,preview:applyScene,focus,frame,
    restore:()=>applyScene(localStorage.getItem(sceneKey())),
    defaultFocus:()=>parseFloat(getComputedStyle(doc).getPropertyValue('--focus'))};
  if(!landscape.dataset.action) {
    const keys=Object.keys(places);
    sceneButton.onclick=()=>landscape.click();
    landscape.onclick=()=>{
      select(keys[(keys.indexOf(doc.dataset.sky)+1)%keys.length]);
      window.petVoiceToast?.(places[doc.dataset.sky]);
    };
  }
  const setTheme=value=>{
    doc.dataset.theme=value;
    applyScene(localStorage.getItem(sceneKey()));
    window.AndroidAppearance?.useLightTheme(value==='light');
    theme.title=value==='dark'?'切换浅色':'切换深色';
    theme.setAttribute('aria-label',theme.title);
    const tint=document.querySelector('meta[name=theme-color]');
    if(tint) tint.content=getComputedStyle(doc).getPropertyValue('--stage-base').trim();
  };
  theme.innerHTML='<svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4.3 4.3l1.4 1.4m12.6 12.6 1.4 1.4M4.3 19.7l1.4-1.4M18.3 5.7l1.4-1.4"/></svg>'+
    '<svg class="moon" viewBox="0 0 24 24"><path d="M20 15a9 9 0 0 1-11-11A9 9 0 1 0 20 15Z"/><path d="M17 2v6m-3-3h6"/></svg>';
  function syncStage() {
    const visible=document.body.dataset.tab==='home' &&
      (!document.body.classList.contains('compact')||document.body.classList.contains('framing'));
    window.AndroidAppearance?.setStageVisible?.(visible);
  }
  setTheme(doc.dataset.theme||'dark');
  syncStage();
  new MutationObserver(syncStage).observe(document.body,{attributes:true,attributeFilter:['class','data-tab']});
  theme.onclick=()=>{
    setTheme(doc.dataset.theme==='dark'?'light':'dark');
    localStorage.setItem('omni-theme', doc.dataset.theme);
  };
  const mic=document.getElementById('quickVoice'),host=window.AndroidPet;
  window.refreshTerminal=()=>{
    if(document.hidden) return;
    window.updateGreeting?.();
    const on=!!host?.voiceOn?.();
    const floating=!!host?.isFloatingRunning?.();
    const name=window.wakeName();
    const floatButton=document.getElementById('floatQuick')||document.getElementById('btnFloat');
    floatButton.setAttribute('aria-pressed',String(floating));
    floatButton.querySelector('small').textContent=floating?'已悬浮':'悬浮窗';
    mic.setAttribute('aria-pressed',String(on));
    mic.querySelector('small').textContent=on?'嗨，'+name:'语音唤醒';
  };
  const old=window.onVoiceReply;
  let reset;
  window.onVoiceReply=(msg,listening)=>{
    old?.(msg,listening);
    clearTimeout(reset);mic.classList.add('hearing');
    reset=setTimeout(()=>mic.classList.remove('hearing'),2500);
  };
  function decorate() {
    document.querySelectorAll('input[type=range]').forEach(el=>{
      const percent=(Number(el.value)-Number(el.min))/(Number(el.max)-Number(el.min))*100;
      if(Number.isFinite(percent)) el.style.setProperty('--amount',percent+'%');
    });
    document.querySelectorAll('select:not([hidden])').forEach(source=>{
      const wrap=document.createElement('div');
      wrap.className='custom-list';
      source.after(wrap);source.hidden=true;
      const opener=document.createElement('button'),items=document.createElement('div');
      wrap.append(opener,items);items.hidden=true;
      const label=source.labels?.[0]?.textContent||source.getAttribute('aria-label')||'选择';
      items.setAttribute('role','radiogroup');
      items.setAttribute('aria-label',label);
      const update=()=>{
        source.closest('.wake-field')?.parentElement.classList.toggle('choosing',!items.hidden);
        opener.textContent=source.options[source.selectedIndex]?.textContent||'请选择';
        opener.setAttribute('aria-label',label+'，'+opener.textContent);
        opener.setAttribute('aria-expanded',String(!items.hidden));
        for(let i=0;i<items.children.length;i++) items.children[i].setAttribute('aria-checked',String(i===source.selectedIndex));
      };
      for(let i=0;i<source.options.length;i++){
        const option=document.createElement('button');items.append(option);
        option.setAttribute('role','radio');option.textContent=source.options[i].textContent;
        option.onclick=()=>{
          source.selectedIndex=i;items.hidden=true;update();
          source.dispatchEvent(new Event('change',{bubbles:true}));opener.focus({preventScroll:true});
        };
      }
      opener.onclick=()=>{items.hidden=!items.hidden;update();if(!items.hidden) items.scrollIntoView({block:'nearest'});};
      opener.disabled=source.disabled;update();
    });
  }
  new MutationObserver(records=>{
    if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1 && (n.matches('select,input[type=range]') || n.querySelector('select,input[type=range]'))))) decorate();
  }).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('input',decorate);
  document.addEventListener('click',()=>{decorate();});
  window.refreshTerminal();decorate();setInterval(window.refreshTerminal,1700);
})();
