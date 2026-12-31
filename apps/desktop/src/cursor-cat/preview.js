'use strict';

(() => {
  const canvas = document.getElementById('catPreview');
  const ctx = canvas.getContext('2d');
  const section = canvas.closest('.scroll');
  let scene, options, visible, frame, timer, deadline=0, lesson, practice, completion;
  const stage=canvas.parentElement;
  const demo=document.getElementById('catDemo'),label=demo.querySelector('span');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const stageHint=document.getElementById('catHint');
  const progress=document.getElementById('catProgress');
  const isPal=coat=>Object.hasOwn(PalRig.clips,coat);
  const caption={wish:'捧星 · 等它落回发夹',touch:'和你击掌',catch:'接住啦',drag:'松手，让星星飞回去',
    sit:'轻扫帽檐，摸摸她',pat:'再摸摸嘛',rainbow:'吐彩虹',shoo:'捂鼻',
    bubble:'移到泡泡上，碰破它',peek:'她一探头，就碰一碰她的脸',
    pop:'啪，泡泡破啦！',found:'找到菲比啦！',escape:'泡泡飞走了',miss:'这次躲过啦'};
  const gameStates=new Set(['bubble','peek','pop','found','escape','miss']);
  const palCaptions={
    pig:{touch:'按一下，+1',catch:'双蹄接住啦',drag:'跟着你走',pet:'呼噜呼噜…',
      boop:'按 +1',flip:'翻个肚皮',flop:'小幽灵飘走啦',hungry:'饿扁了',poke:'挠到痒痒肉了'},
    aemeath:{touch:'拍爪',catch:'抱住啦',drag:'牵着爪爪走',pet:'再摸摸嘛',
      console:'陪她玩一局',cool:'和小海豹吹吹风',leap:'蹦起来啦',stretch:'伸个懒腰'}
  };
  const petCaptions={
    lucille:{swat:'拍一下爪爪',catch:'双爪接住啦',guide:'松开左键，结束牵手',hiss:'耳朵压低了，轻轻移开指针',
      jump:'猫跳',laugh:'笑起来了',dance:'摇摆舞',curl:'准备睡觉',sleep:'轻移指针，唤醒露希尔'},
    yaya:{touch:'轻轻击掌',catch:'双手接住啦',guide:'松开左键，结束牵手',tea:'喝一口奶茶',jump:'跳起来啦',
      fish_cast:'抛竿',fish_wait:'等鱼儿上钩',fish_reel:'收线啦',fish_catch:'钓到啦',sway:'摇摆舞',cuddle:'捧脸舞'}
  };
  const catCaptions={push:'松开左键，让毛线球滚出去',pawBoth:'双爪扑住啦',hiss:'哈气',roll:'打个滚',
    stretch:'伸个懒腰',purr360:'转一圈',sleep:'移动指针，叫醒猫咪'};
  const centerY=(coat,h,scale)=>h/2+(['black','orange','maodie'].includes(coat)?39*scale:0);
  let lastHint='';
  const hidden=()=>document.hidden||document.documentElement.matches('[data-game-paused],[data-window-hidden]');
  function draw(time) {
    frame = 0;
    if (!scene || !visible || hidden()) return;
    if (time + .6 < deadline) { frame = requestAnimationFrame(draw); return; }
    const period = 1000 / options.fps;
    deadline = time - deadline > period ? time + period : deadline + period;
    if(lesson){
      if(!lesson.advance(time)){startPractice();return}
      progress.style.transform='scaleX('+lesson.age/lesson.end+')';
      if(lastHint!==lesson.hint)stageHint.textContent=lastHint=lesson.hint;
    }else{
      practice?.place(scene);
      scene.step(time);
    }
    if(practice){
      if(scene.practiced())confirmPractice();
      showPracticeHint();
    }else if(!lesson&&!scene.fixed&&!options.live){
      const state=scene.state;
      const reactions=scene.coat==='phoebe'?caption:palCaptions[scene.coat]||petCaptions[scene.coat]||catCaptions;
      const reaction=reactions[state];
      const hint=options.quiet&&state==='sit'?'坐一会':reaction||options.defaultHint;
      const low=!!(scene.cat.den||scene.cat.trip);
      if(low!==stage.hasAttribute('data-low'))stage.toggleAttribute('data-low',low);
      if(hint!==lastHint){
        stageHint.textContent=lastHint=hint;
        stage.dataset.reaction=String(!!reaction);
      }
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if(lesson){
      // Keep the recorded gesture in its original coordinate system across
      // resizes. Restarting midway loses the first half of a circle or grip.
      const w=canvas.width/devicePixelRatio,h=canvas.height/devicePixelRatio;
      const k=Math.min(1,w/scene.width,h/scene.height);
      ctx.save();ctx.translate((w-scene.width*k)/2,(h-scene.height*k)/2);ctx.scale(k,k);
    }
    if(practice?.drag)practice.draw(ctx,scene,time);
    scene.drawCat(ctx);
    if (scene.ball) scene.drawBall(ctx);
    if(lesson){lesson.draw(ctx);ctx.restore()}
    if(practice&&!practice.drag)practice.draw(ctx,scene,time);
    const rest=!lesson&&scene.restRate(time);
    if(rest)timer=setTimeout(wake,1000/Math.min(options.fps,rest)-8);
    else frame = requestAnimationFrame(draw);
  }
  function wake() {
    clearTimeout(timer);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function stopLesson(release=false){
    if(practice){
      clearTimeout(completion);
      if(practice.live)window.settingsAPI?.watchCursorPractice?.('');
      else if(scene?.coat==='phoebe'){
        scene.cat.interactivePreview=false;
        scene.x=scene.width/2;scene.y=scene.height/2;
        scene.cat.pointerMove(scene.x,scene.y,performance.now(),true);
      }
      practice=null;
      delete stage.dataset.practice;
      stageHint.removeAttribute('aria-live');
    }else{
      if(!lesson)return;
      if(isPal(lesson.scene.coat)&&(release||options.live))window.PalRenderer.release();
      lesson=scene=null;
    }
    delete stage.dataset.lesson;
    demo.title='演示后可以亲手试一试';
    demo.setAttribute('aria-pressed','false');
    label.textContent='演示'+CursorLesson.label(options.coat);
    stageHint.textContent=options.defaultHint;
    lastHint='';
  }
  function showPracticeHint(){
    const hint=practice.hint(scene);
    if(hint!==lastHint)stageHint.textContent=lastHint=hint;
  }
  function startPractice(){
    stopLesson();
    practice=new CursorPractice(options.coat,options.live);
    stage.dataset.practice='try';
    stageHint.setAttribute('aria-live','polite');
    demo.setAttribute('aria-pressed','true');
    demo.title='退出练习 (Esc)';
    label.textContent='退出练习';
    showPracticeHint();
    if(practice.live)window.settingsAPI?.watchCursorPractice?.(practice.coat);
    sync();
  }
  function confirmPractice(){
    if(!practice||practice.done)return;
    practice.done=true;
    stage.dataset.practice='done';
    label.textContent='完成';
    demo.title='结束练习 (Esc)';
    showPracticeHint();
    completion=setTimeout(()=>{stopLesson();sync()},1900);
  }
  window.settingsAPI?.onCursorPracticed?.(coat=>{
    if(practice?.live&&practice.coat===coat)confirmPractice();
  });
  demo.onclick=()=>{
    if(lesson||practice)stopLesson();
    else{
      delete stage.dataset.low;
      progress.style.transform='scaleX(0)';
      stage.dataset.lesson='true';
      demo.setAttribute('aria-pressed','true');
      label.textContent='结束演示';
      demo.title='结束演示 (Esc)';
      lesson=new CursorLesson(options.coat,canvas.clientWidth,canvas.clientHeight,options.size);
      scene=null;
    }
    sync();
  };
  // A manually requested desktop action replaces the guided example too.
  stage.closest('.paws').addEventListener('click',event=>{
    if((lesson||practice)&&options.live&&event.target.closest('.companion-actions button:not([aria-pressed])')){
      stopLesson();
      sync();
    }
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||(!lesson&&!practice)||e.defaultPrevented||document.querySelector('dialog[open],#v37-cmd-wrap.open'))return;
    e.preventDefault();e.stopPropagation();stopLesson();sync();
  });
  reduced.addEventListener('change',()=>{
    if(!options)return;
    if(reduced.matches)stopLesson();
    demo.hidden=!!(options.pin||options.quiet||options.paused||reduced.matches);
    sync();
  });
  function sync() {
    if (!options) return;
    const { live, coat, size } = options;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // A settings update can scroll or unhide this section before the
    // observer's first delivery. Read the actual clip on every resync.
    const box = canvas.getBoundingClientRect();
    const clip = section.getBoundingClientRect();
    visible = box.bottom > clip.top && box.top < clip.bottom && w > 0 && h > 0;
    if (!visible || (live&&!options.pin&&!lesson) || !w || !h || hidden() || options.paused) {
      if(!practice||!visible||hidden()||options.paused)stopLesson(true);
      window.CursorResources?.use();
      delete stage.dataset.low;
      clearTimeout(timer); cancelAnimationFrame(frame); frame=deadline=0;
      if(scene&&isPal(scene.coat))window.PalRenderer.release();
      scene = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const scale = Math.min(size / 100, h / 153, isPal(coat) ? Math.min(w/202,h/178) : coat==='phoebe' ? w/225 : coat==='lucille' ? w/135 : coat==='yaya' ? w/219 : 1);
    const redraw=!scene || (!lesson&&(scene.width!==w||scene.height!==h)) ||
      canvas.width!==Math.round(w*devicePixelRatio) || canvas.height!==Math.round(h*devicePixelRatio);
    if (redraw) {
      canvas.width = Math.round(w * devicePixelRatio);
      canvas.height = Math.round(h * devicePixelRatio);
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      if(lesson){
        scene=lesson.scene;
        wake();return;
      }
      const now = performance.now();
      if(scene?.coat===coat){
        // Changing window size or DPI should not restart a performance.
        const actor=scene.cat;
        scene.resize(w,h,scale);
        if(actor.motion&&!actor.interactivePreview&&!scene.down&&!scene.fixed&&!actor.den&&!actor.trip){
          const dx=w*.5-actor.px,dy=h*.5-actor.py;
          actor.x+=dx;actor.y+=dy;
          scene.x=actor.px=w*.5;scene.y=actor.py=h*.5;
          if(actor.action){actor.ax+=dx;actor.ay+=dy}
          actor.aim();
          if(actor.special?.seated){
            actor.anchorX=actor.px;actor.anchorY=actor.py;
            actor.tx+=dx;actor.ty+=dy;
          }
        }
      }else{
        if(scene&&isPal(scene.coat)&&!isPal(coat))window.PalRenderer.release();
        scene = new CursorCatScene(w, h, coat, scale, true);
        scene.input({ x: w * .5, y:centerY(coat,h,scale) }, now);
      }
    } else if(lesson){
      wake();return;
    } else if (scene.coat !== coat || scene.scale !== scale) {
      const switched = scene.coat !== coat;
      if(switched){
        // Start at the new rig's centre, even if the previous one was dragged
        // to a corner. A cat's origin is at its paws, not its torso.
        scene.x=w/2;
        scene.y=centerY(coat,h,scale);
        scene.coat=coat;
      }
      scene.resize(w,h,scale);
    }
    scene.loop = !practice&&options.loop;
    scene.autoFish = !practice&&options.fish;
    scene.phoebeSit=!practice&&options.sit;
    scene.setQuiet(options.quiet,performance.now());
    scene.pinTo(options.pin,options.corner,performance.now());
    if(redraw&&coat==='phoebe'){
      clearTimeout(timer);cancelAnimationFrame(frame);frame=deadline=0;
      draw(performance.now());return;
    }
    wake();
  }
  window.previewCompanion = (coat,action) => {
    stopLesson();
    if(!options?.live){
      const box=canvas.getBoundingClientRect(),clip=section.getBoundingClientRect();
      if(box.top<clip.top||box.bottom>clip.bottom)
        canvas.scrollIntoView({block:'nearest',behavior:'instant'});
    }
    sync();
    if (!scene || scene.coat !== coat) return;
    const now=performance.now();
    if(coat==='phoebe'||isPal(coat))scene.cat.interactivePreview=false;
    if(action!=='type')scene.input({x:scene.width/2,y:centerY(coat,scene.height,scene.scale)},now);
    scene.input({x:scene.x,y:scene.y,action},now);
    wake();
  };
  function pointer(event, action, delta) {
    if (!scene||lesson||(event.pointerType==='touch'&&!event.isPrimary)) return;
    const box = canvas.getBoundingClientRect();
    const x=(event.clientX-box.left)*scene.width/box.width,y=(event.clientY-box.top)*scene.height/box.height;
    if(scene.coat==='phoebe'||isPal(scene.coat))scene.cat.interactivePreview=!practice;
    scene.input({x:Math.max(0,Math.min(scene.width,x)),y:Math.max(0,Math.min(scene.height,y)),action,delta},performance.now());
    wake();
  }
  canvas.onpointermove = e => pointer(e);
  canvas.onpointerdown = e => {
    if(lesson){stopLesson();sync()}
    if (!e.isPrimary||!scene||e.button>2) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    pointer(e, ['left', 'both', 'right'][e.button]);
  };
  canvas.onpointerup = e => {if(e.isPrimary)pointer(e,'up')};
  canvas.onpointerleave=()=>{
    if(lesson||!scene||scene.down||scene.fixed||scene.cat.special?.seated||scene.cat.den||scene.cat.trip)return;
    if(isPal(scene.coat)||scene.coat==='phoebe')scene.cat.interactivePreview=false;
    else if(!['idle','walk','run','push','guide','swat','touch','catch','pawLeft','pawRight','pawBoth'].includes(scene.state))return;
    // Crossing the canvas edge must not count as a hit at its centre.
    if(gameStates.has(scene.state))return;
    const x=scene.width/2,y=centerY(scene.coat,scene.height,scene.scale),now=performance.now();
    scene.x=x;scene.y=y;scene.cat.pointerMove(x,y,now,true);wake();
  };
  canvas.onpointercancel = canvas.onlostpointercapture = e => {
    if(e.isPrimary&&!lesson)scene?.cancelDrag(performance.now());
  };
  canvas.oncontextmenu = e => { if (scene) e.preventDefault(); };
  canvas.onwheel = e => {
    // Let the first tick play a roll without scrolling the playground away.
    // A sustained wheel scroll should still allow leaving the section.
    if(!scene||lesson||scene.fixed||scene.quiet||scene.down||scene.cat.special?.action==='shoo'||gameStates.has(scene.state))return;
    if (!['roll','jump','flip','leap'].includes(scene.state)) e.preventDefault();
    pointer(e, 'wheel', -e.deltaY);
  };
  const viewport = new IntersectionObserver(sync, {root: section});
  const layout = new ResizeObserver(sync);
  viewport.observe(canvas);
  layout.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['data-window-hidden','data-game-paused']});
  window.updateCatPreview = cur => {
    if((lesson||practice)&&(cur.catCoat!==options.coat||cur.catSize!==options.size||!!cur.quiet||
       cur.catPins?.[cur.catCoat]||cur.cursorCat!==options.live||cur.inputPaused)){
      stopLesson(cur.catCoat!==options.coat||!!cur.cursorCat);
    }
    const phoebe = cur.catCoat === 'phoebe';
    const lucille = cur.catCoat === 'lucille';
    options = { paused:cur.cursorCat&&cur.inputPaused,pin: cur.catPins?.[cur.catCoat], corner:cur.catCorner, live: cur.cursorCat, coat: cur.catCoat, size: cur.catSize, loop: lucille ? cur.lucilleLoop : cur.yayaLoop, fish: lucille ? cur.lucilleNap : cur.yayaFish };
    options.fps=Math.min(60,Math.max(15,Number(cur.maxFps)||60));
    options.quiet=!!cur.quiet;
    options.sit=cur.phoebeSit!==false;
    demo.hidden=!!(options.pin||options.quiet||options.paused||reduced.matches);
    if(!lesson&&!practice){
      label.textContent='演示'+CursorLesson.label(options.coat);
      demo.title='演示后可以亲手试一试';
    }
    canvas.setAttribute('aria-label',options.paused?'指针伙伴已暂停':options.pin?'固定动作预览':
      options.live?'指针伙伴正在跟随桌面鼠标':'在这里移动鼠标、点按或拖动，与指针伙伴互动');
    canvas.parentElement.dataset.phoebe=String(phoebe);
    canvas.parentElement.dataset.pal=String(isPal(cur.catCoat));
    canvas.parentElement.dataset.live=String(options.live);
    canvas.parentElement.dataset.fixed=String(!!options.pin);
    const moves=document.getElementById('catMoves');
    const pal=isPal(options.coat);
    const avoid=options.live&&!cur.catRightPlay?.[options.coat];
    let hint;
    if(options.pin){
      hint=options.live?'已固定在'+(options.corner==='left'?'左':'右')+'下角':'固定动作预览';
      moves.textContent='移动、点击和滚轮不会打断。选「跟随」恢复互动。';
    }else if(options.quiet){
      hint=options.live?'安静跟随中 · 右键时让位':'安静跟随预览';
      moves.textContent='已暂停鼠标互动，仍可点播上方动作。';
    }else if(phoebe){
      hint=options.live?(options.sit?'停下鼠标 18 秒，菲比会搬来椅子':'在桌面上画一圈，试试捧星'):'移入试玩 · 试试画一圈';
      moves.textContent='用鼠标碰破泡泡，或趁菲比探头时碰她的脸。\n轻点击掌 · 双击接星 · 拖动牵星 · 画圈捧星\n'+
        (options.live?(avoid?'右键让位 · 快晃吐彩虹':'右键或快晃吐彩虹')+' · 急滚捂鼻\n坐下后，轻扫帽檐摸摸她。':'坐下后轻扫帽檐 · 右键吐彩虹 · 滚轮捂鼻');
    }else{
      const pig=options.coat==='pig',yaya=options.coat==='yaya';
      if(pal){
        hint=reduced.matches
          ? (pig?'滚动鼠标，看看翻肚皮':'点「玩手柄」陪她玩一局'):'停稳后，在头顶左右轻扫';
      }else if(!options.live)hint=lucille?'轻点拍爪，按住左键牵着她走':yaya?'试试牵手，或用右键请她喝奶茶':'按住左键拖动，陪猫咪推球';
      else if(lucille)hint=cur.lucilleNap?'停下鼠标 22 秒，露希尔会去角落睡觉':'露希尔正在跟随指针';
      else if(yaya)hint=cur.yayaFish?'停下鼠标 22 秒，娅娅会去钓鱼':'娅娅正在跟随指针';
      else hint='试试来回晃动指针，或按住左键推球';
      const desktopRight=avoid?'右键让位':null;
      const guide=pig?['左键按 +1','双击伸双蹄','拖动牵引',desktopRight||'右键飘魂','滚轮翻肚']:
        pal?['左键拍爪','双击抱住','拖动牵爪',desktopRight||'右键玩手柄','滚轮蹦跳']:
        lucille?['左键拍爪','双击合扑','拖动追指针',desktopRight||'右键哈气','滚轮猫跳']:
        yaya?['左键轻点','双击合接','拖动牵手',desktopRight||'右键奶茶','滚轮跳跃']:
        options.coat==='maodie'?[desktopRight||'右键哈气','双击双扑','拖动推球','滚轮翻身']:
        avoid?['左键拍爪','中键双扑','拖动推球','右键让位','滚轮翻身']:
        ['左右键拍爪','中键双扑','拖动推球','滚轮翻身'];
      moves.replaceChildren(...guide.map(label=>{
        const span=document.createElement('span');
        span.className='gesture';span.textContent=label+' ';
        return span;
      }));
    }
    options.defaultHint=options.paused?'已随桌宠暂停':hint;
    if(!lesson&&!practice)stageHint.textContent=options.defaultHint;
    lastHint='';
    delete canvas.parentElement.dataset.reaction;
    sync();
  };
})();
