'use strict';
// The tray preload has no mixer API. Share only the three playback flags while
// the control centre is open, without persisting them or accepting commands.
if (window.settingsAPI?.onAmbient && typeof BroadcastChannel === 'function') {
  const channel = new BroadcastChannel('shore-ambient-status');
  const publish = state => {
    if (state) channel.postMessage({waves:!!state.waves, rain:!!state.rain, chime:!!state.chime});
  };
  window.settingsAPI.onAmbient(publish);
  channel.onmessage = ({data}) => {
    if (data === 'read') publish(window.ShoreRetention?.soundscape?.getTracks());
  };
  window.addEventListener('pagehide', () => { channel.postMessage(null); channel.close(); }, {once:true});
}

window.SystemTools = (() => {
  let active = null;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
  const stamp = ms => new Date(ms).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  function size(value) {
    if (value == null || !Number.isFinite(Number(value))) return '—';
    let n = Number(value), i = 0;
    while (n >= 1024 && i < 4) { n /= 1024; i++; }
    return n.toLocaleString('zh-CN',{maximumFractionDigits:i ? 1 : 0}) + ' ' + ['B','KB','MB','GB','TB'][i];
  }
  const signed = n => n ? (n > 0 ? '+' : '−') + size(Math.abs(n)) : '无变化';
  const icons = {
    disk:'M3 14 6 5h12l3 9M3 14h18v6H3zM6 17h.2m3 0h.2M9 11l2-2 2 1 3-3',
    resources:'M3 4h18v16H3zM3 13h4l3-5 3 8 3-5 2 2h3',
    residue:'M3 6h7l2 2h9v11H3ZM10 12l5 4m0-4-5 4',
    refresh:'M20 10a8 8 0 1 0-.7 7M20 4v6h-6',
    scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M5 12h14',
    network:'M3 9q9-8 18 0M6 13q6-6 12 0M9 17q3-3 6 0M12 20h.1',
    folder:'M3 18V5h7l2 2h8v3M3 19l3-9h16l-3 9Z',
    trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
  };
  const icon = key => `<svg class="sys-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
  const titles = {disk:'磁盘空间',residue:'卸载残留',resources:'进程与流量'};
  const row = (label,value) => `<div class="sys-row"><b>${esc(label)}</b><span>${esc(value)}</span></div>`;
  const note = text => `<p class="sys-note">${esc(text)}</p>`;
  const empty = (text,mark='folder') => `<div class="sys-empty">${icon(mark)}<p>${esc(text)}</p></div>`;
  const button = (id,text,mark) => `<button type="button" class="sys-btn" id="${id}">${icon(mark)}${text}</button>`;
  const toggle = (id,text) => `<label class="sys-toggle"><input type="checkbox" role="switch" id="${id}"><i aria-hidden="true"></i>${text}</label>`;
  const valid = s => s === active && s.host.isConnected && s.host.contains(s.body);
  function status(s,text,failed=false) {
    if (!valid(s)) return;
    s.status.textContent = text;
    s.status.classList.toggle('is-error',failed);
    s.status.classList.toggle('is-loading',!!text && s.busy && !failed);
  }
  function frame(s,controls,help) {
    s.host.innerHTML = `<section class="sys-tool" aria-label="${titles[s.page]}">
      <div class="sys-heading"><div class="sys-title">${icon(s.page)}<h2>${titles[s.page]}</h2></div>
        <div class="sys-actions">${controls}</div></div>
      ${note(help)}<div class="sys-status" role="status" aria-live="polite" aria-atomic="true"></div><div class="sys-body"></div></section>`;
    s.body = s.host.querySelector('.sys-body');
    s.status = s.host.querySelector('.sys-status');
  }
  async function request(s,op,payload,loading,scope='system') {
    if (!valid(s) || s.busy) return null;
    s.busy = true;
    s.body.setAttribute('aria-busy','true');
    const focus = document.activeElement;
    const controls = [...s.host.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
    for (const el of controls) el.disabled = true;
    status(s,loading || '正在读取本地记录…');
    try {
      const response = await window.settingsAPI.tools(scope,op,payload || {});
      if (!valid(s)) return null;
      if (!response || response.error) throw Error(response?.error || '读取失败，请稍后重试。');
      status(s,'');
      return response;
    } catch (error) {
      status(s,error.message || '操作失败，请稍后重试。',true);
      return null;
    } finally {
      s.busy = false;
      if (valid(s)) {
        s.body.removeAttribute('aria-busy');
        for (const el of controls) el.disabled = false;
        if (controls.includes(focus) && document.activeElement === document.body) focus.focus({preventScroll:true});
      }
    }
  }
  function setupToggle(s,id,op,onEnabled) {
    const input = s.host.querySelector('#' + id);
    input.onchange = async () => {
      const enabled = input.checked;
      const r = await request(s,op,{enabled},'正在保存设置…');
      if (!valid(s)) return;
      if (!r) { input.checked = !enabled; return; }
      input.checked = r.enabled;
      if (r.enabled) await onEnabled();
      else status(s,'已关闭自动记录，历史快照仍保存在本机。');
    };
  }
  function drawDisk(s,r) {
    s.host.querySelector('#sysDiskEnabled').checked = !!r.enabled;
    const old = r.history.at(-2)?.values || {};
    const cards = r.drives.map(d => {
      const pct = d.total > 0 ? Math.max(0,Math.min(100,Math.round(d.used / d.total * 100))) : 0;
      const previous = old[d.root];
      const diff = previous && previous.total === d.total ? '较上次记录 ' + signed(d.used-previous.used) : '首次记录';
      return `<article class="sys-drive${pct>=90?' is-full':''}">
        <b>${icon('disk')}${esc(d.root)} ${esc(d.label)}</b><em><small>已用</small>${pct}%</em>
        <progress class="sys-bar" max="100" value="${pct}" aria-label="${esc(d.root)} 已用空间">${pct}%</progress>
        <span>可用 <strong>${size(d.free)}</strong> / ${size(d.total)}</span>
        <small>${pct >= 90 ? '<strong>空间紧张</strong> · ' : ''}${diff}</small></article>`;
    }).join('');
    const trail = r.history.slice().reverse().map(h => row(h.date,Object.entries(h.values)
      .map(([root,d]) => root+' 可用 '+size(d.free)).join('　'))).join('');
    const comparison = r.scannedAt ? (r.comparedAt ?
      (r.growth.map(g => row(g.path,'+'+size(g.delta)+'　现有 '+size(g.bytes))).join('') ||
       note('两次都完整读到的目录中，没有发现占用增长。')) :
       note('已建立目录基线。再次扫描后将显示占用增长。')) : note('点击“扫描目录”建立基线，再次扫描可比较变化。');
    const folders = r.top.map(group => `<details class="sys-details"><summary>${esc(group.root)} 目录占用 · ${group.entries.length} 项</summary>
        ${group.entries.map(e => row(e.path,(e.partial ? '已读 ' : '')+size(e.bytes)+(e.partial ? ' · 部分结果' : ''))).join('') || note('本次未读到可统计的目录。')}</details>`).join('');
    s.body.innerHTML = `<div class="sys-drives">${cards||empty('暂未读取到固定磁盘，请刷新容量。','disk')}</div>
      <section class="sys-group"><h3>${icon('folder')}目录增长${r.comparedAt ? '<small>对比 '+stamp(r.comparedAt)+'</small>' : ''}</h3>${comparison}${folders}</section>
      <details class="sys-details sys-group" open><summary>每日可用空间 · ${r.history.length} 天</summary>${trail||note('尚无容量记录。')}</details>`;
    status(s,r.scannedAt ? '目录快照更新于 '+stamp(r.scannedAt) : '容量已刷新，尚未扫描目录。');
  }
  function disk(s) {
    frame(s,button('sysDiskRefresh','刷新容量','refresh')+button('sysDiskScan','扫描目录','scan')+toggle('sysDiskEnabled','终端运行时每天自动扫描'),
      '容量记录保留 120 天。扫描跳过 Windows、链接和受限位置，未完整读取的目录不参与增长比较。');
    async function load(scan=false) {
      const r = await request(s,'disk-snapshot',{scan},scan ? '正在估算目录大小，每个磁盘最多约 6 秒…' : '正在读取磁盘容量…');
      if (r && valid(s)) drawDisk(s,r);
    }
    s.host.querySelector('#sysDiskRefresh').onclick = () => load(false);
    s.host.querySelector('#sysDiskScan').onclick = () => load(true);
    setupToggle(s,'sysDiskEnabled','disk-set-enabled',() => load(true));
    void load();
  }
  function drawResidue(s,r) {
    status(s,`${stamp(r.scannedAt)} · 已记录 ${r.installed} 项软件 · ${r.items.length} 个候选目录`);
    s.body.innerHTML = r.items.map((x,i) => `<article class="sys-residue"><b>${icon('folder')}${esc(x.name)} ${esc(x.version)}</b>
      <small>${esc(x.publisher)}　${esc(x.evidence)}</small><code>${esc(x.paths[0])}</code>
      <div class="sys-residue-bottom"><details><summary>预览 · ${x.count} 项 / ${size(x.bytes)}</summary>
      ${x.preview.length ? x.preview.map(file => `<code>${esc(file)}</code>`).join('') : note('空目录')}</details>
      <button type="button" class="sys-btn sys-warn" data-residue="${i}"
        ${x.stale ? 'disabled' : `aria-label="将 ${esc(x.paths[0])} 移入回收站"`}>${x.stale ? '请重新扫描' : icon('trash')+'移入回收站'}</button></div></article>`).join('') ||
      empty(r.firstScan ? '已建立安装列表。下次扫描时会核对从列表消失的软件。' : '没有找到能核实归属的卸载残留。');
    for (const btn of s.body.querySelectorAll('[data-residue]')) btn.onclick = async () => {
      const x = r.items[Number(btn.dataset.residue)];
      if (!x || x.stale || !valid(s) || s.busy || x.paths.length !== 1) return;
      if (!window.confirm(`将「${x.name}」的以下目录移入回收站？\n\n${x.paths[0]}\n\n共 ${x.count} 项，${size(x.bytes)}。请先核对是否仍需保留其中的缓存或配置。`)) {
        status(s,'已取消，未移动任何文件。');
        return;
      }
      const moved = await request(s,'residue-trash',{paths:x.paths,confirm:true},'正在复核安装状态、路径和目录内容…');
      if (!valid(s)) return;
      if (moved) {
        r.items.splice(Number(btn.dataset.residue),1);
        drawResidue(s,r);
        status(s,'已移入回收站 · '+moved.moved[0]);
      } else {
        x.stale = true;
        btn.disabled = true;
        btn.textContent = '请重新扫描';
        btn.removeAttribute('aria-label');
      }
      // Never put keyboard focus on the next destructive action after a redraw.
      s.host.querySelector('#sysResidueScan').focus();
    };
  }
  async function residue(s) {
    frame(s,button('sysResidueScan','扫描已安装软件','scan'),
      '首次扫描只记录安装列表。后续仅列出已卸载软件同名目录中的缓存、日志或配置。每次只处理一个目录。');
    s.host.querySelector('#sysResidueScan').onclick = async () => {
      const r = await request(s,'residue-scan',{},'正在核对卸载记录和候选目录…');
      if (r && valid(s)) drawResidue(s,r);
    };
    const summary = await request(s,'residue-view');
    if (!summary || !valid(s)) return;
    s.body.innerHTML = empty(summary.scannedAt ? '上次扫描于 '+stamp(summary.scannedAt)+'，共记录 '+summary.installed+' 项软件。点击扫描查看最新变化。'
      : '点击上方按钮建立第一次安装记录，扫描不会移动或删除文件。');
  }
  function drawResource(s,r) {
    s.host.querySelector('#sysResourceEnabled').checked = !!r.enabled;
    if (!r.at) {
      s.body.innerHTML = empty('点击“采样一次”查看当前负载。开启定时采样后可回看进程和整机流量。','resources');
      return;
    }
    const net = r.network;
    const metric = (label,bytes,unit='') => `<span>${label}<strong>${size(bytes)}${unit}</strong></span>`;
    const transfer = !net?.available ? '未读取到网卡计数' : net.since ?
      metric('接收',net.received)+metric('发送',net.sent) : '已建立网卡基线，再次采样可查看流量变化。';
    const options = r.history.slice().reverse().map(at => `<option value="${esc(at)}" ${r.at === at ? 'selected' : ''}>${stamp(at)}</option>`).join('');
    const diskRate = r.disk ? `<div class="sys-network"><b>${icon('disk')}整机磁盘</b>
      <p>${metric('读取',r.disk.read,'/s')}${metric('写入',r.disk.write,'/s')}</p></div>` : '';
    s.body.innerHTML = `<div class="sys-actions"><label>历史快照<select id="sysTime">${options}</select></label>
      <label>排序<select id="sysSort"><option value="cpu">CPU</option><option value="memory">内存</option><option value="read">读取</option><option value="write">写入</option></select></label></div>
      <div class="sys-metrics"><div class="sys-network"><b>${icon('network')}整机网卡${net?.available && net.since ? '<small>自 '+stamp(net.since)+' 起</small>' : ''}</b>
      <p>${transfer}</p></div>${diskRate}</div>
      ${note(`当前快照保留 ${r.rows.length} 个高负载进程，共读取 ${r.total} 个。${r.foregroundExcluded ? '已排除前台窗口进程。' : '无法区分前台窗口，含所有可见进程。'}进程 I/O 可包含文件、网络和设备读写。`)}
      <div class="sys-table"><div class="sys-proc sys-labels"><b>进程 / PID</b><span>CPU</span><span>专用内存</span><span>I/O 读取</span><span>I/O 写入</span></div><div class="sys-process-list"></div></div>`;
    const sort = s.body.querySelector('#sysSort');
    sort.value = s.sort || 'cpu';
    sort.onchange = () => {
      s.sort = sort.value;
      s.body.querySelector('.sys-table').dataset.sort=s.sort;
      s.body.querySelector('.sys-process-list').innerHTML = [...r.rows].sort((a,b) => b[s.sort]-a[s.sort]).map(x =>
        `<div class="sys-proc"><b title="${esc(x.name)} · PID ${esc(x.pid)}"><span>${esc(x.name)}</span><small>${esc(x.pid)}</small></b>
         <span data-label="CPU">${x.cpu.toFixed(1)}%</span><span data-label="专用内存">${size(x.memory)}</span>
         <span data-label="I/O 读取">${size(x.read)}/s</span><span data-label="I/O 写入">${size(x.write)}/s</span></div>`).join('') || empty('这次采样没有可显示的进程。','resources');
    };
    sort.onchange();
    s.body.querySelector('#sysTime').onchange = async event => {
      const older = await request(s,'resources-view',{at:Number(event.target.value)});
      if (!valid(s)) return;
      if (older) {
        const restore = document.activeElement === event.target;
        drawResource(s,older);
        if (restore) s.body.querySelector('#sysTime')?.focus({preventScroll:true});
      } else event.target.value=String(r.at);
    };
    status(s,`${stamp(r.at)} · 已保存 ${r.history.length} 次采样`);
  }
  function resources(s) {
    frame(s,button('sysResourceRefresh','采样一次','resources')+button('sysAppNetwork','软件流量 · 近 24 小时','network')+toggle('sysResourceEnabled','每 5 分钟后台采样'),
      '终端运行时可自动记录，最近 168 次快照保存在本机。网卡总量按相邻采样的计数变化计算。');
    const extra = document.createElement('div');
    extra.className = 'sys-app-net';
    s.body.before(extra);
    s.host.querySelector('#sysAppNetwork').onclick = async () => {
      const data = await request(s,'app-network',{},'正在读取 Windows 软件流量记录…','quick');
      if (!data || !valid(s)) return;
      status(s,'已读取近 24 小时的软件流量记录');
      extra.innerHTML = `<details class="sys-details" open><summary>软件流量 · 近 24 小时</summary>${note(data.scope || 'Windows 应用流量统计')}
        ${data.rows?.length ? data.rows.map(x => row(x.name,'接收 '+size(x.received)+'　发送 '+size(x.sent))).join('') : note('此时间段没有可用的软件流量记录。')}</details>`;
    };
    async function load(snapshot) {
      const r = await request(s,snapshot ? 'resources-snapshot' : 'resources-view',{},snapshot ? '正在读取 Windows 性能计数…' : '正在读取历史记录…');
      if (r && valid(s)) drawResource(s,r);
    }
    s.host.querySelector('#sysResourceRefresh').onclick = () => load(true);
    setupToggle(s,'sysResourceEnabled','resources-set-enabled',() => load(true));
    void load(false);
  }
  function render(container,page='disk') {
    leave();
    const session = active = {host:container,page:Object.hasOwn(titles,page)?page:'disk',busy:false};
    if (page === 'residue') void residue(session);
    else if (page === 'resources') resources(session);
    else disk(session);
  }
  function leave() {
    const was = active;
    active = null;
    if (was?.host?.contains(was.body)) was.host.replaceChildren();
  }
  return {render,leave};
})();
