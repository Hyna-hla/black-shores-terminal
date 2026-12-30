'use strict';
// Both windows use the same catalogue. Only the pet window owns the audio element.
window.CoastRadio = (() => {
  const added = [{"id":"ferry","name":"末班渡轮","en":"Last Ferry","style":"城市流行","bpm":104,"beats":4,"measures":36,"duration":83.0769,"peaks":[70,76,74,74,74,77,70,75,75,76,79,85,83,76,83,77,79,77,81,82,78,79,79,77,69,79,77,72,86,82,83,77,78,73,76,86,82,65,81,76,82,86,83,81,83,81,84,86,85,88,82,66,67,67,78,46,8],"cover":"../../src/landscapes/deck.png"},{"id":"lime","name":"青柠汽水","en":"Lime Soda","style":"波萨诺瓦","bpm":88,"beats":4,"measures":34,"duration":92.7273,"peaks":[73,71,74,69,75,71,73,83,82,82,83,82,81,81,83,83,85,85,83,83,82,74,80,72,73,81,67,82,76,77,81,70,83,74,77,77,77,78,77,75,82,85,84,86,86,85,83,87,83,87,86,87,85,82,66,24,8],"cover":"../../src/landscapes/garden.png"},{"id":"osmanthus","name":"桂雨入弦","en":"Osmanthus Rain","style":"江南丝竹","bpm":76,"beats":4,"measures":34,"duration":107.3684,"peaks":[72,68,74,68,67,66,70,85,81,80,80,69,59,82,69,74,83,78,76,73,77,69,75,74,75,83,76,88,72,72,79,62,86,82,81,79,77,86,68,84,73,65,78,68,75,78,73,88,81,86,82,74,74,82,78,38,8],"cover":"mist.webp"},{"id":"relay","name":"流星接力","en":"Star Relay","style":"液态鼓打贝斯","bpm":168,"beats":4,"measures":64,"duration":91.4286,"peaks":[73,74,72,70,70,71,70,73,84,82,85,81,84,79,78,82,83,79,83,81,83,76,77,73,78,76,77,76,79,83,81,75,79,78,79,77,72,81,74,82,87,84,85,79,86,82,80,82,84,81,87,83,86,75,67,70,27],"cover":"beacon.png"},{"id":"lantern","name":"灯塔守夜人","en":"Beacon Keeper","style":"电影管弦","bpm":84,"beats":4,"measures":36,"duration":102.8571,"peaks":[68,70,72,66,67,68,68,81,77,73,79,73,78,80,77,83,80,79,79,76,79,74,82,80,71,84,80,82,78,85,87,79,74,74,74,77,71,73,80,84,83,85,83,80,84,82,86,80,86,87,80,66,66,65,71,20,8],"cover":"../../src/landscapes/coast.png"},{"id":"raincheck","name":"雨停之前","en":"Rain Check","style":"低保真嘻哈","bpm":72,"beats":4,"measures":34,"duration":113.3333,"peaks":[67,76,76,73,69,74,74,80,80,85,73,80,84,79,84,81,84,77,77,86,75,75,79,75,76,78,72,74,73,69,80,73,75,73,69,80,72,74,80,78,80,80,87,86,80,83,82,83,84,85,82,84,82,89,74,42,8],"cover":"shores.png"},{"id":"alley","name":"石板巷舞会","en":"Rue des Pavés","style":"法式手风琴","bpm":116,"beats":3,"measures":56,"duration":86.8966,"peaks":[66,66,69,68,75,86,83,82,81,82,82,80,83,81,79,81,83,79,79,82,78,75,78,78,77,78,79,74,82,77,81,76,75,75,77,75,70,81,87,83,82,86,84,84,84,88,83,87,84,84,81,81,79,73,66,60,8],"cover":"rinascita.jpg"},{"id":"pixel","name":"像素潮汐","en":"Pixel Tide","style":"八位芯片","bpm":140,"beats":4,"measures":56,"duration":96.0,"peaks":[73,74,73,75,83,86,83,86,77,78,78,78,81,83,82,80,78,78,77,76,74,78,78,79,79,82,80,80,80,80,74,79,80,81,77,79,77,89,85,87,85,83,81,84,83,84,84,83,83,87,85,85,85,73,70,71,27],"cover":"../../src/landscapes/coast.png"},{"id":"velvet","name":"蓝丝绒席","en":"Blue Velvet","style":"冷爵士","bpm":92,"beats":4,"measures":36,"duration":93.913,"peaks":[59,67,69,70,68,60,75,83,82,83,72,66,81,81,80,77,79,87,76,64,59,50,51,65,71,52,53,48,81,88,86,71,68,72,71,68,67,60,84,85,86,84,74,77,82,84,73,83,83,86,73,67,63,50,63,8,8],"cover":"../../src/landscapes/deck.png"},{"id":"sunroad","name":"沿海公路","en":"Coast Highway","style":"独立摇滚","bpm":124,"beats":4,"measures":52,"duration":100.6452,"peaks":[71,73,74,71,74,81,83,84,82,82,80,81,79,75,81,81,81,77,70,71,71,71,71,72,71,70,75,75,74,75,77,81,80,83,81,80,82,81,81,80,86,87,86,81,82,81,83,81,79,86,85,85,78,68,66,62,8],"cover":"../../src/landscapes/coast.png"},{"id":"salt","name":"盐与松木","en":"Salt and Pine","style":"凯尔特民谣","bpm":110,"beats":4,"measures":44,"duration":96.0,"peaks":[71,71,71,72,72,78,82,79,85,84,79,80,81,80,81,83,84,82,84,84,78,81,83,78,79,78,79,80,76,79,79,77,81,80,75,81,75,77,76,87,85,85,89,84,81,83,84,81,85,85,86,86,86,86,81,54,8],"cover":"../../src/landscapes/garden.png"},{"id":"neon","name":"霓虹潜航","en":"Neon Dive","style":"合成器浪潮","bpm":100,"beats":4,"measures":44,"duration":105.6,"peaks":[73,73,75,71,73,81,83,84,83,83,82,80,80,83,82,82,84,81,78,73,74,77,76,75,78,77,81,79,75,82,77,80,77,70,72,72,72,72,68,87,85,86,86,84,83,84,83,85,84,87,84,81,68,70,71,57,8],"cover":"beacon.png"},{"id":"sunroom","name":"午后三点","en":"Three PM","style":"指弹木吉他","bpm":82,"beats":4,"measures":32,"duration":93.6585,"peaks":[65,68,67,68,68,65,67,70,82,80,77,79,76,79,78,81,80,80,83,81,86,69,41,83,82,83,85,82,60,49,81,87,75,73,74,69,82,83,79,85,82,83,77,84,83,80,87,86,83,83,69,70,60,66,34,8,8],"cover":"../../src/landscapes/garden.png"},{"id":"prism","name":"棱镜派对","en":"Prism Club","style":"迪斯科放克","bpm":116,"beats":4,"measures":46,"duration":95.1724,"peaks":[76,77,78,79,76,81,81,83,81,86,80,82,81,80,84,84,84,86,84,79,80,81,82,84,80,78,76,76,79,75,79,79,76,81,75,85,86,85,84,87,84,90,85,85,86,85,84,85,84,81,81,78,80,81,83,59,8],"cover":"rinascita.jpg"},{"id":"tango","name":"红帆舞步","en":"Scarlet Sail","style":"探戈","bpm":108,"beats":4,"measures":40,"duration":88.8889,"peaks":[62,71,73,74,68,72,68,70,67,75,76,79,79,76,81,80,82,81,80,81,78,78,76,68,75,77,85,89,74,74,78,84,81,86,77,71,70,74,74,69,83,85,82,82,81,76,74,81,81,88,88,77,71,63,67,38,8],"cover":"../../src/landscapes/deck.png"},{"id":"deep","name":"水下花园","en":"Pelagic Bloom","style":"深浩室","bpm":120,"beats":4,"measures":56,"duration":112.0,"peaks":[75,74,75,73,72,72,73,74,82,84,84,85,82,82,83,83,84,83,84,84,78,80,76,80,76,80,79,80,80,80,79,80,77,80,80,81,77,78,74,77,75,86,86,87,85,86,84,86,86,86,86,85,83,68,69,68,8],"cover":"mist.webp"},{"id":"dust","name":"远星驿站","en":"Dust Station","style":"西部原声","bpm":94,"beats":4,"measures":40,"duration":102.1277,"peaks":[67,65,63,70,72,70,73,73,80,87,86,80,80,79,81,83,82,85,72,84,72,76,78,79,68,68,69,67,76,82,83,79,79,74,75,80,73,78,80,76,89,89,84,81,79,81,85,85,86,77,85,78,64,61,64,63,8],"cover":"shores.png"},{"id":"frost","name":"霜落琴键","en":"First Frost","style":"新古典钢琴","bpm":68,"beats":4,"measures":30,"duration":105.8824,"peaks":[64,70,65,73,85,72,68,82,75,84,71,80,71,82,69,80,84,83,72,72,79,80,66,79,83,80,68,86,82,80,69,70,72,70,72,76,69,64,86,86,84,76,79,83,79,69,86,82,80,83,87,84,80,76,58,11,8],"cover":"mist.webp"},{"id":"palm","name":"椰影小岛","en":"Palm Island","style":"雷鬼","bpm":80,"beats":4,"measures":34,"duration":102.0,"peaks":[76,76,76,75,75,75,77,83,84,81,84,82,83,83,85,83,79,81,79,82,78,80,80,80,80,79,78,76,76,77,76,77,79,74,74,72,69,75,71,67,83,85,87,84,86,85,84,86,86,84,82,85,84,83,68,22,8],"cover":"../../src/landscapes/coast.png"},{"id":"aurora","name":"极光眠海","en":"Aurora Drift","style":"太空氛围","bpm":64,"beats":4,"measures":30,"duration":112.5,"peaks":[76,70,74,65,75,70,80,80,82,77,81,85,86,83,83,80,79,81,79,75,67,77,57,76,64,80,77,75,76,81,80,77,80,82,82,76,83,83,86,81,84,87,89,85,85,83,83,82,85,77,67,67,58,73,32,8,8],"cover":"beacon.png"}];
  const originals = [
    {style:'钢琴夜曲',bpm:76,duration:111.06},
    {style:'三拍圆舞曲',bpm:102,duration:91.65}
  ];
  const info=originals.concat(added);
  const modeKey='omni-shore-play-mode';
  const pad=n=>String(n).padStart(2,'0');
  const clock=n=>Math.floor(n/60)+':'+pad(Math.floor(n%60));
  function restore(list){
    const last=localStorage.getItem('omni-shore-song');
    return Math.max(0,list.findIndex(t=>t.id===last));
  }
  function phase(song,elapsed){
    return {rate:song.bpm,phase:(elapsed*song.bpm/60%2)*Math.PI*2};
  }
  const modes={all:'列表循环',shuffle:'随机漫游',one:'单曲循环'};
  const readMode=()=>{const m=localStorage.getItem(modeKey);return Object.hasOwn(modes,m)?m:'all'};
  const cycle={all:'shuffle',shuffle:'one',one:'all'};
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
      mode.textContent=modes[current];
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
    const filter=make('label','coast-filter');
    const search=make('input','coast-search'),hits=make('span','coast-hits');
    search.type='search';search.autocomplete='off';
    search.placeholder='搜索中文名、英文名或曲风';
    search.setAttribute('aria-label',search.placeholder);
    hits.setAttribute('role','status');
    filter.append(search,hits);
    tracks[0].before(filter,list);
    const title=studio.querySelector('strong');
    const now=make('div','coast-now');
    const desk=make('div','coast-id');
    title.before(now);
    now.append(title,desk);
    const code=studio.querySelector('small');
    const meter=Array.from(studio.querySelectorAll('.to-eq i'));
    tracks.forEach((t,i)=>{
      const clockTag=make('span','coast-time',clock(info[i].duration));
      const subtitle=t.querySelector('small');
      const en=subtitle.textContent;
      subtitle.textContent=info[i].style+' · '+en;
      t.title=t.querySelector('b').textContent+' / '+en+' · '+info[i].style+' · '+clockTag.textContent;
      t.lastElementChild.before(clockTag);
      t.querySelector('i').append(make('span','coast-num',pad(i+1)));
      list.append(t);
    });
    const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
    const names=tracks.map(t=>normalize(t.title));
    const empty=make('p','coast-empty','没找到这首曲目，试试其他歌名或曲风');
    list.append(empty);
    let active=-1;
    studio.querySelector('.to-next').addEventListener('click',e=>{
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
      empty.hidden=n>0;hits.textContent=n+' 首';
      list.scrollTop=0;
      if(!search.value)reveal();
    }
    search.oninput=filterSongs;
    search.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'&&search.value){e.preventDefault();e.stopPropagation();search.value='';filterSongs()}
      if(e.key==='ArrowDown'){e.preventDefault();tracks.find(t=>!t.hidden)?.focus()}
    };
    filterSongs();
    function reveal(){
      if(active<0||tracks[active].hidden||!d.open||!list.clientHeight)return;
      const t=tracks[active],top=t.offsetTop,bottom=top+t.offsetHeight;
      if(top<list.scrollTop+1||bottom>list.scrollTop+list.clientHeight-1)
        list.scrollTop=top-(list.clientHeight-t.offsetHeight)/2;
    }
    function update(){
      if(!d.open){active=-1;return}
      const index=tracks.findIndex(t=>t.getAttribute('aria-pressed')==='true');
      if(index<0 || index===active)return;
      active=index;
      remember(index);
      const data=info[index];
      count.textContent=pad(index+1)+' / '+pad(tracks.length);
      code.textContent='COAST RADIO　/　'+pad(index+1);
      desk.textContent=data.style+' · '+data.bpm+' BPM';
      const heights=data.peaks;
      meter.forEach((el,i)=>{
        if(!el.dataset.base)el.dataset.base=el.style.height;
        el.style.height=heights?Math.max(8,(heights[i]-55)*2.34)+'%':el.dataset.base;
      });
      // Keep the song in view without stealing keyboard focus or scrolling the window.
      reveal();
    }
    new ResizeObserver(reveal).observe(list);
    const obs=new MutationObserver(update);
    tracks.forEach(t=>obs.observe(t,{attributes:true,attributeFilter:['aria-pressed']}));
    obs.observe(d,{attributes:true,attributeFilter:['open']});
    list.addEventListener('keydown',e=>{
      const shown=tracks.filter(t=>!t.hidden);
      const i=shown.indexOf(e.target);
      if(i<0)return;
      const j=({ArrowDown:Math.min(i+1,shown.length-1),ArrowUp:Math.max(i-1,0),Home:0,End:shown.length-1})[e.key];
      if(j==null)return;
      e.preventDefault();
      e.stopPropagation();
      shown[j].focus();
    });
    update();
  }
  return Object.freeze({added,restore,phase,advance,nextIndex,remember,mount,duration:i=>info[i]?.duration||0});
})();
