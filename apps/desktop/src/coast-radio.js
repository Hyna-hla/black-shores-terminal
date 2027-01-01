'use strict';
// Both windows use the same catalogue. Only the pet window owns the audio element.
window.CoastRadio = (() => {
  const added = [{"id":"ferry","name":"末班渡轮","en":"Last Ferry","style":"城市流行","bpm":104,"beats":4,"measures":36,"duration":83.0769,"peaks":[70,76,74,74,74,77,70,75,75,76,79,85,83,76,83,77,79,77,81,82,78,79,79,77,69,79,77,72,86,82,83,77,78,73,76,86,82,65,81,76,82,86,83,81,83,81,84,86,85,88,82,66,67,67,78,46,8],"cover":"../../src/landscapes/deck.png"},{"id":"lime","name":"青柠汽水","en":"Lime Soda","style":"波萨诺瓦","bpm":88,"beats":4,"measures":34,"duration":92.7273,"peaks":[73,71,74,69,75,71,73,83,82,82,83,82,81,81,83,83,85,85,83,83,82,74,80,72,73,81,67,82,76,77,81,70,83,74,77,77,77,78,77,75,82,85,84,86,86,85,83,87,83,87,86,87,85,82,66,24,8],"cover":"../../src/landscapes/garden.png"},{"id":"osmanthus","name":"桂雨入弦","en":"Osmanthus Rain","style":"江南丝竹","bpm":76,"beats":4,"measures":34,"duration":107.3684,"peaks":[72,68,74,68,67,66,70,85,81,80,80,69,59,82,69,74,83,78,76,73,77,69,75,74,75,83,76,88,72,72,79,62,86,82,81,79,77,86,68,84,73,65,78,68,75,78,73,88,81,86,82,74,74,82,78,38,8],"cover":"mist.webp"},{"id":"relay","name":"流星接力","en":"Star Relay","style":"液态鼓打贝斯","bpm":168,"beats":4,"measures":64,"duration":91.4286,"peaks":[73,74,72,70,70,71,70,73,84,82,85,81,84,79,78,82,83,79,83,81,83,76,77,73,78,76,77,76,79,83,81,75,79,78,79,77,72,81,74,82,87,84,85,79,86,82,80,82,84,81,87,83,86,75,67,70,27],"cover":"beacon.png"},{"id":"lantern","name":"灯塔守夜人","en":"Beacon Keeper","style":"电影管弦","bpm":84,"beats":4,"measures":36,"duration":102.8571,"peaks":[68,70,72,66,67,68,68,81,77,73,79,73,78,80,77,83,80,79,79,76,79,74,82,80,71,84,80,82,78,85,87,79,74,74,74,77,71,73,80,84,83,85,83,80,84,82,86,80,86,87,80,66,66,65,71,20,8],"cover":"../../src/landscapes/coast.png"},{"id":"raincheck","name":"雨停之前","en":"Rain Check","style":"低保真嘻哈","bpm":72,"beats":4,"measures":34,"duration":113.3333,"peaks":[67,76,76,73,69,74,74,80,80,85,73,80,84,79,84,81,84,77,77,86,75,75,79,75,76,78,72,74,73,69,80,73,75,73,69,80,72,74,80,78,80,80,87,86,80,83,82,83,84,85,82,84,82,89,74,42,8],"cover":"shores.png"},{"id":"alley","name":"石板巷舞会","en":"Rue des Pavés","style":"法式手风琴","bpm":116,"beats":3,"measures":56,"duration":86.8966,"peaks":[66,66,69,68,75,86,83,82,81,82,82,80,83,81,79,81,83,79,79,82,78,75,78,78,77,78,79,74,82,77,81,76,75,75,77,75,70,81,87,83,82,86,84,84,84,88,83,87,84,84,81,81,79,73,66,60,8],"cover":"rinascita.jpg"},{"id":"pixel","name":"像素潮汐","en":"Pixel Tide","style":"八位芯片","bpm":140,"beats":4,"measures":56,"duration":96.0,"peaks":[73,74,73,75,83,86,83,86,77,78,78,78,81,83,82,80,78,78,77,76,74,78,78,79,79,82,80,80,80,80,74,79,80,81,77,79,77,89,85,87,85,83,81,84,83,84,84,83,83,87,85,85,85,73,70,71,27],"cover":"../../src/landscapes/coast.png"},{"id":"velvet","name":"蓝丝绒席","en":"Blue Velvet","style":"冷爵士","bpm":92,"beats":4,"measures":36,"duration":93.913,"peaks":[59,67,69,70,68,60,75,83,82,83,72,66,81,81,80,77,79,87,76,64,59,50,51,65,71,52,53,48,81,88,86,71,68,72,71,68,67,60,84,85,86,84,74,77,82,84,73,83,83,86,73,67,63,50,63,8,8],"cover":"../../src/landscapes/deck.png"},{"id":"sunroad","name":"沿海公路","en":"Coast Highway","style":"独立摇滚","bpm":124,"beats":4,"measures":52,"duration":100.6452,"peaks":[71,73,74,71,74,81,83,84,82,82,80,81,79,75,81,81,81,77,70,71,71,71,71,72,71,70,75,75,74,75,77,81,80,83,81,80,82,81,81,80,86,87,86,81,82,81,83,81,79,86,85,85,78,68,66,62,8],"cover":"../../src/landscapes/coast.png"},{"id":"salt","name":"盐与松木","en":"Salt and Pine","style":"凯尔特民谣","bpm":110,"beats":4,"measures":44,"duration":96.0,"peaks":[71,71,71,72,72,78,82,79,85,84,79,80,81,80,81,83,84,82,84,84,78,81,83,78,79,78,79,80,76,79,79,77,81,80,75,81,75,77,76,87,85,85,89,84,81,83,84,81,85,85,86,86,86,86,81,54,8],"cover":"../../src/landscapes/garden.png"},{"id":"neon","name":"霓虹潜航","en":"Neon Dive","style":"合成器浪潮","bpm":100,"beats":4,"measures":44,"duration":105.6,"peaks":[73,73,75,71,73,81,83,84,83,83,82,80,80,83,82,82,84,81,78,73,74,77,76,75,78,77,81,79,75,82,77,80,77,70,72,72,72,72,68,87,85,86,86,84,83,84,83,85,84,87,84,81,68,70,71,57,8],"cover":"beacon.png"},{"id":"sunroom","name":"午后三点","en":"Three PM","style":"指弹木吉他","bpm":82,"beats":4,"measures":32,"duration":93.6585,"peaks":[65,68,67,68,68,65,67,70,82,80,77,79,76,79,78,81,80,80,83,81,86,69,41,83,82,83,85,82,60,49,81,87,75,73,74,69,82,83,79,85,82,83,77,84,83,80,87,86,83,83,69,70,60,66,34,8,8],"cover":"../../src/landscapes/garden.png"},{"id":"prism","name":"棱镜派对","en":"Prism Club","style":"迪斯科放克","bpm":116,"beats":4,"measures":46,"duration":95.1724,"peaks":[76,77,78,79,76,81,81,83,81,86,80,82,81,80,84,84,84,86,84,79,80,81,82,84,80,78,76,76,79,75,79,79,76,81,75,85,86,85,84,87,84,90,85,85,86,85,84,85,84,81,81,78,80,81,83,59,8],"cover":"rinascita.jpg"},{"id":"tango","name":"红帆舞步","en":"Scarlet Sail","style":"探戈","bpm":108,"beats":4,"measures":40,"duration":88.8889,"peaks":[62,71,73,74,68,72,68,70,67,75,76,79,79,76,81,80,82,81,80,81,78,78,76,68,75,77,85,89,74,74,78,84,81,86,77,71,70,74,74,69,83,85,82,82,81,76,74,81,81,88,88,77,71,63,67,38,8],"cover":"../../src/landscapes/deck.png"},{"id":"deep","name":"水下花园","en":"Pelagic Bloom","style":"深浩室","bpm":120,"beats":4,"measures":56,"duration":112.0,"peaks":[75,74,75,73,72,72,73,74,82,84,84,85,82,82,83,83,84,83,84,84,78,80,76,80,76,80,79,80,80,80,79,80,77,80,80,81,77,78,74,77,75,86,86,87,85,86,84,86,86,86,86,85,83,68,69,68,8],"cover":"mist.webp"},{"id":"dust","name":"远星驿站","en":"Dust Station","style":"西部原声","bpm":94,"beats":4,"measures":40,"duration":102.1277,"peaks":[67,65,63,70,72,70,73,73,80,87,86,80,80,79,81,83,82,85,72,84,72,76,78,79,68,68,69,67,76,82,83,79,79,74,75,80,73,78,80,76,89,89,84,81,79,81,85,85,86,77,85,78,64,61,64,63,8],"cover":"shores.png"},{"id":"frost","name":"霜落琴键","en":"First Frost","style":"新古典钢琴","bpm":68,"beats":4,"measures":30,"duration":105.8824,"peaks":[64,70,65,73,85,72,68,82,75,84,71,80,71,82,69,80,84,83,72,72,79,80,66,79,83,80,68,86,82,80,69,70,72,70,72,76,69,64,86,86,84,76,79,83,79,69,86,82,80,83,87,84,80,76,58,11,8],"cover":"mist.webp"},{"id":"palm","name":"椰影小岛","en":"Palm Island","style":"雷鬼","bpm":80,"beats":4,"measures":34,"duration":102.0,"peaks":[76,76,76,75,75,75,77,83,84,81,84,82,83,83,85,83,79,81,79,82,78,80,80,80,80,79,78,76,76,77,76,77,79,74,74,72,69,75,71,67,83,85,87,84,86,85,84,86,86,84,82,85,84,83,68,22,8],"cover":"../../src/landscapes/coast.png"},{"id":"aurora","name":"极光眠海","en":"Aurora Drift","style":"太空氛围","bpm":64,"beats":4,"measures":30,"duration":112.5,"peaks":[76,70,74,65,75,70,80,80,82,77,81,85,86,83,83,80,79,81,79,75,67,77,57,76,64,80,77,75,76,81,80,77,80,82,82,76,83,83,86,81,84,87,89,85,85,83,83,82,85,77,67,67,58,73,32,8,8],"cover":"beacon.png"}];
  const originals = [
    {id:'dusk',style:'钢琴夜曲',bpm:76,duration:111.06},
    {id:'harbor',style:'三拍圆舞曲',bpm:102,duration:91.65}
  ];
  const info=originals.concat(added);
  const modeKey='omni-shore-play-mode';
  const pad=n=>String(n).padStart(2,'0');
  const clock=n=>Math.floor(n/60)+':'+pad(Math.floor(n%60));

  // Both windows sample the same finite exponential. Its integral gives the
  // label angle without accumulating a different error at 60 and 120 Hz.
  const k=2.65,omega0=.74,up=.6,down=.9,pitchUp=.45;
  const progress=(t,duration)=>Math.expm1(-k*Math.min(duration,Math.max(0,t)))/Math.expm1(-k*duration);
  function rotation(from,to,t,duration){
    const elapsed=Math.min(duration,Math.max(0,t));
    const area=(elapsed+Math.expm1(-k*elapsed)/k)/-Math.expm1(-k*duration);
    return {
      omega:t>=duration?to:from+(to-from)*progress(elapsed,duration),
      angle:from*elapsed+(to-from)*area+to*Math.max(0,t-duration),
    };
  }
  const manualRate=omega=>Math.max(.5,Math.min(1.5,omega/omega0));
  const mediaQuery=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduced=()=>mediaQuery?.matches||['off','reduced'].includes(document.documentElement.dataset.motion);
  let channel,owner,pendingAudio,petContext,busScript,lastTurn,lastRate=null;
  if(window.BroadcastChannel&&(window.petAPI||window.settingsAPI)){
    try { channel=new window.BroadcastChannel('shore-radio-vinyl'); } catch {}
  }
  if(channel){
    channel.onmessage=({data})=>{
      if(window.petAPI){
        if(data?.rate===null||Number.isFinite(data?.rate))owner?.manual(data.rate);
      }else if(typeof data?.playing==='boolean'&&Number.isFinite(data.at)){
        lastTurn=data;
      }
    };
    window.addEventListener('pagehide',e=>{
      if(lastRate!==null)drive(null);
      if(!e.persisted)channel.close();
    });
  }
  function drive(omega){
    const rate=omega===null?null:manualRate(omega);
    if(rate===lastRate)return;
    lastRate=rate;
    channel?.postMessage({rate});
  }
  function startedAt(playing,now){
    const time=lastTurn?.at-performance.timeOrigin;
    return lastTurn?.playing===playing&&Math.abs(now-time)<1000?time:now;
  }
  const vinyl=Object.freeze({k,omega0,up,down,rotation,drive,startedAt});

  function route(node,output){
    const shared=window.ShoreAudio;
    if(!shared){
      busScript?.addEventListener('load',()=>route(node,output),{once:true});
      return;
    }
    const ac=node.context;
    if(shared.getContext(ac)!==ac)return;
    // Preserve the original path if this host no longer uses a direct output.
    try {node.disconnect(ac.destination)} catch {return}
    node.connect(shared[output]);
  }

  // The floating window has no settings.html. Join its persistent mixer at
  // the first layer toggle, before the host allocates the master and layers.
  // Only that instance's first gain is observed, never AudioNode.prototype.
  function installPlayerBus(){
    if(!window.ShoreAudio&&document.currentScript?.src){
      busScript=document.createElement('script');
      busScript.src=new URL('shore-audio.js',document.currentScript.src).href;
      document.head.append(busScript);
    }
    let attached=false;
    window.petAPI.onAmbient((op,kind)=>{
      if(attached||op!=='toggle'||!['waves','rain','chime'].includes(kind)||!petContext)return;
      let ac;
      try {ac=petContext()} catch {return}
      const create=ac.createGain,own=Object.hasOwn(ac,'createGain');
      function restoreGain(){
        if(ac.createGain!==capture)return;
        if(own)ac.createGain=create;else delete ac.createGain;
      }
      function capture(){
        restoreGain();
        const master=create.call(ac);
        attached=true;
        queueMicrotask(()=>route(master,'lowpass'));
        return master;
      }
      ac.createGain=capture;
      setTimeout(restoreGain,0);
    });
  }

  // The pinned desktop dial creates one detached Audio and keeps it private.
  // Capture only that construction, during its first IPC command. restore()
  // confirms the catalogue before attaching anything to the instance.
  if(window.petAPI?.onMusic&&window.Audio&&window.HTMLMediaElement){
    const createVoice=window.createVoicePlayer;
    if(createVoice)window.createVoicePlayer=function(options){
      window.createVoicePlayer=createVoice;
      petContext=options.context; // Borrow the renderer's lazy clock, never create another one.
      return createVoice(options);
    };
    if(window.petAPI.onAmbient)installPlayerBus();
    window.petAPI.onMusic(op=>{
      if(owner){
        if(op==='toggle')owner.brake();
        return;
      }
      const Native=window.Audio;
      const capture=new Proxy(Native,{construct(target,args){
        window.Audio=Native;
        pendingAudio=Reflect.construct(target,args);
        return pendingAudio;
      }});
      window.Audio=capture;
      setTimeout(()=>{
        if(window.Audio===capture)window.Audio=Native;
        pendingAudio=null;
      },0);
    });
  }

  function attachPlatter(audio){
    const play=audio.play.bind(audio),pause=audio.pause.bind(audio);
    const volume=Object.getOwnPropertyDescriptor(window.HTMLMediaElement.prototype,'volume');
    volume.set.call(audio,0);
    let envelope,playing=false,braking=false,manual=null,level=0,frame=0,timer=0;
    let at=0,duration=0,from=1,to=1,fade=null;
    function connect(){
      if(envelope||!petContext)return;
      try{
        const ac=petContext();
        if(ac.state!=='running')return;
        const node=ac.createGain();
        node.gain.value=0;
        node.connect(ac.destination);
        ac.createMediaElementSource(audio).connect(node);
        envelope=node;
        fade=null;
        volume.set.call(audio,1);
        route(node,'master');
      }catch{} // A blocked device keeps the native element and its volume envelope.
    }
    function target(value,tau){
      level=value;
      if(envelope)envelope.gain.setTargetAtTime(value,envelope.context.currentTime,tau);
      else if(tau>.01)fade={from:volume.get.call(audio),at:performance.now(),tau};
      else {fade=null;volume.set.call(audio,value)}
    }
    function setRate(value){
      const quiet=reduced();
      if(!quiet&&audio.preservesPitch!==false)audio.preservesPitch=false;
      const rate=quiet?1:value;
      if(audio.playbackRate!==rate)audio.playbackRate=rate;
    }
    function tick(){
      frame=0;
      const now=performance.now(),elapsed=(now-at)/1000;
      if(fade){
        const decay=Math.exp((fade.at-now)/(1000*fade.tau));
        volume.set.call(audio,decay<.001?level:level+(fade.from-level)*decay);
        if(decay<.001)fade=null;
      }
      setRate(manual??(from+(to-from)*progress(elapsed,duration)));
      if(fade||(!reduced()&&elapsed<duration))frame=requestAnimationFrame(tick);
    }
    function spin(on){
      if(frame)cancelAnimationFrame(frame);
      clearTimeout(timer);
      at=performance.now();
      from=on ? .94 : audio.playbackRate;
      to=on?1:.85;
      duration=on?pitchUp:down;
      manual=null;
      channel?.postMessage({playing:on,at:performance.timeOrigin+at});
      tick();
      // The pet may stop receiving frames while the control centre is closed.
      timer=setTimeout(()=>{
        if(on){if(manual===null)setRate(1)}
        else {setRate(.85);stop()}
      },duration*1000);
    }
    function stop(){
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      frame=0;playing=braking=false;manual=fade=null;
      pause();
      target(0,.008);
    }
    function brake(){
      if(!playing)return;
      playing=false;braking=true;
      target(0,.12);
      spin(false);
    }
    function syncRate(){
      if(reduced())manual=null;
      if(frame)cancelAnimationFrame(frame);
      if(playing||braking)tick();else setRate(1);
    }
    mediaQuery?.addEventListener('change',syncRate);
    new MutationObserver(syncRate).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
    window.addEventListener('pagehide',stop);
    audio.addEventListener('error',stop);
    audio.addEventListener('ended',()=>{playing=false},true);
    // Keep the dial's level, duck, seek and shuffle protocol intact. Its old
    // 150 ms pause callback must not truncate the 900 ms braking envelope.
    Object.defineProperties(audio,{
      volume:{get:()=>level,set:value=>{if(!braking&&value!==level)target(value,.008)}},
      pause:{value:()=>{if(!braking)stop()}},
      play:{value:()=>{
        const start=!playing;
        connect();
        playing=true;braking=false;
        const saved=Number(localStorage.getItem('omni-shore-volume')??38);
        target(Number.isFinite(saved)?Math.max(0,Math.min(1,saved/100)):.38,.15);
        if(start)spin(true);
        else if(fade&&!frame)tick();
        return play().catch(error=>{if(audio.paused)stop();throw error});
      }},
    });
    return {brake,manual(rate){
      if(!playing)return;
      manual=rate===null||reduced()?null:Math.max(.5,Math.min(1.5,rate));
      syncRate();
    }};
  }
  function restore(list){
    if(pendingAudio&&list[2]===added[0]&&pendingAudio.preload==='none'&&pendingAudio.onended){
      owner=attachPlatter(pendingAudio);
      pendingAudio=null;
    }
    const last=localStorage.getItem('omni-shore-song');
    return Math.max(0,list.findIndex(t=>t.id===last));
  }
  function phase(song,elapsed){
    return {rate:song.bpm,phase:(elapsed*song.bpm/60%2)*Math.PI*2};
  }
  const modes={all:'列表循环',shuffle:'随机漫游',one:'单曲循环'};
  const readMode=()=>{const m=localStorage.getItem(modeKey);return Object.hasOwn(modes,m)?m:'all'};
  const cycle={all:'shuffle',shuffle:'one',one:'all'};
  const paths={
    all:'M20 10V8a3 3 0 0 0-3-3H4m4-3L4 5l4 3M4 14v2a3 3 0 0 0 3 3h13m-4-3 4 3-4 3',
    shuffle:'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3',
    one:'M20 10V8a3 3 0 0 0-3-3H4m3-3L4 5l3 3M4 14v2a3 3 0 0 0 3 3h13m-3-3 3 3-3 3M10 11l2.5-2v6',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
    clear:'m6 6 12 12M6 18 18 6'
  };
  function icon(name){
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');
    svg.classList.add('coast-icon');path.setAttribute('d',paths[name]);svg.append(path);
    return svg;
  }
  // Track manual skips and observed playback changes in the shuffle bag.
  let bag=[],recent=[];
  function remember(i){
    if(recent[0]===i)return;
    recent=[i,...recent.filter(x=>x!==i)].slice(0,5);
    bag=bag.filter(x=>x!==i);
  }
  function nextIndex(current){
    remember(current);
    if(readMode()!=='shuffle')return (current+1)%info.length;
    if(!bag.length)bag=info.map((_,i)=>i).filter(i=>i!==current);
    const fresh=bag.filter(i=>!recent.includes(i));
    const pool=fresh.length?fresh:bag;
    const next=pool[Math.floor(Math.random()*pool.length)];
    remember(next);
    return next;
  }
  function advance(player,replay,current=restore(info)){
    if(readMode()==='one')return replay();
    if(readMode()==='shuffle'&&Number.isInteger(current))return player('select',nextIndex(current));
    return player('next');
  }
  function mount(d,studio,tracks){
    if(!studio || tracks.length!==info.length || d.querySelector('.coast-songs'))return;
    const $=s=>d.querySelector(s);
    const make=(tag,cls,text)=>{
      const el=document.createElement(tag);
      el.className=cls;
      if(text)el.textContent=text;
      return el;
    };
    const head=$('.musicHead');
    const count=make('span','coast-count');
    head.querySelector('h2').after(count);
    const mode=make('button','coast-mode');
    mode.type='button';
    const updateMode=()=>{
      const current=readMode();
      mode.dataset.mode=current;
      mode.replaceChildren(icon(current),modes[current]);
      mode.title='切换到'+modes[cycle[current]];
      mode.setAttribute('aria-label','当前'+mode.textContent+'，'+mode.title);
    };
    mode.onclick=()=>{
      localStorage.setItem(modeKey,cycle[readMode()]);
      updateMode();
    };
    updateMode();
    head.lastElementChild.before(mode);
    const list=make('section','coast-songs');
    list.setAttribute('aria-label','电台曲目');
    const filter=make('div','coast-filter');
    filter.setAttribute('role','search');
    const search=make('input','coast-search'),hits=make('span','coast-hits');
    const clear=make('button','coast-clear');
    clear.type='button';clear.title='清空搜索';clear.setAttribute('aria-label',clear.title);
    clear.append(icon('clear'));
    search.type='search';search.autocomplete='off';
    search.placeholder='搜索曲名、曲风或 BPM';
    search.setAttribute('aria-label',search.placeholder);
    search.setAttribute('aria-keyshortcuts','Control+f');
    hits.setAttribute('role','status');
    filter.append(icon('search'),search,clear,hits);
    const title=studio.querySelector('strong');
    const now=make('div','coast-now');
    const desk=make('div','coast-id');
    const style=make('span','coast-style'),tempo=make('span','coast-bpm');
    desk.append(style,tempo);
    title.setAttribute('aria-live','polite');
    title.before(now);
    now.append(title,desk);
    const code=studio.querySelector('small');
    const caption=make('div','coast-caption'),deck=$('.to-turntable');
    deck.querySelector('.to-drive').before(caption);
    const eq=$('.to-eq'),timeline=$('.timeline input'),gain=$('.trackGain input');
    const host=document.getElementById('radio');
    const play=$('.to-play'),prev=$('.to-prev'),next=$('.to-next');
    play.autofocus=true;
    for(const [button,key] of [[play,'Space'],[prev,'ArrowLeft'],[next,'ArrowRight']]){
      button.setAttribute('aria-keyshortcuts',key);
    }
    deck.setAttribute('aria-label','黑胶唱机');
    studio.setAttribute('aria-label','播放控制与曲目');
    const meter=Array.from(eq.querySelectorAll('i'));
    eq.setAttribute('aria-hidden','true');
    // Keep the waveform, native seek control and transport together, above the scrollable queue.
    studio.querySelector('.to-mix').after(filter,list);
    const editions=[];
    tracks.forEach((t,i)=>{
      const clockTag=make('span','coast-time',clock(info[i].duration));
      const subtitle=t.querySelector('small');
      const en=subtitle.textContent;
      editions.push(en);
      subtitle.textContent=info[i].style+' · '+en;
      t.title=t.querySelector('b').textContent+' / '+en+' · '+info[i].style+' · '+clockTag.textContent;
      t.lastElementChild.before(clockTag);
      t.querySelector('i').after(make('span','coast-num',pad(i+1)));
      list.append(t);
    });
    const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
    const names=tracks.map((t,i)=>normalize(t.title+' '+info[i].bpm+' BPM'));
    const empty=make('p','coast-empty','没有匹配的曲目，试试其他曲名或曲风');
    list.append(empty);
    let active=-1,lastProgress=-1;
    next.addEventListener('click',e=>{
      if(readMode()!=='shuffle')return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const current=active>=0?active:restore(info);
      window.settingsAPI?.music('select',nextIndex(current));
    },true);
    function filterSongs(){
      const words=normalize(search.value).split(/\s+/);
      let n=0;
      tracks.forEach((t,i)=>{
        t.hidden=!words.every(word=>names[i].includes(word));
        if(!t.hidden)n++;
      });
      clear.hidden=!search.value;
      empty.hidden=n>0;hits.textContent=n+' 首';
      list.scrollTop=0;
      if(!search.value)reveal();
    }
    function resetSearch(){
      search.value='';filterSongs();search.focus({preventScroll:true});
    }
    clear.onclick=resetSearch;
    search.oninput=filterSongs;
    // Use the existing buttons for every skip, including shuffle. Keep native
    // text editing, range adjustments and the platter's directional gestures.
    d.addEventListener('keydown',e=>{
      if(!d.open||e.defaultPrevented||e.isComposing||e.keyCode===229||e.altKey||e.shiftKey)return;
      if(e.ctrlKey||e.metaKey){
        if(e.key.toLowerCase()==='f'){
          e.preventDefault();e.stopPropagation();search.focus();search.select();
        }
        return;
      }
      if(e.key==='Escape'){
        e.preventDefault();e.stopPropagation();
        if(!e.repeat)d.close();
        return;
      }
      if(e.target.closest('input,textarea,select,[contenteditable],.to-vinyl'))return;
      const space=e.key===' ';
      if(space&&e.target.closest('button:not(.to-play,.to-prev,.to-next)'))return;
      const action=space?play:e.key==='ArrowLeft'?prev:e.key==='ArrowRight'?next:null;
      if(!action)return;
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)action.click();
    });
    search.onkeydown=e=>{
      if(e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      if(e.key==='Escape'&&search.value){e.preventDefault();e.stopPropagation();resetSearch()}
      if(e.key==='ArrowDown'||e.key==='Enter'){
        e.preventDefault();tracks.find(t=>!t.hidden)?.focus();
      }
    };
    filterSongs();
    function reveal(animate=false){
      if(active<0||tracks[active].hidden||!d.open||!list.clientHeight)return;
      const t=tracks[active],top=t.offsetTop,bottom=top+t.offsetHeight;
      if(top>=list.scrollTop&&bottom<=list.scrollTop+list.clientHeight)return;
      const still=matchMedia('(prefers-reduced-motion: reduce)').matches||
        ['off','reduced'].includes(document.documentElement.dataset.motion);
      list.scrollTo({top:top-(list.clientHeight-t.offsetHeight)/2,behavior:animate&&!still?'smooth':'instant'});
    }
    // The audio owner already publishes the seek position on the range. No polling or second clock.
    function progress(){
      const value=Math.max(0,Math.min(1,Number(timeline.value)/Number(timeline.max)||0));
      const time=timeline.previousElementSibling.textContent+' / '+timeline.nextElementSibling.textContent;
      if(timeline.getAttribute('aria-valuetext')!==time)timeline.setAttribute('aria-valuetext',time);
      if(value===lastProgress)return;
      const head=Math.floor(value*meter.length);
      if(head!==Math.floor(lastProgress*meter.length)){
        meter.forEach((bar,i)=>bar.classList.toggle('played',i<head));
      }
      lastProgress=value;
      eq.style.setProperty('--played',value*100+'%');
    }
    const seekObserver=new MutationObserver(progress);
    timeline.addEventListener('input',progress);
    // Paint immediately while the audio window acknowledges the volume change.
    gain.addEventListener('input',()=>{gain.nextElementSibling.textContent=gain.value+'%'});
    function update(){
      if(!d.open){active=lastProgress=-1;seekObserver.disconnect();return}
      const playing=host.classList.contains('playing');
      d.dataset.playing=String(playing);
      code.textContent=playing?'正在播放':'已暂停';
      const index=tracks.findIndex(t=>t.getAttribute('aria-pressed')==='true');
      if(index<0 || index===active)return;
      const changed=active>=0;
      if(!changed){
        seekObserver.observe(timeline,{attributes:true,attributeFilter:['style','disabled']});
        seekObserver.observe(timeline.nextElementSibling,{childList:true});
      }
      active=index;
      remember(index);
      const data=info[index];
      count.textContent=pad(index+1)+' / '+pad(tracks.length);
      caption.textContent=editions[index];
      style.textContent=data.style;tempo.textContent=data.bpm+' BPM';
      const peaks=data.peaks||Array.from(host.querySelectorAll('.bars i'),el=>parseFloat(el.style.height));
      meter.forEach((el,i)=>{
        if(!el.dataset.base)el.dataset.base=el.style.height;
        const peak=peaks[Math.floor(i*peaks.length/meter.length)];
        el.style.height=Number.isFinite(peak)?Math.max(10,Math.min(90,(peak-52)*2.35))+'%':el.dataset.base;
      });
      lastProgress=-1;progress();reveal(changed);
    }
    new ResizeObserver(()=>reveal()).observe(list);
    const obs=new MutationObserver(update);
    tracks.forEach(t=>obs.observe(t,{attributes:true,attributeFilter:['aria-pressed']}));
    obs.observe(d,{attributes:true,attributeFilter:['open']});
    obs.observe(host,{attributes:true,attributeFilter:['class']});
    list.addEventListener('keydown',e=>{
      if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const shown=tracks.filter(t=>!t.hidden);
      const i=shown.indexOf(e.target);
      if(i<0)return;
      if(i===0&&e.key==='ArrowUp'){e.preventDefault();search.focus();return}
      const j=({ArrowDown:Math.min(i+1,shown.length-1),ArrowUp:Math.max(i-1,0),Home:0,End:shown.length-1})[e.key];
      if(j==null)return;
      e.preventDefault();
      e.stopPropagation();
      shown[j].focus();
    });
    update();
  }
  return Object.freeze({added,restore,phase,advance,nextIndex,remember,mount,vinyl,duration:i=>info[i]?.duration||0});
})();
