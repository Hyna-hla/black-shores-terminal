'use strict';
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
  const row = (label,value) => `<div class="sys-row"><b>${esc(label)}</b><span>${esc(value)}</span></div>`;
  const note = text => `<p class="sys-note">${esc(text)}</p>`;
  const empty = text => `<p class="sys-empty">${esc(text)}</p>`;
  const button = (id,text) => `<button type="button" class="sys-btn" id="${id}">${text}</button>`;
  const toggle = (id,text) => `<label class="sys-toggle"><input type="checkbox" id="${id}">${text}</label>`;
  const valid = s => s === active && s.host.isConnected && s.host.contains(s.body);
  function status(s,text,failed=false) {
    if (!valid(s)) return;
    s.status.textContent = text;
    s.status.classList.toggle('is-error',failed);
  }
  function frame(s,controls,help) {
    s.host.innerHTML = `<section class="sys-tool"><div class="sys-actions">${controls}</div>
      ${note(help)}<div class="sys-status" role="status" aria-live="polite"></div><div class="sys-body"></div></section>`;
    s.body = s.host.querySelector('.sys-body');
    s.status = s.host.querySelector('.sys-status');
  }
  async function request(s,op,payload,loading,scope='system') {
    if (!valid(s) || s.busy) return null;
    s.busy = true;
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
      if (valid(s)) for (const el of controls) el.disabled = false;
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
      const pct = Math.min(100,Math.round(d.used / d.total * 100));
      const previous = old[d.root];
      const diff = previous && previous.total === d.total ? '较上个记录日 ' + signed(d.used-previous.used) : '首条容量记录';
      return `<article class="sys-drive"><div><b>${esc(d.root)} ${esc(d.label)}</b>
        <small>可用 ${size(d.free)} / ${size(d.total)}</small></div><em>${pct}%</em>
        <div class="sys-bar"><i style="width:${pct}%"></i></div><small>${diff}</small></article>`;
    }).join('');
    const trail = r.history.slice().reverse().map(h => row(h.date,Object.entries(h.values)
      .map(([root,d]) => root+' 可用 '+size(d.free)).join('　'))).join('');
    const comparison = r.scannedAt ? (r.comparedAt ?
      (r.growth.map(g => row(g.path,'+'+size(g.delta)+'　现有 '+size(g.bytes))).join('') ||
       note('两次都完整读到的目录中，没有发现占用增长。')) :
       note('已建立目录基线。再次扫描后将显示占用增长。')) : note('点击“扫描目录”建立基线，再次扫描可比较变化。');
    const folders = r.top.map(group => `<details class="sys-details"><summary>${esc(group.root)} 目录占用 · ${group.entries.length} 项</summary>
        ${group.entries.map(e => row(e.path,(e.partial ? '已读 ' : '')+size(e.bytes)+(e.partial ? ' · 部分结果' : ''))).join('') || note('本次未读到可统计的目录。')}</details>`).join('');
    s.body.innerHTML = `<div class="sys-drives">${cards}</div>
      <h3>目录增长${r.comparedAt ? ' · 对比 '+stamp(r.comparedAt) : ''}</h3>${comparison}${folders}
      <details class="sys-details" open><summary>每日可用空间 · ${r.history.length} 天</summary>${trail}</details>`;
    status(s,r.scannedAt ? '目录快照更新于 '+stamp(r.scannedAt) : '容量已刷新，尚未扫描目录。');
  }
  function disk(s) {
    frame(s,button('sysDiskRefresh','刷新容量')+button('sysDiskScan','扫描目录')+toggle('sysDiskEnabled','终端运行时每天自动扫描'),
      '保留 120 天的容量记录。按固定盘根目录估算文件大小，跳过 Windows、链接和受限位置。限时、限深扫描，部分结果不参与增长比较。');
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
    status(s,`${stamp(r.scannedAt)} 已记录 ${r.installed} 项软件 · ${r.items.length} 个候选目录`);
    s.body.innerHTML = r.items.map((x,i) => `<article class="sys-residue"><b>${esc(x.name)} ${esc(x.version)}</b>
      <small>${esc(x.publisher)}　${esc(x.evidence)}</small><code>${esc(x.paths[0])}</code>
      <div class="sys-residue-bottom"><details><summary>预览 · ${x.count} 项 / ${size(x.bytes)}</summary>
      ${x.preview.length ? x.preview.map(file => `<code>${esc(file)}</code>`).join('') : note('空目录')}</details>
      <button type="button" class="sys-btn sys-warn" data-residue="${i}">移入回收站</button></div></article>`).join('') ||
      empty(r.firstScan ? '已建立安装列表。下次扫描时会核对从列表消失的软件。' : '没有找到能核实归属的卸载残留。');
    for (const btn of s.body.querySelectorAll('[data-residue]')) btn.onclick = async () => {
      const x = r.items[Number(btn.dataset.residue)];
      if (!x || !window.confirm(`确认将以下目录及其中的 ${x.count} 项移入回收站？\n\n${x.paths[0]}\n\n请先核对是否仍需保留其中的缓存或配置。`)) return;
      const moved = await request(s,'residue-trash',{paths:x.paths,confirm:true},'正在复核安装状态、路径和目录内容…');
      if (!valid(s)) return;
      if (moved) {
        r.items.splice(Number(btn.dataset.residue),1);
        drawResidue(s,r);
        status(s,'已移入回收站 · '+moved.moved[0]);
      } else { btn.disabled = true; btn.textContent = '请重新扫描'; }
    };
  }
  async function residue(s) {
    frame(s,button('sysResidueScan','扫描已安装软件'),
      '首次手动扫描记录安装列表。后续仅列出已消失软件的同名应用数据目录下可核对的缓存、日志或配置。每次只处理一个目录。');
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
      s.body.innerHTML = empty('点击“采样一次”查看当前负载。开启定时采样后可回看进程和整机流量。');
      return;
    }
    const net = r.network;
    const text = !net?.available ? '未读取到网卡计数' : net.since ?
      `自 ${stamp(net.since)} 起　接收 ${size(net.received)}　发送 ${size(net.sent)}` :
      '已读取网卡基线，再次采样后显示流量变化';
    const options = r.history.slice().reverse().map(at => `<option value="${at}" ${r.at === at ? 'selected' : ''}>${stamp(at)}</option>`).join('');
    const diskRate = r.disk ? `<div class="sys-network"><b>整机磁盘</b><span>读 ${size(r.disk.read)}/s　写 ${size(r.disk.write)}/s</span></div>` : '';
    s.body.innerHTML = `<div class="sys-actions"><label>历史快照　<select id="sysTime">${options}</select></label>
      <label>排序　<select id="sysSort"><option value="cpu">CPU</option><option value="memory">内存</option><option value="read">读取</option><option value="write">写入</option></select></label></div>
      <div class="sys-network"><b>整机网卡</b><span>${esc(text)}</span></div>${diskRate}
      ${note(`当前快照保留 ${r.rows.length} 个高负载进程，共读取 ${r.total} 个。${r.foregroundExcluded ? '已排除前台窗口进程。' : '无法区分前台窗口，含所有可见进程。'}进程 I/O 可包含文件、网络和设备读写。`)}
      <div class="sys-proc sys-labels"><b>进程 / PID</b><span>CPU</span><span>专用内存</span><span>I/O 读取</span><span>I/O 写入</span></div><div class="sys-process-list"></div>`;
    const sort = s.body.querySelector('#sysSort');
    sort.value = s.sort || 'cpu';
    sort.onchange = () => {
      s.sort = sort.value;
      s.body.querySelector('.sys-process-list').innerHTML = [...r.rows].sort((a,b) => b[s.sort]-a[s.sort]).map(x =>
        `<div class="sys-proc"><b>${esc(x.name)} <small>${x.pid}</small></b><span>${x.cpu.toFixed(1)}%</span><span>${size(x.memory)}</span><span>${size(x.read)}/s</span><span>${size(x.write)}/s</span></div>`).join('');
    };
    sort.onchange();
    s.body.querySelector('#sysTime').onchange = async event => {
      const older = await request(s,'resources-view',{at:Number(event.target.value)});
      if (older && valid(s)) drawResource(s,older);
    };
    status(s,`${stamp(r.at)} · 已保存 ${r.history.length} 次采样`);
  }
  function resources(s) {
    frame(s,button('sysResourceRefresh','采样一次')+button('sysAppNetwork','软件流量 · 近 24 小时')+toggle('sysResourceEnabled','每 5 分钟后台采样'),
      '终端运行时可自动记录，最近 168 次快照保存在本机。网卡总量按相邻采样的计数变化计算。');
    const extra = document.createElement('div');
    extra.className = 'sys-app-net';
    s.body.before(extra);
    s.host.querySelector('#sysAppNetwork').onclick = async () => {
      const data = await request(s,'app-network',{},'正在读取 Windows 软件流量记录…','quick');
      if (!data || !valid(s)) return;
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
    const session = active = {host:container,page,busy:false};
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
