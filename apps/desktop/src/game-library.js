'use strict';
// A single catalog drives the rail, map, command palette and the legacy lobby.
window.GameLibrary = (() => {
  const arcade=window.ShoreArcadeV38, $=id=>document.getElementById(id);
  const root=$('tab-games'), input=$('gameSearch'), grid=$('glCards'), scroll=$('glScroll');
  const cats=$('glCategories'), blank=$('glEmpty'), likesKey='shore.hall.bookmarks.1', historyKey='shore.games.recent.1';
  input.setAttribute('aria-controls','glCards glEmpty');
  input.setAttribute('aria-describedby','glTotal');
  blank.setAttribute('role','status');
  const icons={
    covers:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21',
    heart:'M12 21 3.6 12.3C-2 5.8 6.9-.8 12 6.7 17.1-.8 26 5.8 20.4 12.3Z',
    recent:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
    info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5M12 7.5v.35',
    play:'M8 5v14l11-7Z'
  };
  const svg=k=>'<svg class="gl-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';
  const groups={all:'全部',liked:'收藏',recent:'最近玩过',action:'演武挑战',casual:'休闲工坊',studio3d:'3D 空间'};
  const aliases={
    overdrive:'打枪 枪战 瞄准 FPS 射击 靶场 机枪 打靶 超频 无尽猎场 死斗 战场 战区远征 主线 枪械接力 破潮突围 风汐水坝 暮星天台',
    tavern:'喝酒 对饮 酒吧 盲杯 雨泊港 酒局 剧情 恋爱 病娇 第七夜 赴约 留言 灯签 叩窗 长离 守岸人 爱弥斯 祀 达妮娅 私语 杯中幻夜 灯下残局 残局 终幕画廊',blackice:'炸金花 诈金花 扑克 纸牌 棋牌 打牌 比牌 看牌 zjh',
    pachinko:'弹珠 弹球 小球 钢珠 弹子机 pachinko 深井 物理街机',road:'丧尸 僵尸 末日 打僵尸 打丧尸 射击 生存 公路',
    tank:'养鱼 水族箱 水族馆 鱼塘 鱼群 观赏 造景 放置',drill:'挖矿 采矿 采集 钻探 钻头 矿洞 星核 挖地 挖掘 挖宝',
    mint:'合成金币 金币 造币 合并 压币 放置',dust:'沙子 沙粒 粒子 粉末 元素 物理 沙盘 沙盒',
    legs:'画线 赛车 跑酷 腿 手绘 小车',timber:'伐木 砍树 木头 卡车 运输 送货 重卡',
    tribe:'背包战争 布阵 配装 装备 策略',cabin:'家园 房子 房屋 养成 养宠 团子 小屋 宠物 3D',
    wall60:'挖墙 砸墙 拆墙 逃脱 逃狱 挖掘 炸墙 越狱 墙壁',catomino:'撸猫 摸猫 猫猫 互动版 拼图 拼猫 装箱 每日一箱 纸箱 解压 益智',
    survivor:'割草 幸存者 无双 肉鸽 生存 无尽 次元斩',rhythm:'音游 音乐 节拍 打歌 节奏 音符',
    spire:'爬塔 跳跃 跑酷 登塔 攀登',tactics:'回合制 战棋 双人 战技 终结技 组队 策略',
    brawl:'背包战斗 组装 商店 配装 合成 锻造',harbor:'横版 格斗 连招 破甲 动作 闯关',
    patrol:'飞剑 御剑 像素 巡游 齐射 海岛'
  };
  const normalize=s=>String(s).normalize('NFKC').toLowerCase().replace(/[\s·_+\-]/g,'');
  const priority=['overdrive','pachinko','catomino','drill','tavern','blackice','tank','road','cabin','wall60','survivor','rhythm'];
  const games=arcade.catalog().map((it,i)=>{
    const order=priority.indexOf(it.id);
    const keywords=[it.name,it.id,it.genre,groups[it.kind],aliases[it.id]||''].join(' ');
    return {...it,key:it.kind+':'+it.id,keywords,search:normalize(keywords),order:order<0?100+i:order};
  }).sort((a,b)=>a.order-b.order);
  const byId=new Map(games.map(g=>[g.id,g]));
  const mounted=new Map();
  let current='all', busy=false, likes=new Set(), recent=[], selections=[];
  const active=()=>root.classList.contains('active');
  const say=msg=>window.__BS_CONTROL__?.showToast(msg,true);
  function read(key){
    try {
      const list=JSON.parse(localStorage.getItem(key)||'[]');
      if(Array.isArray(list)&&list.every(k=>typeof k==='string'))return [...new Set(list)];
    } catch {}
    return null;
  }
  function write(key,list){
    try {localStorage.setItem(key,JSON.stringify(list));window.settingsAPI.flushArcadeStorage();return true}
    catch {say('暂时无法保存，原有记录已保留');return false}
  }
  function load(){
    likes=new Set(read(likesKey)||[]);
    recent=(read(historyKey)||[]).filter(id=>byId.has(id)).slice(0,12);
  }
  function played(id){
    if(!byId.has(id))return;
    const prev=read(historyKey)||[];
    recent=[id,...prev.filter(x=>x!==id&&byId.has(x))].slice(0,12);
    write(historyKey,recent);
  }
  function like(it){
    // Re-read because saves can be restored while the page is open. Keep role bookmarks.
    const saved=read(likesKey);
    if(!saved)return say('收藏数据暂时无法读取，请先检查游乐场存档。');
    const next=new Set(saved);
    if(next.has(it.key))next.delete(it.key);else next.add(it.key);
    if(!write(likesKey,[...next]))return;
    window.ArcadeFiles.checkpoint();
    likes=next;
    const index=selections.indexOf(it);
    if(current==='liked'){
      render();
      (mounted.get(selections[Math.min(index,selections.length-1)]?.id)?.querySelector('.gl-like')||$('glReset')).focus({preventScroll:true});
    }else syncLike(it);
  }
  function syncLike(it){
    const b=mounted.get(it.id).querySelector('.gl-like'),on=likes.has(it.key);
    b.title=on?'取消收藏':'收藏';
    b.setAttribute('aria-label',b.title+'《'+it.name+'》');
    b.setAttribute('aria-pressed',String(on));
  }
  function open(){window.__BS_CONTROL__.openPage('games')}
  async function launch(it,detail=false,petCats=false){
    if(!it||busy||arcade.isOpen())return;
    if(!active())open();
    if(!active())return;
    busy=true;
    try {
      await arcade.openOverlay(it.id,{libraryRun:!detail,autoLaunch:!detail,lobbyOnly:detail,petCats});
    }catch(err){
      console.error('游戏载入失败',it.id,err);
      if(arcade.isOpen())arcade.closeOverlay();
      say('未能载入《'+it.name+'》，请检查本地游戏文件。');
    }finally{busy=false}
  }
  function makeCard(it){
    const row=document.createElement('article');
    row.className='gl-card';row.dataset.game=it.id;
    const cover=window.ArcadeGallery.cover(it.id,it.order,true)
      .replaceAll('id="','id="shelf-').replaceAll('url(#','url(#shelf-');
    // Trusted built-in art only. Search and storage values never enter HTML.
    row.innerHTML='<button type="button" class="gl-open"><span class="gl-art">'+cover+
      '<i>'+svg('play')+'</i></span><span class="gl-copy"><b></b><small></small></span></button>'+
      '<button type="button" class="gl-like">'+svg('heart')+'</button>'+
      '<button type="button" class="gl-detail">'+svg('info')+'</button>';
    const play=row.querySelector('.gl-open'),detail=row.querySelector('.gl-detail');
    play.setAttribute('aria-label','开始游戏，'+it.name+'，'+it.genre);
    play.title=it.name+' · '+it.genre;
    row.querySelector('b').textContent=it.name;
    row.querySelector('small').textContent=it.genre;
    play.onclick=()=>launch(it);
    row.querySelector('.gl-like').onclick=()=>like(it);
    detail.title=['玩法与整备',window.ArcadeGallery.info?.[it.id]?.[1]].filter(Boolean).join('\n');
    detail.setAttribute('aria-label',it.name+'，查看玩法与整备');
    detail.onclick=()=>launch(it,true);
    if(it.id==='catomino'){
      const alt=document.createElement('button');
      alt.type='button';alt.className='gl-cats';alt.textContent='互动版';alt.title='直接进入液体猫咪互动版';
      alt.setAttribute('aria-label',it.name+'，进入互动版');
      alt.onclick=()=>launch(it,false,true);row.append(alt);
    }
    mounted.set(it.id,row);
    return row;
  }
  function render(reset=false){
    const query=input.value.trim(),terms=query.split(/\s+/).map(normalize).filter(Boolean);
    const base=current==='recent'?recent.map(id=>byId.get(id)):games;
    selections=base.filter(it=>
      (current==='all'||current==='recent'||it.kind===current||current==='liked'&&likes.has(it.key))&&
      terms.every(q=>it.search.includes(q))
    );
    if(terms.length){
      const rank=it=>normalize(it.name).includes(normalize(query))?0:it.id===normalize(query)?1:2;
      selections.sort((a,b)=>rank(a)-rank(b));
    }
    const lastTop=reset?0:scroll.scrollTop;
    const cards=selections.map(it=>{
      const card=mounted.get(it.id)||makeCard(it);
      syncLike(it);return card;
    });
    grid.replaceChildren(...cards);
    blank.hidden=!!cards.length;
    $('glTotal').textContent=cards.length+(current==='all'&&!terms.length?'':' / '+games.length)+' 款';
    for(const b of cats.children)b.setAttribute('aria-pressed',String(current===b.dataset.kind));
    if(!cards.length){
      const heading=blank.querySelector('strong'),desc=blank.querySelector('p');
      blank.querySelector('.gl-empty-icon').innerHTML=svg(query?'search':current==='liked'?'heart':'recent');
      heading.textContent=query?'没有找到匹配的游戏':current==='liked'?'还没有收藏游戏':'还没有游玩记录';
      desc.textContent=query?(current==='all'?'试试游戏名或玩法，例如“挖矿”。':'可以换个关键词，或切换到“全部”继续搜索。'):current==='liked'?'点游戏旁的爱心，把常玩的游戏收在这里。':'最近打开的游戏会排在最前面。';
    }
    scroll.scrollTop=lastTop;
  }
  function choose(key,clear=false){
    current=key;
    if(clear)input.value='';
    render(true);
  }
  function focusSearch(){input.focus({preventScroll:true});input.select()}
  const list=$('glView'), covers=document.createElement('button'), layout=document.createElement('div');
  layout.className='gl-layout';
  layout.setAttribute('role','group');
  layout.setAttribute('aria-label','游戏视图');
  for(const button of [list,covers])button.setAttribute('aria-controls',grid.id);
  covers.type='button';
  covers.className='gl-covers';
  covers.innerHTML=svg('covers')+'<span>封面</span>';
  covers.setAttribute('aria-label','封面网格');
  covers.title='封面网格';
  list.querySelector('span').textContent='列表';
  list.title='紧凑列表';
  list.before(layout);
  layout.append(covers,list);
  blank.insertAdjacentHTML('afterbegin','<span class="gl-empty-icon" aria-hidden="true"></span>');
  function setCompact(compact,save=false){
    root.classList.toggle('gl-compact',compact);
    covers.setAttribute('aria-pressed',String(!compact));
    list.setAttribute('aria-pressed',String(compact));
    scroll.scrollTop=0;
    if(save)try {localStorage.setItem('shore.games.layout',compact?'compact':'covers')} catch {}
  }
  try { setCompact(localStorage.getItem('shore.games.layout')==='compact'); } catch { setCompact(false); }
  covers.onclick=()=>{if(root.classList.contains('gl-compact'))setCompact(false,true)};
  list.onclick=()=>{if(!root.classList.contains('gl-compact'))setCompact(true,true)};
  function enter(){load();render();focusSearch()}
  function returned(){
    if(!active())return;
    load();
    if(current==='recent'||current==='liked')render();
    else selections.forEach(syncLike);
  }
  function back(){
    if(input.value){input.value='';render(true);focusSearch();return true}
    if(current!=='all'){choose('all');focusSearch();return true}
    return false;
  }
  for(const [key,name] of Object.entries(groups)){
    const b=document.createElement('button');b.type='button';b.dataset.kind=key;
    b.setAttribute('aria-controls','glCards glEmpty');
    if(icons[key]||key==='liked')b.innerHTML=svg(key==='liked'?'heart':key);
    b.append(name);b.onclick=()=>choose(key);cats.append(b);
  }
  // A search refines the active collection. Switching collections keeps the query.
  input.oninput=()=>render(true);
  cats.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
    const buttons=[...cats.children], i=buttons.indexOf(e.target);
    if(i<0)return;
    const next={Home:0,End:buttons.length-1,ArrowLeft:(i+buttons.length-1)%buttons.length,ArrowRight:(i+1)%buttons.length}[e.key];
    if(e.key==='ArrowDown'){
      e.preventDefault();
      (grid.querySelector('.gl-open')||$('glReset')).focus();
    }else if(next!=null){
      e.preventDefault();
      buttons[next].focus();
      choose(buttons[next].dataset.kind);
    }
  };
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Escape'&&input.value){e.preventDefault();e.stopPropagation();back();return}
    if(e.key==='ArrowDown'||e.key==='Enter'){
      e.preventDefault();
      if(e.key==='ArrowDown')(grid.querySelector('.gl-open')||$('glReset')).focus();
      else if(!e.repeat)launch(selections[0]);
    }
  };
  grid.addEventListener('keydown',e=>{
    if(!e.target.classList.contains('gl-open')||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='Home'||e.key==='End'){
      e.preventDefault();
      (e.key==='Home'?grid.firstElementChild:grid.lastElementChild).querySelector('.gl-open').focus();
      return;
    }
    const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:columns,ArrowUp:-columns}[e.key];
    if(!delta)return;
    e.preventDefault();
    const next=selections.findIndex(it=>it.id===e.target.closest('article').dataset.game)+delta;
    if(next<0)focusSearch();
    else grid.children[next]?.querySelector('.gl-open')?.focus();
  });
  $('glReset').onclick=()=>{choose('all',true);focusSearch()};
  $('glFiles').onclick=()=>window.ArcadeFiles.open();
  $('glHall').onclick=()=>{
    window.ShoreHall.open('all');
    document.getElementById('tsHall')?.addEventListener('close',returned,{once:true});
  };
  $('arcadeFilesDialog').addEventListener('close',returned);
  window.addEventListener('focus',()=>{if(!arcade.isOpen())returned()});
  function labelPalette(){
    const palette=document.querySelector('.v37-cmd-input');
    if(!palette)return;
    palette.placeholder='搜索游戏、页面、角色或设置，输入 > 查看指令';
    palette.setAttribute('aria-label','搜索游戏、页面、角色或设置');
  }
  labelPalette();
  window.addEventListener('DOMContentLoaded',labelPalette,{once:true});
  const destinations=[
    {kind:'PAGE',title:'游戏库',meta:'Ctrl G',search:'游戏库 游戏 小游戏 星海游乐场 游乐场 3D空间 演武 挑战 休闲工坊 arcade games',run:open},
    {kind:'ACTION',title:'桌宠便签',meta:'Ctrl N',search:'便签 桌宠便签 便利贴 记事 备忘 提醒 便条 notes memo',run:()=>window.ShoreHaven.openNotes()}
  ];
  const gameCommands=games.map(it=>({kind:'游戏',title:it.name,meta:it.genre,search:it.keywords,run:()=>launch(it)}));
  gameCommands.push({kind:'游戏',title:'液体猫咪 3D · 互动版',meta:'摸摸猫咪',search:'液体猫咪 互动版 撸猫 摸猫',run:()=>launch(byId.get('catomino'),false,true)});
  function commands(){
    return document.querySelector('.v37-cmd-input')?.value.trim()?[...destinations,...gameCommands,...(window.EfficiencyTools?.commands()||[])]:destinations;
  }
  // A tray deep link can activate this tab before this script registers.
  if(active())enter();
  return {enter,open,focusSearch,back,played,returned,commands};
})();
