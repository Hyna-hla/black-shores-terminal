'use strict';
// The gallery and the cassette player have different renderers but share one
// library, filter and selection. Entering a view never changes the main pet.
(() => {
  const desktop = !!window.settingsAPI;
  const styleURL = new URL('cast-library.css', document.currentScript.src).href;
  const control = () => window.__BS_CONTROL__;
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    return node;
  };
  const paths = {
    deck:'M4 4.5h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2v-11q0-2 2-2ZM6 19.5 8 15h8l2 4.5M8.5 8h7a2 2 0 0 1 0 4h-7a2 2 0 0 1 0-4ZM9 10h.1m5.8 0h.1',
    grid:'M3.5 3.5h6.4v6.4H3.5zM14.1 3.5h6.4v6.4h-6.4zM3.5 14.1h6.4v6.4H3.5zM14.1 14.1h6.4v6.4h-6.4z',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
    star:'m12 3 3 6 6.5 1-4.7 4.6 1.1 6.4L12 18l-5.9 3 1.1-6.4L2.5 10 9 9z'
  };
  const icon = (key) => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('viewBox','0 0 24 24');
    path.setAttribute('d',paths[key]);
    svg.append(path);
    return svg;
  };
  function modes(inDeck, group = el('div','')) {
    group.classList.add('library-modes');
    group.setAttribute('role','group');
    group.setAttribute('aria-label','角色库视图');
    for (const [key,text] of [['grid','图鉴'],['deck','卡带']]) {
      const b = el('button','',text);
      b.dataset.view = key;
      b.prepend(icon(key));
      const active = (key==='deck') === inDeck;
      b.setAttribute('aria-pressed',String(active));
      b.title = key==='deck' ? '卡带视图 · 抽出、装载和浏览角色' : '图鉴视图 · 搜索、收藏、管理角色';
      if (!active) b.onclick = () => inDeck ? library.back() : library.tapes();
      group.append(b);
    }
    group.onkeydown=e=>{
      if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const first=e.key==='ArrowLeft'||e.key==='Home';
      (first?group.firstElementChild:group.lastElementChild).focus({preventScroll:true});
    };
    return group;
  }
  function visibleGridId() {
    const box = document.querySelector(desktop ? '#tab-roster' : '#cards')?.getBoundingClientRect();
    if (!box?.height) return null;
    const cards = document.querySelectorAll(desktop ? '#charGrid .char-card' : '#cards .role');
    let first,main;
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      if (r.bottom < box.top + r.height * .4 || r.top > box.bottom - r.height * .4) continue;
      const id = c.dataset.charId || c.dataset.id;
      if (id===library.selected || c.contains(document.activeElement)) return id;
      if (c.matches('.main-active,.active')) main=id;
      first ||= id;
    }
    return main || first;
  }
  const norm = s => String(s || '').trim().normalize('NFKC').toLowerCase();
  const library = {
    group:'all', query:'', selected:'', pending:'', returnId:'',
    islandFor:null, islandNames:[], onCloseDeck:null,
    filter(c, group=this.group) {
      if (group==='all') return true;
      if (group===':star') return window.CastShelf.has(c);
      if (group==='custom') return c.gameId==='custom' || c.builtin===false;
      if (group.startsWith(':island')) return this.islandFor?.(c.id) === Number(group.slice(7));
      return c.gameId===group;
    },
    matches(c,query=this.query) {
      const text = norm(query);
      if(!text)return true;
      const fields=[c.name,c.nameEn,c.id,c.gameName,c.gameId].map(norm);
      return text.split(/\s+/).every(word=>fields.some(v=>v.includes(word)));
    },
    islandGroup(chars) {
      if (!this.group.startsWith(':island')) return [];
      const label = this.islandNames[Number(this.group.slice(7))];
      return [{id:this.group,label,nameZh:label,count:chars.filter(c=>this.filter(c)).length}];
    },
    tapes(id) {
      this.pending = id || visibleGridId() || control()?.getSnapshot()?.current?.character || '';
      this.focusDeck = desktop && document.activeElement?.matches(':focus-visible');
      this.returnId = '';
      control().openPage('shelf');
    },
    back() {
      if (window.OmniAtlas?.page !== 'shelf') return false;
      this.returnId = this.selected;
      this.onCloseDeck?.();
      if (!desktop) window.OmniAtlas.hide(true);
      control().openPage('roster');
      return true;
    },
    restore() {
      const id = this.returnId;
      this.returnId='';
      if (!id) return;
      requestAnimationFrame(()=>{
        const root = document.getElementById(desktop?'charGrid':'cards');
        const card = root.querySelector(desktop ? '[data-char-id="'+CSS.escape(id)+'"]' : '[data-id="'+CSS.escape(id)+'"]');
        if (!card?.getClientRects().length || window.OmniAtlas.page) return;
        root.querySelectorAll('.tape-return').forEach(c=>c.classList.remove('tape-return'));
        card.classList.add('tape-return');
        const box = document.getElementById(desktop?'tab-roster':'cards');
        const viewport = box.getBoundingClientRect(), r=card.getBoundingClientRect();
        if (r.top < viewport.top+7 || r.bottom > viewport.bottom-7) {
          box.scrollTop += r.top-viewport.top-(viewport.height-r.height)*.5;
        }
        if(desktop)card.querySelector('.tape-link')?.focus({preventScroll:true});
        clearTimeout(this.restoreTimer);
        this.restoreTimer=setTimeout(()=>card.classList.remove('tape-return'),1600);
      });
    },
    link(c) {
      const b=el('button','tape-link','卡带');
      b.prepend(icon('deck'));
      b.title='查看卡带 · '+c.name;
      b.setAttribute('aria-label',b.title);
      b.onclick=()=>this.tapes(c.id);
      return b;
    },
    mount({root,islands,islandOf,inspect,interrupt,onChange}) {
      this.islandFor=islandOf;
      this.islandNames=islands.map(i=>i.name);
      this.onCloseDeck=interrupt;
      const get=id=>root.getElementById(id);
      const css=el('link','');
      css.rel='stylesheet';css.href=styleURL;
      root.append(css);
      const head=root.querySelector('#tab-shelf .library-title');
      const heading=head.querySelector('h2');
      heading.textContent='角色库';
      heading.setAttribute('aria-label','角色库');
      head.replaceChildren(heading,modes(true));
      get('tab-shelf').setAttribute('aria-label','角色库 · 卡带');
      get('closeBtn')?.addEventListener('click',event=>{
        if(window.OmniAtlas.page!=='shelf')return;
        event.preventDefault();event.stopImmediatePropagation();
        library.back();
      },true);
      const oldGrid=get('gridMode');
      const pinHolder=el('div','deck-pin');
      oldGrid.before(pinHolder);
      const nav=root.querySelector('nav [data-tab="shelf"]');
      if(nav){
        nav.textContent='角色库';
        nav.addEventListener('click',event=>{
          event.preventDefault();event.stopImmediatePropagation();
          if(!library.back()){
            window.OmniAtlas.hide(true);
            control().openPage('roster');
          }
        },true);
      }
      const filter=get('collection'),search=get('findRole');
      search.placeholder='搜索角色';
      search.setAttribute('aria-label','搜索角色、作品或 ID');
      const empty=el('div','deck-empty'),message=el('span','');
      empty.hidden=true;
      message.setAttribute('role','status');
      const clear=el('button','deck-clear','清除筛选');
      clear.onclick=()=>{
        filter.value=this.group='all';search.value=this.query='';onChange();search.focus({preventScroll:true});
      };
      empty.append(icon('deck'),message,clear);
      get('collectionID').parentElement.append(empty);
      get('volumes')?.setAttribute('aria-live','polite');
      let lastGames='';
      function options(chars) {
        const snapshot=control().getSnapshot();
        const games=snapshot.games || [];
        const custom=chars.some(c=>!c.builtin || c.gameId==='custom');
        const signature=JSON.stringify([custom,games.map(g=>[g.id,g.nameZh]),chars.map(c=>c.gameId)]);
        if (signature!==lastGames){
          lastGames=signature;
          filter.replaceChildren(new Option('全部角色','all'),new Option('我的收藏',':star'));
          const works=el('optgroup','');works.label='按作品';
          for (const g of games) if(chars.some(c=>c.gameId===g.id))works.append(new Option(g.nameZh,g.id));
          if(custom && !games.some(g=>g.id==='custom'))works.append(new Option('自定义','custom'));
          const ports=el('optgroup','');ports.label='按驻岛';
          islands.forEach((v,i)=>ports.append(new Option(v.name,':island'+i)));
          filter.append(works,ports);
        }
        if (![...filter.options].some(o=>o.value===library.group))library.group='all';
        if(filter.value!==library.group)filter.value=library.group;
        if(search.value!==library.query)search.value=library.query;
      }
      function focus(c) {
        library.selected=c?.id || '';
        empty.hidden=clear.hidden=!!c;
        // The shelf assigns aria-pressed after this callback. Hand off keyboard
        // focus on the next frame, without scrolling the cassette rack.
        if(library.focusDeck){
          library.focusDeck=false;
          requestAnimationFrame(()=>{
            if(window.OmniAtlas?.page!=='shelf'||root.activeElement)return;
            (root.querySelector('.volume[aria-pressed=true]')||clear).focus({preventScroll:true});
          });
        }
        const raw=control().getSnapshot().characters.find(v=>v.id===c?.id);
        const key=raw?.id+'-'+(raw && CastShelf.has(raw));
        if(pinHolder.dataset.key!==key) {
          pinHolder.dataset.key=key;
          pinHolder.replaceChildren();
          if(raw)pinHolder.append(CastShelf.pin(raw,()=>{
            window.dispatchEvent(new Event('cast-shelf-change'));
            onChange();
            (pinHolder.querySelector('button')||clear).focus({preventScroll:true});
          }));
        }
        pinHolder.hidden=!raw;
        if(!c){
          const unstarred=library.group===':star'&&!library.query.trim();
          message.textContent=unstarred?'还没有收藏的卡带':'没有符合筛选条件的卡带';
          clear.textContent=unstarred?'浏览全部角色':'清除筛选';
          get('bookLocation').textContent=unstarred?'点星标收藏角色，再来这里查看。':'换个名字、作品或驻岛试试。';
        }
      }
      filter.onchange=()=>{this.group=filter.value;onChange()};
      search.oninput=()=>{this.query=search.value;onChange()};
      search.onkeydown=e=>{
        if(e.key==='Escape'&&search.value&&!e.isComposing){
          e.preventDefault();e.stopPropagation();search.value=this.query='';onChange();
        }
      };
      return {options,focus};
    }
  };
  window.ShoreLibrary=library;
  const slot=document.getElementById('libraryModes');
  modes(false,slot);
  if(desktop){
    const search=document.getElementById('rosterSearch'),grid=document.getElementById('charGrid');
    const field=el('label','library-search'),count=el('span','library-hits');
    const total=document.getElementById('rosterCountChip');
    if(total)slot.before(total);
    search.placeholder='角色、作品或 ID';
    search.setAttribute('aria-controls',grid.id);
    count.hidden=true;
    count.setAttribute('role','status');
    search.before(field);field.append(icon('search'),search,count);
    search.addEventListener('keydown',e=>{
      if(e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||
        !['ArrowDown','Enter'].includes(e.key))return;
      e.preventDefault();
      grid.querySelector('.shore-preview,.roster-empty button')?.focus();
    });
    grid.addEventListener('keydown',e=>{
      if(!e.target.matches('.shore-preview')||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
      const items=[...grid.querySelectorAll('.shore-preview')];
      const i=items.indexOf(e.target);
      const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const at={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-columns,ArrowDown:i+columns,Home:0,End:items.length-1}[e.key];
      e.preventDefault();e.stopPropagation();
      if(e.key==='ArrowUp'&&at<0)search.focus();
      else items[Math.max(0,Math.min(at,items.length-1))]?.focus();
    });
    // The shell owns the portrait cache and assigns src asynchronously. Set
    // native loading hints on insertion without requesting a second portrait.
    function prepareCard(card){
      const image=card.querySelector('.pic img');
      if(!image)return;
      image.loading='lazy';
      image.decoding='async';
      if(card.classList.contains('main-active'))card.setAttribute('aria-current','true');
      for(const button of card.querySelectorAll('.char-card-actions button')){
        button.setAttribute('aria-label',button.textContent+' · '+image.alt);
      }
    }
    // The shell rebuilds the grid for queries, filters, imports and changes made in the deck.
    new MutationObserver(records=>{
      for(const record of records)for(const node of record.addedNodes){
        if(node.isConnected&&node.matches?.('.char-card'))prepareCard(node);
      }
      const blank=grid.querySelector('.roster-empty');
      if(blank&&!blank.querySelector('svg')){
        blank.prepend(icon(library.group===':star'&&!library.query.trim()?'star':'search'));
        if(library.query.trim())blank.querySelector('button').before(el('small','','试试角色名、作品名或 ID，也可以用空格组合搜索。'));
      }
      const searching=!!library.query.trim();
      count.hidden=!searching;
      count.textContent=searching?(blank?0:grid.childElementCount)+' 位':'';
    }).observe(grid,{childList:true});
  }
})();
