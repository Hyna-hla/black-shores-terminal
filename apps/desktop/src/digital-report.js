'use strict';

(() => {
  const api = window.settingsAPI;
  const dialog = document.createElement('dialog');
  dialog.id = 'reportDialog';
  dialog.setAttribute('aria-labelledby', 'drTitle');
  const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  dialog.innerHTML = `<div class="dr-layout">
    <div class="dr-preview"><canvas width="1360" height="1150" id="drCard" role="img"></canvas></div>
    <div class="dr-side">
      <div class="dr-head"><h2 id="drTitle">数字生活报告</h2>
        <button type="button" id="drClose" aria-label="关闭报告">${icon('M5 5l14 14M19 5 5 19')}</button>
      </div>
      <div class="dr-switch" role="group" aria-label="报告范围">
        <button type="button" data-period="day" aria-pressed="true">日报 · 今天</button>
        <button type="button" data-period="week" aria-pressed="false">周报 · 近七天</button>
      </div>
      <div class="dr-info">
        <div class="dr-time"><p id="drTime"></p><button type="button" id="drRefresh">${icon('M20 11a8 8 0 1 0-2 6M20 4v7h-7')}刷新</button></div>
        <div class="dr-apps"><b>应用时长</b><button type="button" id="drAllApps" aria-haspopup="dialog">查看全部 ›</button></div>
        <div id="drTop"></div>
        <label class="dr-include"><input type="checkbox" id="drIncludeApps">在图片中显示前三名应用</label>
        <details><summary>统计说明</summary>
          <p id="drInput"></p>
          <p><b>应用</b>合并同名进程的前台时间，不含终端本身。外部游戏会同时计入应用与游戏。</p>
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
  let snapshot, period = 'day', revision = 0, exporting = false, cover, midnightTimer;
  const fmt = new Intl.NumberFormat('zh-CN');
  const n = v => v == null ? '—' : fmt.format(v);
  const date = day => day.replaceAll('-', '.');
  const pad = v => String(v).padStart(2, '0');
  const localTime = t => pad(t.getHours()) + ':' + pad(t.getMinutes());
  const font = '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
  const ink = '#153b54', slate = '#547084', teal = '#168579', amber = '#c57532', paper = '#fffdf7';
  function text(value, x, y, size, color = ink, weight = 500, align = 'left', maxWidth = 1300) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), x, y, maxWidth);
  }
  function box(x, y, w, h, radius, fill) {
    if (!w) return;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  }
  function dot(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function line(x1, y1, x2, y2, stroke, width = 2) {
    ctx.beginPath(); ctx.strokeStyle = stroke; ctx.lineWidth = width;
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function star(x, y, r, fill) {
    ctx.beginPath(); ctx.fillStyle = fill; ctx.moveTo(x,y-r);
    ctx.quadraticCurveTo(x+r*.1,y-r*.1,x+r,y);
    ctx.quadraticCurveTo(x+r*.1,y+r*.1,x,y+r);
    ctx.quadraticCurveTo(x-r*.1,y+r*.1,x-r,y);
    ctx.quadraticCurveTo(x-r*.1,y-r*.1,x,y-r); ctx.fill();
  }
  const glyphs = [
    'M3 5h18v14H3zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
    'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0zM12 6v4',
    'M4 14a8 8 0 1 0 16 0 8 8 0 0 0-16 0M9 2h6M12 6V2M12 14l3-4',
    'M7 6h10q3 0 4 5l1 6q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-6q1-5 4-5M6 11h4m-2-2v4m7-1h.1M18 10h.1',
  ].map(d => new Path2D(d));
  function metric(i, label, value, unit, color) {
    const x = 66 + i * 318;
    if (i) line(x-33,523,x-33,655,'#d8e2df');
    ctx.save();
    ctx.translate(x,515);ctx.scale(1.55,1.55);
    ctx.strokeStyle = color;ctx.lineWidth = 1.8;ctx.lineJoin = ctx.lineCap = 'round';ctx.stroke(glyphs[i]);
    ctx.restore();
    text(label,x+53,535,30,slate,600);
    text(value,x,614,62,ink,700,'left',272);
    text(unit,x,669,25,slate);
  }
  function weekChart(days) {
    text('七日节奏',68,774,37,ink,700);
    dot(451,773,9,teal); text('专注',472,774,26,slate);
    dot(580,773,9,amber); text('游戏',600,774,26,slate);
    text('分钟',807,774,24,slate,500,'right');
    const max = Math.max(1, ...days.flatMap(d => [d.focus,(d.game||0)/60000]));
    const top = Math.max(5, Math.ceil(max / 5) * 5);
    for (let i=0;i<3;i++) {
      const y = 970 - 73*i;
      line(143,y,805,y,'#dce4e2');
      text(n(Math.round(top*i/2)),120,y,23,slate,500,'right',65);
    }
    days.forEach((d,i) => {
      const x = 192 + 94*i;
      [d.focus, d.game == null ? null : d.game/60000].forEach((v,j) => {
        const h = v ? Math.max(5,146*v/top) : 0;
        const left = x-25+j*28;
        if (v == null) line(left+3,957,left+18,957,'#92a5aa',3);
        else box(left,970-h,21,h,6,j===0?teal:amber);
      });
      text(i===6?'今天':d.date.slice(5).replace('-','/'),x,1011,24,i===6?teal:slate,i===6?700:500,'center');
    });
  }
  function dayChart(focus, game) {
    const total = focus + game;
    text('专注与游戏',68,774,37,ink,700);
    if (!total) {
      text('今天还没有计时记录',68,869,36,slate,600);
      text('完成一次专注，或去游乐场玩一局吧。',68,943,29,slate);
      return;
    }
    const proportion = focus / total;
    const percent = Math.round(proportion * 100);
    const gap = focus && game ? 8 : 0;
    const a = Math.round((734-gap)*proportion);
    box(68,845,a,33,13,teal); box(68+a+gap,845,734-gap-a,33,13,amber);
    dot(78,935,10,teal); text('专注  '+percent+'%',105,935,31,ink,600);
    dot(529,935,10,amber); text('游戏  '+(100-percent)+'%',556,935,31,ink,600);
    text('占两项记录时长之和的比例',68,1003,25,slate);
  }
  const usage=window.ShoreUsage;
  function appCard(data, include) {
    const g = ctx.createLinearGradient(850,730,1300,1045);
    g.addColorStop(0,'#102e52');g.addColorStop(1,'#1c5374');
    box(851,729,445,312,25,g);
    for (let i=1;i<48;i++) dot(867+(i*191)%411,743+(i*73)%283,i%4?1.1:2,'#c0e0f95a');
    const {rows,total,enabled}=data;
    text('应用时长',886,779,30,'#def2ff',650);
    text(rows.length+' 款',1260,779,25,'#c0dceb',500,'right');
    if (!rows.length) {
      text(enabled?'暂无记录':'统计已关闭',884,879,46,'#ffe5a3',700);
      text('仅统计应用在前台的时间',886,977,26,'#cee4f1');
      return;
    }
    const colors=['#88ebd7','#ffdb93','#a3d7ff'];
    text(usage.duration(total),884,include?844:867,include?43:49,'#ffe5a3',700,'left',375);
    if (include) {
      ctx.font='550 23px '+font;
      rows.slice(0,3).forEach((app,i)=>{
        const y=900+i*45;
        dot(894,y,6,colors[i]);
        let s=usage.compactName(app);
        if(ctx.measureText(s).width>190){
          const chars=Array.from(s);
          while(chars.length && ctx.measureText(chars.join('')+'…').width>190) chars.pop();
          s=chars.join('')+'…';
        }
        text(s,912,y,23,'#effaff',550,'left',192);
        text(usage.duration(app.seconds),1261,y,23,'#effaff',550,'right',151);
      });
    } else {
      box(886,933,375,14,7,'#ffffff25');
      let sum=0;
      for (const [i,app] of rows.slice(0,3).entries()) {
        const w=375*app.seconds/total;
        box(886+375*sum/total,933,Math.max(1,w-3),14,7,colors[i]);sum+=app.seconds;
      }
      text('用时最多的 '+Math.min(3,rows.length)+' 款占 '+Math.round(sum*100/total)+'%',886,987,25,'#d2e9f4');
    }
  }
  function render() {
    if (!snapshot) return;
    const week = period === 'week';
    const days = week ? snapshot.days : snapshot.days.slice(-1);
    const last = days.at(-1);
    const apps=snapshot.apps[period];
    const include=$('drIncludeApps').checked && apps.rows.length>0;
    const total = key => days.reduce((s,d) => s+(d[key]||0),0);
    const keys = days.some(d=>d.keys!=null) ? total('keys') : null;
    const clicks = keys == null ? null : total('clicks');
    const game = total('game'), focus = total('focus');
    const now = new Date(snapshot.now);
    const label = week ? date(days[0].date)+'   —   '+date(last.date) : date(last.date)+'   /   星期'+'日一二三四五六'[now.getDay()];
    const duration = game > 0 && game < 60000 ? '< 1' : n(Math.floor(game/60000));
    const heading = week?'数字生活周报':'今日数字生活';
    canvas.setAttribute('aria-label',heading+'，'+label+'，键盘 '+n(keys)+' 次，鼠标 '+n(clicks)+' 次，专注 '+focus+' 分钟，游戏 '+duration+' 分钟，应用时长 '+usage.duration(apps.total));
    ctx.fillStyle = paper; ctx.fillRect(0,0,1360,1150);
    ctx.fillStyle = '#123c63';ctx.fillRect(0,0,1360,460);
    if (cover?.naturalWidth) ctx.drawImage(cover,0,-7,1360,524);
    const sky = ctx.createLinearGradient(0,0,922,0);
    sky.addColorStop(0,'#001b3ae5');sky.addColorStop(.65,'#00274c75');sky.addColorStop(1,'#00274c00');
    ctx.fillStyle=sky;ctx.fillRect(0,0,1360,490);
    star(87,88,26,'#ffe0a5');star(110,72,9,'#fff2d9');
    text('黑 海 岸 终 端',143,90,27,'#ffedc9',600);
    text(heading,63,206,79,'white',700);
    text(label,68,311,34,'#e3f3fe',500);
    ctx.beginPath();ctx.moveTo(0,461);ctx.bezierCurveTo(390,502,880,410,1360,457);
    ctx.lineTo(1360,522);ctx.lineTo(0,522);ctx.closePath();ctx.fillStyle=paper;ctx.fill();
    metric(0,'键盘',n(keys),keys==null?'暂无记录':'次按键',teal);
    metric(1,'鼠标',n(clicks),clicks==null?'暂无记录':'次点击',teal);
    metric(2,'专注',n(focus),'分钟',teal);
    metric(3,'游戏',duration,'分钟',amber);
    if(week) weekChart(days); else dayChart(focus*60000,game);
    appCard(apps,include);
    $('drIncludeApps').disabled=exporting || !apps.rows.length;
    usage.preview($('drTop'),apps);
    $('drAllApps').textContent=apps.rows.length?'全部 '+apps.rows.length+' 款 ›':'查看全部 ›';
    line(67,1072,1294,1072,'#dae3df');
    text('潮间小站   /   '+(week?'近七日':'今日')+'记录',67,1111,25,slate,600);
    text('仅汇总已记录时段    ·    截至 '+localTime(now),1294,1111,24,slate,500,'right');
    $('drTime').textContent = '更新于 '+localTime(now);
    $('drInput').replaceChildren(Object.assign(document.createElement('b'),{textContent:'键鼠'}),document.createTextNode(
      (snapshot.counter?'计数器已开启。':'可在「桌面互动」中开启计数器。')+
      (week?'近七日有 '+days.filter(d=>d.keys!=null).length+' 天记录。':'只统计开启时段。')));
    hint(snapshot.warning?'部分记录未能读取或保存。':week && snapshot.since>days[0].date?'游戏时长从 '+date(snapshot.since)+' 开始记录。':'仅导出左侧卡片 · 1360 × 1150 像素',snapshot.warning);
    $('drExport').disabled = exporting;
  }
  function hint(message,bad=false) {
    $('drHint').textContent=message; $('drHint').classList.toggle('bad',!!bad);
  }
  async function refresh() {
    if (exporting) return;
    const ticket = ++revision;
    $('drRefresh').disabled = $('drExport').disabled = true;
    hint('正在读取本机记录…');
    if (!cover) {
      cover = new Image();
      cover.src = './landscapes/haven-night.png';
    }
    try {
      const [data] = await Promise.all([api.report('view'), cover.decode().catch(()=>{})]);
      if (!dialog.open || ticket!==revision) return;
      if (!data?.days) throw Error();
      snapshot = data;
      render();
      clearTimeout(midnightTimer);
      const next = new Date(data.now);
      next.setHours(24,0,0,80);
      midnightTimer = setTimeout(refresh, Math.max(100,next.getTime()-Date.now()));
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
  dialog.addEventListener('close',()=>{revision++;snapshot=null;cover=null;clearTimeout(midnightTimer);$('drTop').replaceChildren();});
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  $('drExport').onclick = async () => {
    if (!snapshot || exporting) return;
    const controls = [ ...periods, $('drRefresh'), $('drExport'), $('drIncludeApps'), $('drAllApps') ];
    const day = snapshot.days.at(-1).date;
    exporting = true;controls.forEach(b => b.disabled=true);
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
