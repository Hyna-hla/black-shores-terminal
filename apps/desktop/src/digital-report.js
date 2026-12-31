'use strict';

(() => {
  const api = window.settingsAPI;
  const dialog = document.createElement('dialog');
  dialog.id = 'reportDialog';
  dialog.setAttribute('aria-labelledby', 'drTitle');
  const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  dialog.innerHTML = `<div class="dr-layout">
    <div class="dr-preview">
      <div class="dr-sheet"><canvas width="1360" height="1150" id="drCard" role="img"></canvas></div>
      <button type="button" id="drZoom" aria-label="原尺寸查看海报" title="原尺寸查看海报" aria-pressed="false">${icon('M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6')}</button>
    </div>
    <div class="dr-side">
      <div class="dr-head"><h2 id="drTitle">数字生活报告</h2>
        <button type="button" id="drClose" aria-label="关闭报告">${icon('M5 5l14 14M19 5 5 19')}</button>
      </div>
      <div class="dr-switch" role="group" aria-label="报告范围">
        <button type="button" data-period="day" aria-pressed="true">日报 · 今天</button>
        <button type="button" data-period="week" aria-pressed="false">周报 · 近七天</button>
      </div>
      <div class="dr-info">
        <div class="dr-time"><div><b id="drRange"></b><p id="drTime"></p></div><button type="button" id="drRefresh">${icon('M20 11a8 8 0 1 0-2 6M20 4v7h-7')}刷新</button></div>
        <div class="dr-apps"><b>应用时长</b><button type="button" id="drAllApps" aria-haspopup="dialog">查看全部 ›</button></div>
        <strong id="drAppTotal"></strong><div id="drTop"></div>
        <label class="dr-include"><input type="checkbox" id="drIncludeApps">在图片中显示前三名应用</label>
        <details><summary>统计说明</summary>
          <p id="drInput"></p>
          <p><b>应用</b>合并同名进程的前台时间（含终端本身）。外部游戏会同时计入应用与游戏。</p>
          <p><b>游戏</b>游乐场与已识别游戏的前台时间，重叠时段只算一次。</p>
          <p><b>专注</b>按完成日汇总所有伙伴的专注时长。</p>
        </details>
      </div>
      <div class="dr-save">
        <p id="drHint" role="status" aria-live="polite"></p>
        <button type="button" id="drExport" disabled>${icon('M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4')}导出 PNG 图片</button>
      </div>
    </div>
  </div>`;
  document.body.append(dialog);
  const $ = id => dialog.querySelector('#' + id);
  const canvas = $('drCard');
  const ctx = canvas.getContext('2d', {alpha:false});
  const periods = [...dialog.querySelectorAll('[data-period]')];
  let snapshot, period = 'day', revision = 0, exporting = false, art, midnightTimer;
  const fmt = new Intl.NumberFormat('zh-CN');
  const n = v => v == null ? '—' : fmt.format(v);
  const date = day => day.replaceAll('-', '.');
  const pad = v => String(v).padStart(2, '0');
  const localTime = t => pad(t.getHours()) + ':' + pad(t.getMinutes());
  const font = '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  const ink = '#153950', slate = '#506a79', teal = '#08786e', amber = '#b75a23';
  const usage = window.ShoreUsage;
  function text(value, x, y, size, color = ink, weight = 500, align = 'left', maxWidth = 1300) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), x, y, maxWidth);
  }
  function ellipsis(value, width, size, weight) {
    ctx.font = weight + ' ' + size + 'px ' + font;
    if (ctx.measureText(value).width <= width) return value;
    const chars = Array.from(value);
    while (chars.length && ctx.measureText(chars.join('')+'…').width > width) chars.pop();
    return chars.join('')+'…';
  }
  function gradient(x, y, x2, y2, ...colors) {
    const g = ctx.createLinearGradient(x, y, x2, y2);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  }
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  function box(x, y, w, h, radius, fill, stroke) {
    if (w<=0 || h<=0) return;
    ctx.beginPath();ctx.roundRect(x,y,w,h,radius);
    ctx.fillStyle=fill;ctx.fill();
    if (stroke) { ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke(); }
  }
  function dot(x, y, r, color) {
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  }
  function line(x1, y1, x2, y2, stroke, width = 2) {
    ctx.beginPath();ctx.strokeStyle=stroke;ctx.lineWidth=width;
    ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  }
  function star(x, y, r, fill) {
    ctx.beginPath();ctx.fillStyle=fill;ctx.moveTo(x,y-r);
    ctx.quadraticCurveTo(x+r*.1,y-r*.1,x+r,y);
    ctx.quadraticCurveTo(x+r*.1,y+r*.1,x,y+r);
    ctx.quadraticCurveTo(x-r*.1,y+r*.1,x-r,y);
    ctx.quadraticCurveTo(x-r*.1,y-r*.1,x,y-r);ctx.fill();
  }
  function glyph(path, x, y, size, color) {
    ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);
    ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.lineJoin=ctx.lineCap='round';
    ctx.stroke(new Path2D(path));ctx.restore();
  }
  const glyphs = [
    'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
    'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0zM12 6v4',
    'M4 14a8 8 0 1 0 16 0 8 8 0 0 0-16 0M9 2h6M12 6V2M12 14l3-4',
    'M7 6h10q3 0 4 5l1 6q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-6q1-5 4-5M6 11h4m-2-2v4m7-1h.1M18 10h.1',
  ];
  // A small, stable grain tile keeps successive exports identical without reading the poster back.
  let grain;
  function paperGrain() {
    if (grain) return grain;
    const tile=document.createElement('canvas');
    tile.width=tile.height=144;
    const t=tile.getContext('2d'), pixels=t.createImageData(144,144);
    let seed=721;
    for(let k=0;k<pixels.data.length;k+=4) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      pixels.data[k]=81;pixels.data[k+1]=65;pixels.data[k+2]=36;pixels.data[k+3]=seed>>>28;
    }
    t.putImageData(pixels,0,0);
    grain=ctx.createPattern(tile,'repeat');
    return grain;
  }
  function panel(x,y,w,h,fill,stroke='#214c601c') {
    ctx.save();ctx.shadowColor='#0b405316';ctx.shadowBlur=20;ctx.shadowOffsetY=8;
    box(x,y,w,h,26,fill);ctx.restore();
    ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();
  }
  function header(week, heading, label) {
    const cover=art[week?'week':'day'] || art.day || art.week;
    ctx.fillStyle=gradient(0,0,1360,480,'#09305b','#366c91','#89bdc6');
    ctx.fillRect(0,0,1360,485);
    if (cover) ctx.drawImage(cover,0,-26,1360,524);
    const sky=ctx.createLinearGradient(0,0,950,0);
    sky.addColorStop(0,'#031e40e8');sky.addColorStop(.43,'#092f55af');sky.addColorStop(.8,'#123b5d32');sky.addColorStop(1,'#123b5d00');
    ctx.fillStyle=sky;ctx.fillRect(0,0,1360,480);
    glow(985,134,week?151:238,week?'#ffd47769':'#fff4be33');
    glow(292,52,385,'#64c9fc21');
    // Two translucent foam edges follow the bay, leaving the boat and the lantern unobscured.
    for (const [dy,fill] of [[-21,'#d9f7ff64'],[-10,'#fff9e4aa'],[0,'#fcf9f1']]) {
      ctx.beginPath();ctx.moveTo(0,414+dy);
      ctx.bezierCurveTo(400,484+dy,822,365-dy,1360,442+dy);
      ctx.lineTo(1360,1150);ctx.lineTo(0,1150);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    }
    glow(119,763,437,'#aadddf4f');glow(1308,768,393,'#fadde080');
    ctx.fillStyle=paperGrain();ctx.fillRect(0,0,1360,1150);
    star(82,67,22,'#ffdf9a');star(105,50,7,'#fff1cc');
    text('黑海岸终端',125,67,28,'#fff2d2',650);
    line(289,55,289,80,'#f9e9c882');
    text('潮间小站',313,67,26,'#ecf8ff',500);
    ctx.save();ctx.shadowColor='#021e446b';ctx.shadowBlur=14;ctx.shadowOffsetY=4;
    text(heading,59,159,76,'#ffffff',700);ctx.restore();
    const w=Math.ceil(measure(label,30,600))+98;
    box(64,222,w,59,14,'#08274e59','#d4ecff85');
    glyph('M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 2v6M17 2v6M3 11h18M7 15h3m4 0h3',84,235,32,'#ffdf9c');
    text(label,134,251,30,'#f5fcff',600,'left',w-88);
    dot(98,353,36,'#fff2cf');dot(98,353,33,'#bce0ea');
    if(art.portrait) {
      ctx.save();ctx.beginPath();ctx.arc(98,353,33,0,2*Math.PI);ctx.clip();
      const pic=art.portrait, scale=66/Math.max(pic.naturalWidth,pic.naturalHeight);
      const w=pic.naturalWidth*scale,h=pic.naturalHeight*scale;
      ctx.drawImage(pic,98-w/2,353-h/2,w,h);ctx.restore();
    } else star(98,353,21,'#245b76');
    text('同行伙伴',152,353,24,'#d9ebfb',500);
    const name=ellipsis(art.name,248,30,650);
    text(name,266,352,30,'#ffecbc',650);
    const x=281+ctx.measureText(name).width;
    ctx.save();ctx.translate(x,352);ctx.strokeStyle='#ffdfa5';ctx.lineWidth=2.5;
    ctx.stroke(new Path2D('M0 6C20 4 35 -13 38 -7S20 15 46 5Q68 -4 81 0'));ctx.restore();
    star(x+92,350,9,'#ffe2a4');
  }
  function metric(i, label, value, unit) {
    const x=52+i*319;
    const [color,tint]=[['#216594','#dceefb'],['#5a5a9f','#e8e6fa'],[teal,'#d8f3e9'],[amber,'#ffe8cf']][i];
    panel(x,469,299,202,gradient(x,469,x+190,689,'#fffefa','#fffef9',tint+'a8'));
    box(x+23,493,52,52,17,tint);
    glyph(glyphs[i],x+32,502,34,color);
    text(label,x+90,519,28,ink,600);
    const absent=value==='—';
    const unitLabel=absent?'暂无记录':unit;
    const maxWidth=243-unitLabel.length*24;
    const size=Math.min(63,Math.floor(63*maxWidth/Math.max(1,measure(value,63,700))));
    text(value,x+23,606,Math.max(33,size),ink,700,'left',maxWidth);
    text(unitLabel,x+275,615,24,slate,500,'right');
  }
  function measure(value,size,weight) {
    ctx.font=weight+' '+size+'px '+font;
    return ctx.measureText(String(value)).width;
  }
  function weekChart(days) {
    text('七日节奏',85,751,36,ink,700);
    dot(460,751,9,teal);text('专注',480,751,25,slate,600);
    dot(588,751,9,amber);text('游戏',608,751,25,slate,600);
    text('分钟',790,751,24,slate,500,'right');
    const peak=Math.max(1,...days.flatMap(d=>[d.focus,(d.game||0)/60000]));
    const step=[1,2,5,10,15,20,30,45,60,90,120,180,240,360,480].find(t=>t*3>=peak)||Math.ceil(peak/3);
    const base=973, height=162;
    const todayX=184+(days.length-1)*93;
    box(todayX-39,793,78,235,20,gradient(0,793,0,1028,'#d4f0e997','#c2ece58c'));
    for(let i=0;i<=3;i++) {
      const y=base-height*i/3;
      ctx.setLineDash(i?[5,7]:[]);line(139,y,790,y,i?'#2a63742c':'#2a63744d');ctx.setLineDash([]);
      text(n(i*step),121,y,22,slate,500,'right',62);
    }
    days.forEach((d,i)=>{
      const x=184+93*i, today=i===days.length-1;
      [d.focus,d.game==null?null:d.game/60000].forEach((v,j)=>{
        const left=x-26+j*29;
        if (v==null) { line(left+4,961,left+19,961,'#748d93',4);return; }
        if (!v) return;
        const h=Math.max(4,height*v/(3*step));
        const fill=j?gradient(0,base-h,0,base,'#ffbb69','#dc743b'):gradient(0,base-h,0,base,'#4ac9b3','#087a74');
        box(left,base-h,23,h,[9,9,2,2],fill);
      });
      text(today?'今天':d.date.slice(5).replace('-','/'),x,1006,24,today?teal:slate,today?700:500,'center');
    });
  }
  function dayChart(focus,game) {
    const total=focus+game;
    text('专注与游戏',85,751,36,ink,700);
    if (!total) {
      glyph('M2 14Q6 10 10 14T18 14L22 12M2 19Q6 15 10 19T18 19L22 17M6 10a6 6 0 0 1 12 0',88,827,70,'#488e92');
      text('今天还没有计时记录',188,855,34,ink,600);
      text('完成一次专注，或去游乐场玩一局吧。',88,957,29,slate);
      return;
    }
    text('时长占比',790,751,24,slate,500,'right');
    const ratio=focus/total;
    const gap=focus&&game?8:0, width=705-gap;
    const a=Math.round(width*ratio);
    const left=focus&&game?Math.max(2,Math.min(width-2,a)):a;
    // Both ends of the track are round. The interior seam stays proportional at either extreme.
    ctx.save();ctx.beginPath();ctx.roundRect(86,895,705,42,21);ctx.clip();
    ctx.fillStyle=gradient(86,895,791,933,'#087d78','#47c8ad');ctx.fillRect(86,895,left,42);
    ctx.fillStyle=gradient(86,895,791,933,'#ffca74','#e68645');ctx.fillRect(86+left+gap,895,width-left,42);
    ctx.restore();
    const percent=Math.round(ratio*100);
    const share=(v,p)=>p===0&&v>0?'<1%':p===100&&v<1?'>99%':p+'%';
    dot(96,841,10,teal);text('专注',119,841,29,slate,600);
    text(share(ratio,percent),199,836,51,teal,700);
    dot(555,841,10,amber);text('游戏',578,841,29,slate,600);
    text(share(1-ratio,100-percent),790,836,51,amber,700,'right',139);
    text('按两项记录时长之和计算',86,991,25,slate);
  }
  function appCard(data,include) {
    const {rows,total,enabled}=data;
    panel(844,698,464,350,gradient(844,698,1308,1048,'#0e284e','#144769','#13616f'),'#184967');
    ctx.save();ctx.beginPath();ctx.roundRect(844,698,464,350,26);ctx.clip();
    glow(1260,729,190,'#51b4d046');
    for(let i=1;i<57;i++)dot(854+(i*191)%447,708+(i*73)%325,i%5?1.25:2,'#def3ff61');
    for(let i=0;i<5;i++) {
      ctx.beginPath();ctx.moveTo(841,1015+i*11);
      ctx.bezierCurveTo(1040,1100+i*9,1170,941+i*13,1318,981+i*15);
      ctx.strokeStyle='#98e5ee24';ctx.lineWidth=2;ctx.stroke();
    }
    star(1191,739,10,'#ffe2a9');star(1175,762,5,'#cbeefd');
    ctx.restore();
    text('应用时长',876,751,32,'#ecf9ff',650);
    text(rows.length+' 款',1274,751,25,'#d3e9f5',500,'right');
    if(!rows.length) {
      text(enabled?'暂无记录':'统计已关闭',875,868,46,'#ffe2a2',700);
      text('仅统计应用在前台的时间',876,966,26,'#d2e9f5');
      return;
    }
    const colors=['#82e5d2','#ffd38a','#9ecbff'];
    text(usage.duration(total),873,include?821:846,include?45:51,'#ffe2a2',700,'left',401);
    if(include) {
      line(876,862,1276,862,'#c4ebff40');
      rows.slice(0,3).forEach((app,i)=>{
        const y=896+i*53;
        dot(884,y,6,colors[i]);
        const duration=usage.duration(app.seconds);
        const durationWidth=Math.min(188,measure(duration,24,600));
        const name=ellipsis(usage.compactName(app),350-durationWidth,24,550);
        text(name,906,y,24,'#effaff',550);
        text(duration,1276,y,24,'#effaff',600,'right',durationWidth);
      });
    } else {
      box(876,918,398,18,9,'#ffffff29');
      let sum=0;
      for(const [i,app] of rows.slice(0,3).entries()) {
        const w=398*app.seconds/total;
        box(876+398*sum/total,918,Math.max(0,w-3),18,9,colors[i]);sum+=app.seconds;
      }
      text('用时最多的 '+Math.min(3,rows.length)+' 款占 '+Math.round(sum*100/total)+'%',876,987,26,'#e2f2fb');
    }
  }
  function imprint(now) {
    line(54,1076,1306,1076,'#1f546632');
    glyph('M2 15q3-4 6 0t6 0 6 0M2 20q3-4 6 0t6 0 6 0M7 11l1-6h7l1 6M7 5l4.5-3L16 5',54,1093,36,teal);
    text('© 黑海岸终端  ·  潮间小站',108,1111,25,ink,600);
    text('仅汇总已记录时段   ·   截至 '+localTime(now),1306,1111,24,slate,500,'right');
  }
  function render() {
    if (!snapshot) return;
    const week=period==='week';
    const days=week?snapshot.days:snapshot.days.slice(-1);
    const last=days.at(-1), apps=snapshot.apps[period];
    const include=$('drIncludeApps').checked && apps.rows.length>0;
    const total=key=>days.some(d=>d[key]!=null)?days.reduce((s,d)=>s+(d[key]||0),0):null;
    const keys=total('keys'), clicks=total('clicks'), game=total('game'), focus=total('focus');
    const now=new Date(snapshot.now);
    const label=week?date(days[0].date)+'  —  '+date(last.date):date(last.date)+'  /  星期'+'日一二三四五六'[now.getDay()];
    const duration=game==null?'—':game>0&&game<60000?'< 1':n(Math.floor(game/60000));
    const heading=week?'数字生活周报':'今日数字生活';
    canvas.setAttribute('aria-label',heading+'，'+label+'，键盘 '+n(keys)+' 次，鼠标 '+n(clicks)+' 次，专注 '+focus+' 分钟，游戏 '+duration+' 分钟，应用时长 '+usage.duration(apps.total));
    header(week,heading,label);
    metric(0,'键盘',n(keys),'次');
    metric(1,'鼠标',n(clicks),'次');
    metric(2,'专注',n(focus),'分钟');
    metric(3,'游戏',duration,'分钟');
    panel(52,698,768,350,'#fffff9e6');
    if (week) weekChart(days); else dayChart(focus*60000,game||0);
    appCard(apps,include);
    imprint(now);
    $('drIncludeApps').disabled=exporting || !apps.rows.length;
    usage.preview($('drTop'),apps);
    $('drAllApps').textContent=apps.rows.length?'全部 '+apps.rows.length+' 款 ›':'查看全部 ›';
    $('drTime').textContent='更新于 '+localTime(now);
    $('drRange').textContent=week?date(days[0].date)+' — '+date(last.date):date(last.date);
    $('drAppTotal').textContent=apps.rows.length?usage.duration(apps.total):'';
    $('drInput').replaceChildren(Object.assign(document.createElement('b'),{textContent:'键鼠'}),document.createTextNode(
      (snapshot.counter?'计数器已开启。':'可在「桌面互动」中开启计数器。')+
      (week?'近七日有 '+days.filter(d=>d.keys!=null).length+' 天记录。':'只统计开启时段。')));
    hint(snapshot.warning?'部分记录未能读取或保存。':week && snapshot.since>days[0].date?'游戏时长从 '+date(snapshot.since)+' 开始记录。':'仅导出左侧海报 · 1360 × 1150 像素',snapshot.warning);
    $('drExport').disabled = exporting || $('drRefresh').disabled;
  }
  function hint(message,bad=false) {
    $('drHint').textContent=message; $('drHint').classList.toggle('bad',!!bad);
  }
  async function image(url) {
    if (!url) return null;
    const img=new Image();img.src=url;
    try { await img.decode();return img; } catch { return null; }
  }
  async function loadArt() {
    const control=window.__BS_CONTROL__, info=control?.getSnapshot();
    const partner=info?.characters.find(c=>c.id===info.current.character);
    const photo=async()=>{
      if(!partner)return null;
      try { return image(await (control.portrait?.(partner) ?? api.getPortrait?.(partner.id))); } catch { return null; }
    };
    const [day,week,portrait]=await Promise.all([image('./landscapes/haven-day.png'),image('./landscapes/haven-night.png'),photo()]);
    return {day,week,portrait,name:partner?.name||'海岸伙伴'};
  }
  async function refresh() {
    if (exporting) return;
    const ticket=++revision;
    $('drRefresh').disabled=$('drExport').disabled=true;
    hint('正在读取本机记录…');
    try {
      const [data,images]=await Promise.all([api.report('view'),art||loadArt()]);
      if (!dialog.open || ticket!==revision) return;
      if (!data?.days?.length) throw Error();
      snapshot=data;art=images;
      $('drRefresh').disabled=false;
      render();
      clearTimeout(midnightTimer);
      const next=new Date(data.now);
      next.setHours(24,0,0,80);
      midnightTimer=setTimeout(refresh,Math.max(100,next.getTime()-Date.now()));
    } catch {
      if (ticket===revision) hint('暂时无法读取记录，请稍后刷新。',true);
    } finally {
      if (ticket===revision) $('drRefresh').disabled=false;
    }
  }
  function select(value) {
    period=value;
    for (const button of periods) button.setAttribute('aria-pressed',String(button.dataset.period===period));
    render();
  }
  document.addEventListener('click',e=>{
    const trigger=e.target.closest('[data-open-report]');
    if (!trigger || dialog.open || exporting) return;
    if (trigger.dataset.openReport==='apps') return usage.open();
    $('drIncludeApps').checked=false;
    $('drTop').replaceChildren();
    $('drRange').textContent=$('drAppTotal').textContent='';
    canvas.setAttribute('aria-label','正在读取本机记录');
    $('drAllApps').textContent='查看全部 ›';
    $('drIncludeApps').disabled=true;
    dialog.querySelector('details').open=false;
    snapshot=null;
    ctx.fillStyle='#e9f3f8';ctx.fillRect(0,0,1360,1150);
    $('drTime').textContent='正在更新';$('drInput').textContent='';
    select('day');dialog.showModal();refresh();
  });
  for (const button of periods) button.onclick=()=>select(button.dataset.period);
  $('drAllApps').onclick=()=>usage.open(snapshot?.apps[period]);
  $('drIncludeApps').onchange=render;
  window.addEventListener('app-usage-changed',()=>{if(dialog.open)refresh();});
  $('drRefresh').onclick=refresh;
  $('drClose').onclick=()=>dialog.close();
  const sheet=dialog.querySelector('.dr-sheet');
  function zoom(on) {
    dialog.classList.toggle('dr-zoomed',on);
    $('drZoom').setAttribute('aria-pressed',String(on));
    $('drZoom').title=on?'返回报告':'原尺寸查看海报';
    $('drZoom').setAttribute('aria-label',$('drZoom').title);
    sheet.tabIndex=on?0:-1;
    sheet.scrollTo(0,0);
    if (dialog.open) (on?sheet:$('drZoom')).focus({preventScroll:true});
  }
  $('drZoom').onclick=()=>zoom(!dialog.classList.contains('dr-zoomed'));
  dialog.addEventListener('cancel',e=>{
    if (dialog.classList.contains('dr-zoomed')) { e.preventDefault();zoom(false); }
  });
  dialog.addEventListener('close',()=>{revision++;snapshot=art=null;zoom(false);clearTimeout(midnightTimer);$('drTop').replaceChildren();});
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  $('drExport').onclick = async () => {
    if (!snapshot || exporting) return;
    const controls = [ ...periods, $('drRefresh'), $('drExport'), $('drIncludeApps'), $('drAllApps') ];
    const day = snapshot.days.at(-1).date;
    exporting = true;controls.forEach(b => b.disabled=true);hint('正在生成 PNG 图片…');
    try {
      const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const result = await api.report('export',{bytes,period,date:day});
      if (result?.saved) hint('图片已保存。');
      else if (result?.canceled) hint('已取消导出。');
      else hint(result?.error || '导出失败，请重试。',true);
    } catch { hint('无法生成图片，请重试。',true); }
    finally { exporting = false;controls.forEach(b=>b.disabled=false);$('drIncludeApps').disabled=!snapshot?.apps[period].rows.length; }
  };
})();
