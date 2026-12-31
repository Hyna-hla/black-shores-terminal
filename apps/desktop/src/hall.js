'use strict';
window.ShoreHall=(()=>{
  const views=window.TideViews,art=window.HallArt,U=art.units;
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max)),pad=n=>String(n).padStart(2,'0');
  const paths={
    door:'M3 22V10a9 9 0 0 1 18 0v12H3ZM6 22V10a6 6 0 0 1 12 0v12M2 22h20M12 7q.5 4 4 5-3.5 1-4 5-.5-4-4-5 3.5-1 4-5Z',
    search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5l5.1 5.1',
    filter:'M3 7h9m4 0h5M3 16h4m4 0h10M16 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-5 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
    grid:'M3.5 3.5h6.2v6.2H3.5Zm10.8 0h6.2v6.2h-6.2ZM3.5 14.3h6.2v6.2H3.5Zm10.8 0h6.2v6.2h-6.2Z',
    close:'m5 5 14 14m0-14L5 19',full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
    left:'m14.5 5-7 7 7 7',right:'m9.5 5 7 7-7 7',
    heart:'M12 21 3.6 12.3C-2 5.8 6.9-.8 12 6.7 17.1-.8 26 5.8 20.4 12.3Z',
    point:'M19.8 4.2 15 15l-10.8 4.8L9 9Z M12 11.7v.6',
    shuffle:'M3 6h3c5 0 6.1 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-2 4-3.5M14 8c1-1.5 2-2 4-2h3m-4-4 4 4-4 4'
  };
  const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
  const btn=(k,label,svg,text='')=>'<button type="button" data-h="'+k+'" title="'+label+'" aria-label="'+label+'">'+icon(svg)+text+'</button>';
  const groups={all:'全部',action:'演武挑战',casual:'休闲工坊',studio3d:'3D 空间馆',role:'角色',liked:'我的收藏'};
  const shelfKey='shore.hall.bookmarks.1';
  function favourites(){
    try{return new Set(JSON.parse(localStorage.getItem(shelfKey)||'[]').filter(k=>typeof k==='string'))}catch{return new Set()}
  }
  function room(gl,images){
    if(!gl)throw Error('WebGL 2');
    const canvas=gl.canvas,textures=[],program=gl.createProgram();
    function dispose(){
      if(gl.isContextLost())return;
      gl.useProgram(null);
      textures.forEach(t=>gl.deleteTexture(t));textures.length=0;gl.deleteProgram(program);
    }
    function shader(type,src){
      const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){
        const err=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(err);
      }
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    try{
      shader(gl.VERTEX_SHADER,'void main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(2.*v-1.,0.,1.);}');
      shader(gl.FRAGMENT_SHADER,'precision highp float;\nuniform vec3 iResolution;uniform vec4 iMouse;uniform sampler2D iChannel0,iChannel1,iChannel2,iChannel3;out vec4 target;\n'+window.HallLight+'\nvoid main(){mainImage(target,gl_FragCoord.xy);}');
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const loc=name=>gl.getUniformLocation(program,name),res=loc('iResolution'),eye=loc('iMouse');
      const info=gl.getExtension('WEBGL_debug_renderer_info');
      const software=info&&/swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
      const ext=!software&&gl.getExtension('EXT_texture_filter_anisotropic');
      images.forEach((img,k)=>{
        const t=gl.createTexture(),type=gl.TEXTURE_2D;
        textures.push(t);gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(type,t);
        gl.texImage2D(type,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
        gl.texParameteri(type,gl.TEXTURE_WRAP_S,k===2?gl.CLAMP_TO_EDGE:gl.REPEAT);
        gl.texParameteri(type,gl.TEXTURE_WRAP_T,k===3?gl.REPEAT:gl.CLAMP_TO_EDGE);
        gl.texParameteri(type,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        if(ext&&k<2)gl.texParameterf(type,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        gl.generateMipmap(type);gl.uniform1i(loc('iChannel'+k),k);
      });
      if(gl.getError()!==gl.NO_ERROR)throw Error('shelf texture');
      return {dispose,software,draw(z,yaw,hit){
        gl.viewport(0,0,canvas.width,canvas.height);gl.uniform3f(res,canvas.width,canvas.height,1);
        gl.uniform4f(eye,z,yaw,hit?.z||0,hit?.y||0);gl.drawArrays(gl.TRIANGLES,0,3);
      }};
    }catch(e){dispose();throw e}
  }
  function open(source='all'){
    const v=views.show('tsHall','星海长廊');if(!v)return;
    const games=window.ShoreArcadeV38.exhibits();
    const roles=views.roster().map(entry=>({entry,kind:'role',id:entry.id,name:entry.name||entry.id,genre:entry.gameName||'共鸣者',text:entry.greet||entry.nameEn}));
    const items=(source==='role'?[...roles,...games]:[...games,...roles]).map((it,index)=>({...it,index,key:it.kind+':'+it.id}));
    const likes=favourites(),mount=document.createElement('div');
    mount.className='hall';v.el.append(mount);
    mount.innerHTML='<canvas class="hr" role="img" aria-label="双侧展柜。按 Ctrl K 搜索，或用展品清单浏览全部封面"></canvas>'+
      '<div class="hpre">正在点亮展柜</div><div class="hbrand">'+icon('door')+'<div><strong>星海长廊</strong><small>BLACK SHORES</small></div></div>'+
      '<div class="hbar"><label>'+icon('search')+'<input type="search" autocomplete="off" aria-label="搜索游戏或角色" placeholder="搜索游戏、角色或分类"><kbd>Ctrl K</kbd></label>'+
      btn('filter','筛选展品','filter','<span>筛选</span>')+'<div class="hfilters" hidden></div></div>'+
      '<div class="htop" role="group" aria-label="视角与窗口">'+btn('center','回正视角 · 空格','point')+btn('full','切换全屏','full')+btn('exit','退出长廊 · Esc','close','<span>退出</span>')+'</div>'+
      '<section class="hlist" aria-label="展品清单" hidden><div class="hsummary" role="status"></div><div class="hcards"></div></section>'+
      '<footer><div class="hinfo"></div><div class="hhint"><kbd>W</kbd><kbd>S</kbd> 行走<i></i><kbd>A</kbd><kbd>D</kbd> 侧看<i></i>拖动环视<i></i>点击封面</div>'+
      '<div class="hsteps">'+btn('prev','向后走','left')+'<span class="hroute"><b></b><span class="hrail" role="group" aria-label="漫游位置"></span><small></small></span>'+btn('next','向前走','right')+'</div>'+
      '<div class="hactions">'+btn('shuffle','随机看看','shuffle')+btn('list','展品清单','grid','展品清单')+btn('likes','我的收藏','heart')+'</div></footer>'+
      '<div class="htip" role="tooltip" hidden></div><dialog class="hdetail" aria-label="展品详情"><div class="hpicture"></div><section><div class="hmeta"><span class="hcode"></span><small></small></div><h2 aria-live="polite"></h2><p></p><aside class="htrail" aria-label="个人足迹"></aside><div class="hbuttons"><button class="hgo"></button><button class="hmore"></button>'+btn('star','收藏','heart')+'</div><nav class="hbrowse" aria-label="浏览展品">'+btn('earlier','上一件 · ←','left')+'<span></span>'+btn('later','下一件 · →','right')+'</nav></section>'+btn('hide','关闭详情','close')+'</dialog>'+
      '<div class="hnotice" role="status" hidden></div>';
    const $=s=>mount.querySelector(s),b=k=>$('[data-h="'+k+'"]'),canvas=$('.hr'),list=$('.hlist'),tip=$('.htip'),filters=$('.hfilters'),input=$('input'),detail=$('.hdetail');
    const finalStep=6,step=U.pitch/3,limit=finalStep*step;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const reduced=()=>motion.matches||document.documentElement.dataset.motion==='off'||views.reduced();
    const position=$('.hroute b'),bearing=$('.hroute small'),rail=$('.hrail');
    input.setAttribute('aria-keyshortcuts','Control+k');
    b('filter').setAttribute('aria-expanded','false');
    for(let i=0;i<=finalStep;i++){
      const stop=document.createElement('button');
      stop.type='button';stop.title='前往第 '+(i+1)+' 站';stop.setAttribute('aria-label',stop.title);
      stop.onclick=()=>move(i*step,ty);rail.append(stop);
    }
    let gl,engine,loading,lost=false,returnToHall=false,slowFrames=0;
    let raf=0,clock=0,z=0,yaw=0,tz=0,ty=0,grab=null,hover=null,filter='all',choice=null,offline=false,pictures=[],timer,visible=items;
    function say(msg){
      clearTimeout(timer);const box=$('.hnotice');box.textContent=msg;box.hidden=false;timer=setTimeout(()=>box.hidden=true,2200);
    }
    const seen=()=>v.visible()&&!lost&&list.hidden&&!detail.open;
    const count=()=>{ $('.hinfo').innerHTML='<b>'+pad(games.length)+'</b> 款游戏<i></i><b>'+pad(roles.length)+'</b> 位角色'; };
    function stepLabel(){
      const n=Math.round(tz/step);
      const angle=Math.round(Math.abs(ty)*180/Math.PI);
      if(position.textContent!==pad(n+1)+' / '+pad(finalStep+1)){
        position.textContent=pad(n+1)+' / '+pad(finalStep+1);
        [...rail.children].forEach((el,i)=>el.setAttribute('aria-current',i===n?'step':'false'));
      }
      rail.style.setProperty('--travel',100*tz/limit+'%');
      const direction=angle?(ty<0?'左 ':'右 ')+angle+'°':'正前方';
      if(bearing.textContent!==direction)bearing.textContent=direction;
      b('prev').disabled=tz<.01;b('next').disabled=tz>limit-.01;
    }
    function pick(x,y){
      const W=canvas.clientWidth,H=canvas.clientHeight,dx=x/W-.5,dy=(H*.472-y)/W;
      const a=Math.cos(yaw),s=Math.sin(yaw),rx=dx*a+U.focal*s,rz=U.focal*a-dx*s;
      const dist=U.width/Math.abs(rx),worldZ=z+dist*rz,h=U.eye+dist*dy;
      if(!Number.isFinite(worldZ)||worldZ>=U.end||h<0||h>U.height)return;
      // A ray crossing a raised column before the shelf must not select the book behind it.
      const frontZ=z+(U.width-U.relief)*rz/Math.abs(rx);
      const first=Math.ceil((Math.min(frontZ,worldZ)-U.origin-U.pier)/U.pitch);
      if(U.origin+first*U.pitch-U.pier<=Math.max(frontZ,worldZ))return;
      const t=(worldZ-U.origin)/U.pitch,seg=Math.floor(t),bay=((seg%2)+2)%2,side=rx>0?1:0;
      const u=(t-seg)*U.size,p=(U.size-U.margin*2)/U.cols,col=Math.floor((u-U.margin)/p);
      const py=(1-h/U.height)*U.tall,row=Math.floor((py-458)/155);
      if(row<0||row>2||col<0||col>=U.cols)return;
      const i=art.indexFor(bay,side,col,row),slot=art.slot(i);
      if(!items[i]||py<slot.y-2||py>slot.y+slot.h+2||Math.abs(u-U.margin-(col+.5)*p)>slot.w/2+2)return;
      return {item:items[i],z:U.origin+(seg+(U.margin+(col+.5)*p)/U.size)*U.pitch,y:(1-(slot.y+.5*slot.h)/U.tall)*U.height*(side?1:-1)};
    }
    function placeTip(hit){
      // Project the two edges of the cover. Keep the plaque still as the pointer moves over it.
      const W=canvas.clientWidth,H=canvas.clientHeight,x=Math.sign(hit.y)*U.width;
      const s=Math.sin(yaw),c=Math.cos(yaw),dz=hit.z-z;
      const half=art.slot(hit.item.index).w*.5*U.pitch/U.size;
      const project=d=>W*(.5+U.focal*(x*c-d*s)/Math.max(.01,x*s+d*c));
      const a=project(dz-half),b=project(dz+half),w=tip.offsetWidth,h=tip.offsetHeight;
      const right=Math.max(a,b)+13,left=Math.min(a,b)-w-13;
      const useRight=(a+b<W&&right+w<W-10)||left<10;
      const y=H*.472-W*U.focal*(Math.abs(hit.y)-U.eye)/Math.max(.01,x*s+dz*c);
      const top=$('.hbar').getBoundingClientRect().bottom+12;
      const bottom=($('.hhint').getBoundingClientRect().top||$('footer').getBoundingClientRect().top)-12;
      tip.style.left=clamp(useRight?right:left,10,W-w-10)+'px';
      tip.style.top=clamp(y-h*.5,top,bottom-h)+'px';
    }
    function wake(){if(!raf&&engine&&seen())raf=requestAnimationFrame(frame)}
    function stopFrame(){
      cancelAnimationFrame(raf);raf=clock=0;
    }
    function frame(t){
      raf=0;if(!seen()||!engine)return;
      const dt=clock?clamp(t-clock,8,84):16;clock=t;
      const f=reduced()?1:1-Math.exp(-dt/(grab?42:105));
      z+=(tz-z)*f;yaw+=(ty-yaw)*f;
      if(Math.abs(z-tz)<.003)z=tz;
      if(Math.abs(yaw-ty)<.00045)yaw=ty;
      const moving=z!==tz||yaw!==ty;
      // Keep the HUD at device resolution. Slow renderers only trade pixels while travelling.
      if(moving&&slowFrames<3)slowFrames=dt>35?slowFrames+1:0;
      const preview=engine.software?265000:slowFrames===3?500000:1250000;
      const budget=moving||grab?.moved?preview:2400000;
      const W=canvas.clientWidth,H=canvas.clientHeight;
      const scale=Math.min(devicePixelRatio,Math.sqrt(budget/Math.max(1,W*H)));
      const w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale));
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      engine.draw(z,yaw,hover);
      if(moving)wake();else clock=0;
    }
    function resize(){leave();wake()}
    function leave(){
      if(hover){hover=null;wake()}tip.hidden=true;canvas.style.cursor='';
    }
    function move(to,angle){
      leave();
      const nextZ=clamp(to,0,limit),nextYaw=clamp(angle,-1.37,1.37);
      if(nextZ===tz&&nextYaw===ty)return;
      tz=nextZ;ty=nextYaw;stepLabel();wake();
    }
    const walk=n=>move(tz+step*n,ty);
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      if(!filters.hidden){filterMenu(false);return}
      if(document.activeElement===input)input.blur();
      canvas.setPointerCapture(e.pointerId);grab={x:e.clientX,y:e.clientY,z,yaw,id:e.pointerId};leave();
    };
    canvas.onpointermove=e=>{
      if(grab){
        if(e.pointerId!==grab.id)return;
        const dx=grab.x-e.clientX,dy=grab.y-e.clientY;
        if(Math.abs(dx)+Math.abs(dy)>4)grab.moved=true;
        if(grab.moved){move(grab.z+dy*.016,grab.yaw+dx*.004);canvas.style.cursor='grabbing'}
        return;
      }
      if(tz!==z||ty!==yaw||!filters.hidden||e.pointerType==='touch')return;
      const hit=pick(e.clientX,e.clientY);if(!hit)return leave();
      if(hover?.z!==hit.z||hover?.y!==hit.y){
        hover=hit;wake();tip.hidden=false;canvas.style.cursor='pointer';
        const title=document.createElement('strong'),genre=document.createElement('small');
        title.textContent=hit.item.name;genre.textContent='Nº '+pad(hit.item.index+1)+'  ·  '+hit.item.genre;
        tip.replaceChildren(title,genre);
        badge(tip,hit.item);placeTip(hit);
      }
    };
    canvas.onpointerleave=leave;
    canvas.onpointerup=e=>{
      if(grab?.id!==e.pointerId)return;
      const tap=!grab.moved;grab=null;canvas.style.cursor='';
      if(tap){const hit=pick(e.clientX,e.clientY);if(hit)showItem(hit.item);else if(Math.abs(yaw)>.06)move(tz,0)}
      else wake();
    };
    canvas.onlostpointercapture=()=>{if(grab?.moved)wake();grab=null;canvas.style.cursor=''};
    v.listen(canvas,'wheel',e=>{
      e.preventDefault();if(!seen())return;
      const scale=e.deltaMode?23:1;move(tz+clamp((e.deltaY||e.deltaX)*scale*.007,-1.3,1.3),ty);
    },{passive:false});
    b('next').onclick=()=>walk(1);b('prev').onclick=()=>walk(-1);
    b('center').onclick=()=>{move(tz,0);v.el.focus()};
    b('exit').onclick=v.close;
    b('full').onclick=async()=>{try{if(document.fullscreenElement===mount)await document.exitFullscreen();else await mount.requestFullscreen()}catch{say('窗口暂不支持全屏')}};
    v.listen(window,'resize',resize);
    v.listen(document,'fullscreenchange',resize);
    function syncMotion(){
      if(!reduced())return;
      detail.getAnimations({subtree:true}).forEach(a=>a.cancel());
      if(z!==tz||yaw!==ty)wake();
    }
    v.listen(motion,'change',syncMotion);
    const motionChanges=new MutationObserver(syncMotion);
    motionChanges.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});

    function footprint(it){
      if(it.kind!=='role')return it.record||it.progress||'';
      const cur=window.__BS_CONTROL__.getSnapshot()?.current;
      return cur?.character===it.id?'正在陪伴':cur?.buddyEnabled&&cur.buddyCharacter===it.id?'副宠陪伴中':'';
    }
    function badge(parent,it,full=false){
      parent.querySelector('.hbadge')?.remove();
      const text=footprint(it);
      if(!text)return;
      const el=document.createElement('span');el.className='hbadge';
      el.textContent=text;el.title=text;parent.append(el);
      if(full&&it.progress&&it.record){
        const progress=document.createElement('span');progress.className='hprogress';
        progress.textContent=it.progress;parent.append(progress);
      }
    }
    function picture(it){
      const c=document.createElement('canvas'),p=pictures[it.index];c.width=388;c.height=416;
      if(p?.width)c.getContext('2d').drawImage(p,0,0);return c;
    }
    const norm=s=>s.normalize('NFKC').toLowerCase();
    const searchText=items.map(it=>norm([it.name,it.genre,it.entry?.nameEn,it.entry?.gameName,it.entry?.gameId,it.id,groups[it.kind]].join(' ')));
    const inGroup=(it,id)=>id==='all'||it.kind===id||(id==='liked'&&likes.has(it.key));
    function matches(){
      const query=norm(input.value.trim());
      if(!query)return items;
      const words=query.split(/\s+/);
      return items.filter(it=>words.every(word=>searchText[it.index].includes(word)));
    }
    function filterMenu(on){
      filters.hidden=!on;b('filter').setAttribute('aria-expanded',String(on));if(on)leave();
      if(!on)return;
      const found=matches();
      for(const option of filters.children){
        const id=option.dataset.group;
        option.setAttribute('aria-pressed',String(id===filter));
        option.querySelector('small').textContent=pad(found.filter(it=>inGroup(it,id)).length);
      }
    }
    function renderList(){
      visible=matches().filter(it=>inGroup(it,filter));
      const cards=$('.hcards'),summary=$('.hsummary');
      const text=filter==='all'?'全部展品':groups[filter];
      const total=document.createElement('span');
      total.textContent=visible.length+' 件';summary.replaceChildren(text,total);
      b('likes').setAttribute('aria-pressed',String(filter==='liked'));
      b('filter').querySelector('span').textContent=filter==='all'?'筛选':groups[filter];
      cards.replaceChildren();
      for(const it of visible){
        const card=document.createElement('button');card.className='hcard';
        const name=document.createElement('strong'),sub=document.createElement('small');
        name.textContent=it.name;sub.textContent=groups[it.kind]+'  ·  '+it.genre;
        card.title=it.name+' · '+it.genre;
        card.append(pictures[it.index]||picture(it),name,sub);if(likes.has(it.key))card.insertAdjacentHTML('beforeend',icon('heart'));
        card.dataset.key=it.key;badge(card,it);
        card.onclick=()=>showItem(it);cards.append(card);
      }
      if(!visible.length){
        const blank=document.createElement('div');blank.className='hempty';
        blank.textContent=filter==='liked'&&!input.value?'还没有收藏，点开一张封面，按下爱心即可收藏。':'没有找到展品，试试其他名字或分类。';
        const reset=document.createElement('button');reset.textContent='查看全部';reset.onclick=()=>{input.value='';table(true,'all')};
        blank.append(reset);cards.append(blank);
      }
    }
    function table(on,kind='all'){
      on=on||offline;filter=on?kind:'all';filterMenu(false);list.hidden=!on;
      mount.classList.toggle('listing',on);leave();
      b('center').hidden=on;
      b('list').hidden=offline;b('list').innerHTML=on?icon('door')+'返回长廊':icon('grid')+'展品清单';
      b('list').title=on?'返回长廊':'展品清单';b('list').setAttribute('aria-label',b('list').title);
      if(on){stopFrame();renderList();list.scrollTop=0}
      else{
        input.value='';input.blur();b('likes').setAttribute('aria-pressed','false');
        b('filter').querySelector('span').textContent='筛选';$('.hcards').replaceChildren();visible=items;wake();
      }
    }
    for(const [id,name] of Object.entries(groups)){
      const f=document.createElement('button');f.textContent=name;
      f.dataset.group=id;
      f.append(document.createElement('small'));filters.append(f);
      f.onclick=()=>{table(true,id);b('filter').focus()};
    }
    v.listen(mount,'pointerdown',e=>{if(!e.target.closest('.hbar')&&e.target!==canvas)filterMenu(false)});
    b('filter').onclick=()=>filterMenu(filters.hidden);
    b('list').onclick=()=>table(list.hidden);
    b('likes').onclick=()=>{input.value='';table(filter!=='liked',filter==='liked'?'all':'liked')};
    b('shuffle').onclick=()=>{if(visible.length)showItem(visible[Math.floor(Math.random()*visible.length)]);else say('当前没有展品')};
    input.oninput=()=>table(true,filter);
    input.onfocus=()=>filterMenu(false);
    function syncDetail(){
      if(!choice)return;
      const role=choice.kind==='role',selected=role&&window.__BS_CONTROL__.getSnapshot().current.character===choice.id;
      const heart=b('star'),label=likes.has(choice.key)?'取消收藏':'收藏';
      heart.title=label;heart.setAttribute('aria-label',label);heart.setAttribute('aria-pressed',String(likes.has(choice.key)));
      $('.hgo').disabled=selected;$('.hgo').textContent=role?(selected?'当前主宠':'设为主宠'):'开始游戏';
      $('.hmore').textContent=role?'换人预览':'查看玩法';
      const trail=$('.htrail');trail.replaceChildren();badge(trail,choice,true);
      trail.hidden=!trail.childElementCount;
      $('.hbrowse').hidden=visible.length<2;
      $('.hbrowse span').textContent=pad(visible.indexOf(choice)+1)+' / '+pad(visible.length);
      const cover=$('.hpicture');release(cover.children);cover.replaceChildren(picture(choice));
    }
    function showItem(it){
      leave();stopFrame();filterMenu(false);choice=it;
      detail.querySelector('small').textContent=groups[it.kind]+'   /   '+it.genre;
      detail.querySelector('.hcode').textContent='Nº '+pad(it.index+1);
      detail.querySelector('h2').textContent=it.name;
      detail.querySelector('p').textContent=it.text||it.entry?.nameEn||'';
      syncDetail();
      if(!detail.open)detail.showModal();
    }
    function browse(delta){
      if(!choice||visible.length<2)return;
      const i=visible.indexOf(choice);
      const next=visible[(i+delta+visible.length)%visible.length];
      if(filter==='liked'&&!likes.has(choice.key))renderList();
      showItem(next);
      if(!reduced()){
        for(const el of detail.querySelectorAll('.hpicture,section')){
          el.getAnimations().forEach(a=>a.cancel());
          el.animate([{opacity:.5,transform:'translateX('+delta*9+'px)'},{opacity:1,transform:'none'}],{duration:155,easing:'ease-out'});
        }
      }
    }
    b('earlier').onclick=()=>browse(-1);b('later').onclick=()=>browse(1);
    function returnFromItem(){
      if(v.signal.aborted||detail.open)return;
      if(!list.hidden&&filter==='liked'&&choice&&!likes.has(choice.key))renderList();
      else if(!list.hidden&&choice){
        const card=$('.hcards').children[visible.indexOf(choice)];
        if(card){
          card.focus({preventScroll:true});card.scrollIntoView({block:'nearest'});
          card.querySelector('svg')?.remove();
          if(likes.has(choice.key))card.insertAdjacentHTML('beforeend',icon('heart'));
        }
      }
      if(!list.hidden)visible.forEach((it,i)=>{if(it.kind==='role')badge($('.hcards').children[i],it)});
      release($('.hpicture').children);$('.hpicture').replaceChildren();
      choice=null;wake();
    }
    detail.onclick=e=>{if(e.target!==detail)return;const r=detail.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)detail.close()};
    detail.onclose=returnFromItem;b('hide').onclick=()=>detail.close();
    b('star').onclick=()=>{
      if(likes.has(choice.key))likes.delete(choice.key);else likes.add(choice.key);
      try{localStorage.setItem(shelfKey,JSON.stringify([...likes]))}catch{b('star').title='仅本次有效'}
      const card=$('.hcards').children[visible.indexOf(choice)];
      if(card){
        card.querySelector('svg')?.remove();
        if(likes.has(choice.key))card.insertAdjacentHTML('beforeend',icon('heart'));
      }
      syncDetail();
    };
    async function activate(play){
      if(!choice)return;
      const it=choice;
      if(it.kind!=='role'){
        detail.close();v.close();await window.ShoreArcadeV38.fromHall(it.id,play);return;
      }
      if(!play){detail.close();window.TideStudio.open(it.id);return}
      $('.hgo').disabled=true;
      const ok=await views.assign(it.entry);
      if(v.signal.aborted||it!==choice)return;
      if(ok){detail.close();say(it.name+' 正在陪伴你')}
      else{$('.hgo').disabled=false;detail.querySelector('p').textContent='切换未成功，请重试。'}
    }
    $('.hgo').onclick=()=>activate(true);$('.hmore').onclick=()=>activate(false);
    v.key=e=>{
      const k=e.key.toLowerCase(),editing=document.activeElement===input;
      if(detail.open){
        if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&(k==='arrowleft'||k==='arrowright')){
          e.preventDefault();browse(k==='arrowleft'?-1:1);
        }
        if(k==='escape'){e.preventDefault();if(!e.repeat)detail.close()}return true;
      }
      if(k==='escape'){
        if(e.repeat)return true;
        if(!filters.hidden){filterMenu(false);b('filter').focus()}
        else if(!list.hidden&&!offline)table(false);
        else if(editing&&input.value){input.value='';table(true,filter)}
        else return false;
        e.preventDefault();return true;
      }
      if((e.ctrlKey||e.metaKey)&&k==='k'){e.preventDefault();input.focus();input.select();return true}
      if(editing){if(k==='enter'){e.preventDefault();table(true,filter);$('.hcard')?.focus()}return true}
      if(!list.hidden||e.ctrlKey||e.altKey||e.metaKey)return true;
      if(['w','s','arrowup','arrowdown'].includes(k))walk((k==='w'||k==='arrowup'?1:-1)*(e.repeat?.07:.48));
      else if(['a','d','arrowleft','arrowright'].includes(k))move(tz,ty+(k==='a'||k==='arrowleft'?-1:1)*(e.repeat?.04:.54));
      else if(k===' '&&document.activeElement?.tagName!=='BUTTON')move(tz,0);
      else if(k==='home')move(0,0);
      else return true;
      e.preventDefault();return true;
    };
    function fallback(){
      if(offline||v.signal.aborted)return;
      returnToHall=list.hidden;offline=true;mount.classList.add('no-gl');
      if(list.hidden)table(true,filter);else b('list').hidden=true;
      say('当前使用展品清单，所有入口均可用');
    }
    function release(surfaces){
      for(const c of surfaces)c.width=c.height=0;
    }
    function suspend(){
      loading?.abort();loading=null;
      if(grab&&canvas.hasPointerCapture(grab.id))canvas.releasePointerCapture(grab.id);
      grab=null;leave();stopFrame();
      clearTimeout(timer);$('.hnotice').hidden=true;
      detail.getAnimations({subtree:true}).forEach(a=>a.cancel());
      engine?.dispose();engine=null;
      if(pictures.length)release(pictures);
      else release(mount.querySelectorAll('.hcard canvas'));
      pictures=[];release($('.hpicture').children);
      canvas.width=canvas.height=1;
      mount.classList.remove('ready');
    }
    async function prepare(){
      if(loading||engine||!v.visible()||v.signal.aborted)return;
      const task=loading=new AbortController();
      $('.hpre').hidden=!list.hidden||detail.open;
      let bundle;
      try{
        bundle=await art.prepare(items,task.signal,pictures.length?pictures:undefined);
        if(!bundle||task.signal.aborted)return;
        if(pictures!==bundle.all){
          pictures=bundle.all;
          if(!list.hidden){
            const active=document.activeElement?.closest('.hcard')?.dataset.key;
            renderList();
            if(active)[...$('.hcards').children].find(card=>card.dataset.key===active)?.focus({preventScroll:true});
          }
          if(detail.open)syncDetail();
        }
        if(lost)return;
        gl??=canvas.getContext('webgl2',{alpha:false,depth:false,stencil:false,antialias:false,
          preserveDrawingBuffer:true,powerPreference:'low-power'});
        engine=room(gl,bundle.textures);
        mount.classList.toggle('software',!!engine.software);
        if(offline){
          offline=false;mount.classList.remove('no-gl');b('list').hidden=false;
          clearTimeout(timer);$('.hnotice').hidden=true;
          if(returnToHall&&!input.value&&filter==='all'&&!detail.open)table(false);
        }
        wake();
      }catch(err){
        if(!task.signal.aborted&&!lost&&!gl?.isContextLost()){console.warn('星海长廊',err.message);fallback()}
      }finally{
        if(bundle){
          release(bundle.textures);
          if(task.signal.aborted)release(bundle.all);
        }
        if(loading===task){
          loading=null;$('.hpre').hidden=true;mount.classList.add('ready');
        }
      }
    }
    v.pause=suspend;v.resume=prepare;
    v.listen(canvas,'webglcontextlost',e=>{
      e.preventDefault();lost=true;stopFrame();engine=null;fallback();
    });
    v.listen(canvas,'webglcontextrestored',()=>{lost=false;prepare()});
    v.signal.addEventListener('abort',()=>{
      motionChanges.disconnect();suspend();
      if(gl&&!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();
      gl=null;
    },{once:true});
    stepLabel();count();prepare();
  }
  document.getElementById('tsRosterHall').onclick=()=>open('role');
  return {open};
})();
