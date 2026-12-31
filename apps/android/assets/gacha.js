(() => {
  'use strict';

  const R = window.Records;
  const native = window.AndroidArchive;
  const UI = window.OmniUI;
  const pane = document.getElementById('pane-gacha');
  const fileInput = document.getElementById('gachaFile');
  if (!R || !pane || !UI) return;

  const ARCHIVE_KEY = 'omni-wuwa-gacha/1';
  const ART_PREF = 'omni-wuwa-gacha/aemeath-art';
  const gamePref = (file) => 'omni-wuwa-gacha/game-art/' + file;
  const CHANNELS = ['官服', 'B服', '国际服'];
  const blank = (name = '漂泊者', channel = '官服', uid = '') => ({ name, channel, uid, records: [] });

  const GAME_ART = new Map(Object.entries({
    '守岸人': 'Shorekeeper', '维里奈': 'Verina', '安可': 'Encore', '卡卡罗': 'Calcharo',
    '鉴心': 'Jianxin', '凌阳': 'Lingyang', '忌炎': 'Jiyan', '吟霖': 'Yinlin',
    '今汐': 'Jinhsi', '长离': 'Changli', '折枝': 'Zhezhi', '相里要': 'XiangliYao',
    '椿': 'Camellya', '珂莱塔': 'Carlotta', '洛可可': 'Roccia', '菲比': 'Phoebe',
    '布兰特': 'Brant', '赞妮': 'Zani', '夏空': 'Ciaccona', '坎特蕾拉': 'Cantarella',
    '卡提希娅': 'Cartethyia', '露帕': 'Lupa', '尤诺': 'Iuno', '奥古斯塔': 'Augusta',
    '嘉贝莉娜': 'Galbrena', '千咲': 'Chisa', '仇远': 'Qiuyuan', '弗洛洛': 'Phrolova',
    '莫宁': 'Mornye', '琳奈': 'Lynae', '陆·赫斯': 'LuukHerssen', '西格莉卡': 'Sigrika',
    '绯雪': 'Hiyuki', '达妮娅': 'Denia', '洛瑟菈': 'Lucilla', '露西': 'Lucy',
    '蕾贝卡': 'Rebecca', '穗穗': 'Suisui', '景燃': 'Jingran', '心': 'Hsin',
    '锁暝': 'Suoming', '莉莉': 'Lily', '清宵': 'Qingxiao', '陆赫斯': 'LuukHerssen',
  }));
  for (const file of GAME_ART.values()) GAME_ART.set(file, file);
  GAME_ART.set('Xiangli Yao', 'XiangliYao');
  GAME_ART.set('The Shorekeeper', 'Shorekeeper');
  GAME_ART.set('Luuk Herssen', 'LuukHerssen');
  GAME_ART.set('Qiu Yuan', 'Qiuyuan');

  const ART_NAMES = [
    '回眸', '抱猫', '霓光', '眨眼', '凝望', '近景', '笑颜', '侧眸', '落樱', '云端',
    '静坐', '落日', '迎光', '白帽', '摘星', '浅笑', '信笺', '羽翼', '灯会', '星海',
  ];
  const FAN_NAMES = [
    '守岸人', '尤诺', '弗洛洛', '琳奈', '清宵', '西格莉卡', '莫宁', '达妮娅', '莉莉', '卡提希娅',
    '长离', '椿', '珂莱塔', '千咲', '菲比', '锁暝', '洛可可', '夏空', '坎特蕾拉', '穗穗',
  ];
  const FAN_SLOT = new Map(FAN_NAMES.map((name, i) => [GAME_ART.get(name), i + 1]));
  const artNo = (n) => String(n).padStart(2, '0');

  let db = { schema: 1, active: 0, books: [blank()] };
  let locked = false;
  let example = null;
  let activePool = '';
  let more = 12;
  let oldest = false;
  let revealChart = true;
  let pendingOrder = 'auto';
  let pendingPoolDefault = '';

  const current = () => example || db.books[db.active];
  const requireReal = () => {
    if (example) throw new Error('示例是独立的，请先返回自己的档案');
  };

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'disabled' || k === 'hidden') node[k] = Boolean(v);
        else node.setAttribute(k, String(v));
      }
    }
    for (const child of children) {
      if (child === undefined || child === null || child === false) continue;
      if (Array.isArray(child)) {
        for (const item of child) if (item != null && item !== false) node.append(item);
      } else {
        node.append(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
      }
    }
    return node;
  }

  function svgUse(id) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  function fail(err) {
    const msg = err?.message || String(err || '操作失败');
    const errBox = document.getElementById('err');
    if (UI.isSheetOpen() && errBox) {
      errBox.textContent = msg;
      errBox.scrollIntoView({ block: 'nearest' });
    } else UI.toast(msg);
    UI.reactPet(2);
  }

  function readStore(previous = false) {
    const json = native ? native.read(previous) : localStorage.getItem(ARCHIVE_KEY + (previous ? '/prev' : ''));
    if (!json) return null;
    if (json === '!') throw new Error('档案读取失败');
    const data = JSON.parse(json);
    if (
      data.schema !== 1 ||
      !Array.isArray(data.books) ||
      !Number.isInteger(data.active) ||
      !data.books[data.active] ||
      data.books.some((b) => !b || !Array.isArray(b.records) || !CHANNELS.includes(b.channel))
    ) {
      throw new Error('档案版本不兼容');
    }
    return data;
  }

  function persist(next, snapshot = false) {
    if (locked) throw new Error('读取档案失败，已停止写入');
    const json = JSON.stringify(next);
    try {
      if (native) {
        if (!native.save(json, snapshot)) throw new Error('save failed');
      } else {
        if (snapshot) localStorage.setItem(ARCHIVE_KEY + '/prev', JSON.stringify(db));
        localStorage.setItem(ARCHIVE_KEY, json);
      }
    } catch {
      throw new Error('保存失败，请检查剩余空间和文件大小。原档案未变更。');
    }
    db = next;
  }

  function updateBook(patch, snapshot = false) {
    requireReal();
    const books = db.books.slice();
    books[db.active] = { ...current(), ...patch };
    persist({ ...db, books }, snapshot);
  }

  function ensureUnique(channel, uid) {
    if (uid && db.books.some((b) => b.uid === uid && b.channel === channel)) {
      throw new Error('该 UID 在此区服已有档案，请切换档案');
    }
  }

  function chosenArt() {
    const value = Number(localStorage.getItem(ART_PREF));
    return Number.isInteger(value) && value >= 1 && value <= ART_NAMES.length ? value : 8;
  }

  function makeArtFace(no, fan = false) {
    const idx = no - 1;
    const x = (idx % 5) * 25;
    const y = (Math.floor(idx / 5) * 100) / 3;
    return el('span', {
      class: 'art-face' + (fan ? ' fan' : ''),
      style: { backgroundPosition: `${x}% ${y}%` },
    });
  }

  function makeGameImg(file) {
    const src = window.BundledPortraits?.[file] || ('portraits/' + file + '.png');
    return el('img', { alt: '', draggable: 'false', onerror: e => e.target.replaceWith(svgUse('star')), src });
  }

  function openAemeathArtPicker() {
    const active = chosenArt();
    const grid = el(
      'div',
      { class: 'art-grid' },
      ART_NAMES.map((name, i) => {
        const idx = i + 1;
        return el(
          'button',
          {
            type: 'button',
            'aria-label': `${artNo(idx)} ${name}`,
            'aria-pressed': String(active === idx),
            onclick: () => {
              localStorage.setItem(ART_PREF, String(idx));
              UI.closeSheet();
              render();
              UI.toast(`已换成 ${artNo(idx)} 号「${name}」`);
            },
          },
          makeArtFace(idx, false),
          el('span', null, artNo(idx)),
        );
      }),
    );
    UI.modal('爱弥斯的唤取头像', grid, 'art');
  }

  function openCompareArtPicker(slotIndex) {
    const name = FAN_NAMES[slotIndex - 1];
    const file = GAME_ART.get(name);
    if (!file) return;
    const isGame = localStorage.getItem(gamePref(file)) === 'yes';
    const makeChoice = (useGame, label, visual) =>
      el(
        'button',
        {
          type: 'button',
          'aria-pressed': String(useGame === isGame),
          onclick: () => {
            if (useGame) localStorage.setItem(gamePref(file), 'yes');
            else localStorage.removeItem(gamePref(file));
            UI.closeSheet();
            render();
            UI.toast(`${name}已使用${useGame ? '游戏' : '二创'}头像`);
          },
        },
        visual,
        label,
      );
    const grid = el(
      'div',
      { class: 'art-grid art-compare' },
      makeChoice(false, '二创', makeArtFace(slotIndex, true)),
      makeChoice(true, '游戏', el('span', { class: 'game-face' }, makeGameImg(file))),
    );
    UI.modal(`${name}的唤取头像`, grid, 'art');
  }

  function buildHitArt(name, pool) {
    const weapon = pool.startsWith('武器');
    if (!weapon && (name === '爱弥斯' || name === 'Aemeath')) {
      const n = chosenArt();
      return el(
        'button',
        {
          type: 'button',
          class: 'hit-art',
          'aria-label': `更换爱弥斯的唤取头像，当前 ${artNo(n)} 号`,
          'aria-haspopup': 'dialog',
          onclick: openAemeathArtPicker,
        },
        makeArtFace(n, false),
      );
    }
    const file = weapon ? (name === '裁春' || name === 'Red Spring' ? 'RedSpring' : null) : GAME_ART.get(name);
    const slot = FAN_SLOT.get(file);
    if (slot) {
      const visual = localStorage.getItem(gamePref(file)) === 'yes' ? makeGameImg(file) : makeArtFace(slot, true);
      return el(
        'button',
        {
          type: 'button',
          class: 'hit-art',
          'aria-label': `更换${FAN_NAMES[slot - 1]}的唤取头像`,
          'aria-haspopup': 'dialog',
          onclick: () => openCompareArtPicker(slot),
        },
        visual,
      );
    }
    if (file) return el('span', { class: 'hit-art' }, makeGameImg(file));
    return el('span', { class: 'hit-art' }, weapon ? svgUse('star') : (Array.from(name)[0] || '·'));
  }

  function makeMetrics(items) {
    return el(
      'div',
      { class: 'metrics' },
      items.map(([num, label, cls]) =>
        el('div', null, el('b', { class: cls || '' }, num), el('small', null, label)),
      ),
    );
  }

  const currentPool = (d) => d.stats.find((p) => p.pool === activePool) || d.stats[0];

  function openPoolPicker() {
    const data = R.analyze(current().records);
    const active = currentPool(data);
    const list = el(
      'div',
      { class: 'pool-list' },
      data.stats.map((p) => {
        const sub = p.invalid
          ? '请核对记录'
          : p.left != null
            ? `已垫 ${p.tail} · 至多再 ${p.left} 抽`
            : `${p.hits.length} 次五星`;
        const isCurrent = p === active;
        return el(
          'button',
          {
            type: 'button',
            class: 'line-action',
            'aria-pressed': String(isCurrent),
            onclick: () => {
              activePool = p.pool;
              more = 12;
              revealChart = true;
              UI.closeSheet();
              window.petHaptic?.('tick');
              render();
            },
          },
          el('span', { class: 'flex-text' }, el('strong', null, p.pool), el('small', null, sub)),
          el('span', { style: { fontSize: '12.5px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' } }, `${p.total} 抽`),
          svgUse(isCurrent ? 'check' : 'next'),
        );
      }),
    );
    UI.modal('选择卡池', list, 'form');
  }

  function openAccountsSheet() {
    const frag = document.createDocumentFragment();
    db.books.forEach((b, i) => {
      const label = `${b.name} · ${b.channel}${b.uid ? ' ' + b.uid : ''}`;
      frag.appendChild(
        el(
          'button',
          {
            type: 'button',
            class: 'wide' + (!example && i === db.active ? ' selected' : ''),
            'aria-pressed': String(!example && i === db.active),
            onclick: () => {
              try {
                persist({ ...db, active: i });
                example = null;
                activePool = '';
                more = 12;
                revealChart = true;
                UI.closeSheet();
                window.petHaptic?.('tick');
                render();
              } catch (err) {
                fail(err);
              }
            },
          },
          label,
        ),
      );
    });
    frag.appendChild(
      el('button', { type: 'button', class: 'primary wide', onclick: openNewBookSheet }, '＋ 新建档案'),
    );
    frag.appendChild(
      example
        ? el('button', { type: 'button', class: 'wide', onclick: () => { leaveExample(); UI.closeSheet(); } }, '退出示例')
        : el('button', { type: 'button', class: 'wide', onclick: () => { enterExample(); UI.closeSheet(); } }, '查看独立示例'),
    );
    UI.modal('切换唤取档案', frag, 'form');
  }

  function openNewBookSheet() {
    const nameInput = el('input', { id: 'gachaBookName', maxlength: '16', placeholder: '例如 我的主号' });
    const chanSelect = el(
      'select',
      { id: 'gachaBookChannel' },
      CHANNELS.map((c) => el('option', { value: c }, c)),
    );
    const uidInput = el('input', {
      id: 'gachaBookUid',
      maxlength: '24',
      inputmode: 'numeric',
      placeholder: '仅用于区分本机记录',
    });
    const frag = document.createDocumentFragment();
    frag.append(
      el('div', { class: 'gacha-fields' },
        el('label', { for: 'gachaBookName' }, '档案名称'), nameInput,
        el('label', { for: 'gachaBookChannel' }, '区服'), chanSelect,
        el('label', { for: 'gachaBookUid' }, 'UID（可选）'), uidInput,
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'primary wide',
          onclick: () => {
            try {
              const name = nameInput.value.trim();
              const uid = uidInput.value.trim();
              const channel = chanSelect.value;
              if (!name || !/^\d{0,24}$/.test(uid)) throw new Error('请填写档案名，UID 可留空或填数字');
              ensureUnique(channel, uid);
              if (db.books.some((b) => b.name === name && b.channel === channel && b.uid === uid)) {
                throw new Error('同名档案已存在');
              }
              persist({ ...db, books: [...db.books, blank(name, channel, uid)], active: db.books.length });
              example = null;
              activePool = '';
              more = 12;
              revealChart = true;
              UI.closeSheet();
              UI.toast(`已创建并切换至「${name}」`);
              render();
            } catch (err) {
              fail(err);
            }
          },
        },
        '创建并切换',
      ),
    );
    UI.modal('新建唤取档案', frag, 'form');
  }

  function openImportSheet() {
    try { requireReal(); } catch (err) { return fail(err); }
    const orderSelect = el(
      'select',
      { id: 'gachaOrder' },
      el('option', { value: 'auto' }, '自动判断（同秒默认新在前）'),
      el('option', { value: 'desc' }, '最新在前'),
      el('option', { value: 'asc' }, '最早在前'),
    );
    const poolSelect = el(
      'select',
      { id: 'gachaPoolDefault' },
      el('option', { value: '' }, '缺少卡池时提示我'),
      R.pools.map((p) => el('option', { value: p[0] }, p[0])),
    );
    const frag = document.createDocumentFragment();
    frag.append(
      el('p', null, `将合并到 ${current().name} · ${current().channel}。先预览，确认后才会保存。`),
      el('div', { class: 'gacha-fields' },
        el('label', { for: 'gachaOrder' }, '源文件中的记录顺序'), orderSelect,
        el('label', { for: 'gachaPoolDefault' }, '仅当记录没有卡池字段时使用'), poolSelect,
      ),
      el('p', null, '支持 JSON 明细，每行需有名称、星级和时间。同一秒的十连按文件顺序还原。'),
      el(
        'button',
        {
          type: 'button',
          class: 'primary wide',
          onclick: () => {
            pendingOrder = orderSelect.value || 'auto';
            pendingPoolDefault = poolSelect.value || '';
            if (native?.choose) native.choose();
            else fileInput?.click();
          },
        },
        '选择 JSON 文件',
      ),
    );
    UI.modal('导入唤取记录', frag, 'form');
  }

  function inspectJsonText(text) {
    requireReal();
    const data = R.decode(text, pendingPoolDefault || undefined, pendingOrder || 'auto');
    const b = current();
    if (!b.uid) ensureUnique(b.channel, data.uid);
    const plan = R.plan(b, data);

    const frag = document.createDocumentFragment();
    frag.append(
      el('p', null, `${b.name} · ${b.channel} · ${plan.uid ? 'UID ' + plan.uid : '无 UID，请核对账号'}`),
      makeMetrics([
        [plan.added, '新增抽数'],
        [plan.gold, '新增五星', 'gold'],
        [data.rows.length - plan.added, '重合抽数'],
      ]),
    );
    for (const g of R.analyze(data.rows).stats) {
      frag.append(el('div', { class: 'row' }, el('span', { class: 'name' }, g.pool), el('small', null, `${g.total} 抽`)));
    }
    frag.append(
      el(
        'p',
        null,
        `源文件按${data.newest ? '最新' : '最早'}在前读取。合并后共 ${plan.rows.length} 抽。${plan.changed ? '补充 ' + plan.changed + ' 条标注。' : ''}`,
      ),
    );
    if (plan.stats.some((g) => g.invalid)) {
      frag.append(el('p', { class: 'pink' }, '有卡池超过保底上限，请核查顺序或缺失记录。'));
    }
    const canApply = Boolean(plan.added || plan.changed);
    frag.append(
      el(
        'div',
        { class: 'tools' },
        el('button', { type: 'button', onclick: openImportSheet }, '重新选择'),
        el(
          'button',
          {
            type: 'button',
            class: 'primary',
            disabled: !canApply,
            onclick: (e) => {
              try {
                updateBook({ uid: plan.uid, records: plan.rows }, true);
                e.currentTarget.disabled = true;
                activePool = '';
                more = 12;
                revealChart = true;
                UI.closeSheet();
                render();
                UI.reactPet(plan.gold ? 1 : 0);
                native?.signal?.(plan.gold ? 1 : 0);
                UI.toast(plan.added ? `已保存 ${plan.added} 条新记录` : `已补充 ${plan.changed} 条标注`);
              } catch (err) {
                fail(err);
              }
            },
          },
          canApply ? '确认合并' : '没有新记录',
        ),
      ),
    );
    UI.modal('确认导入', frag, 'form');
  }

  function exportCurrent() {
    try {
      requireReal();
      const d = R.analyze(current().records);
      if (!d.total) throw new Error('当前档案暂无可导出的唤取记录');
      const json = R.backup(current());
      if (native?.exportLog) {
        native.exportLog(json);
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      link.download = `WuWa-Gacha-${Date.now()}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
      UI.toast('记录已导出');
    } catch (err) {
      fail(err);
    }
  }

  function openRestoreSheet() {
    try {
      requireReal();
      const prev = readStore(true);
      if (!prev) throw new Error('尚无导入前的快照');
      const b = prev.books[prev.active];
      if (
        prev.active !== db.active ||
        b.name !== current().name ||
        b.channel !== current().channel ||
        (b.uid && current().uid && b.uid !== current().uid)
      ) {
        throw new Error(`上次导入属于 ${b.name}，请切换到对应档案`);
      }
      if (!current().uid && b.uid) ensureUnique(b.channel, b.uid);
      const frag = document.createDocumentFragment();
      frag.append(
        el(
          'p',
          null,
          `${b.name} 的记录将从 ${current().records.length} 条恢复为 ${b.records.length} 条。其他档案不变，当前记录会留作下一份快照。`,
        ),
        el(
          'div',
          { class: 'tools' },
          el('button', { type: 'button', onclick: () => UI.closeSheet() }, '取消'),
          el(
            'button',
            {
              type: 'button',
              class: 'primary',
              onclick: () => {
                try {
                  updateBook({ uid: b.uid, records: b.records }, true);
                  activePool = '';
                  more = 12;
                  revealChart = true;
                  UI.closeSheet();
                  render();
                  UI.reactPet(0);
                  native?.signal?.(0);
                  UI.toast('记录已恢复');
                } catch (err) {
                  fail(err);
                }
              },
            },
            '恢复记录',
          ),
        ),
      );
      UI.modal('恢复上次导入前的记录', frag, 'form');
    } catch (err) {
      fail(err);
    }
  }

  function openEditHitSheet(recordIndex) {
    try {
      requireReal();
      const hit = current().records[recordIndex];
      if (!hit || hit.pool !== '角色活动' || hit.star !== 5) return;
      const applyMark = (val) => {
        try {
          const records = current().records.slice();
          const changed = { ...records[recordIndex] };
          if (val === 'clear') delete changed.up;
          else changed.up = val === 'yes';
          records[recordIndex] = changed;
          updateBook({ records });
          UI.closeSheet(true);
          render();
          UI.toast('已更新 UP 标记');
        } catch (err) {
          fail(err);
        }
      };
      const frag = document.createDocumentFragment();
      frag.append(
        el('h3', null, hit.name),
        el('p', null, `${hit.time} · 仅修改该次记录`),
        el(
          'div',
          { class: 'tools' },
          el('button', { type: 'button', class: 'primary', onclick: () => applyMark('yes') }, '是 UP'),
          el('button', { type: 'button', onclick: () => applyMark('no') }, '非 UP'),
          el('button', { type: 'button', onclick: () => applyMark('clear') }, '未知'),
        ),
      );
      UI.modal('标记当期 UP', frag, 'form');
    } catch (err) {
      fail(err);
    }
  }

  function openExplainSheet() {
    const frag = document.createDocumentFragment();
    frag.append(
      el('p', null, '保底进度按同一池的连续唤取记录估算，获得五星后重新计数。记录有遗漏时，实际进度可能不同。'),
      el('p', null, '首个五星只显示已知下限，平均抽数仅计算相邻五星之间的间隔。'),
      el('p', null, '有二创的角色可以点头像换图；爱弥斯支持 20 款头像自由切换。在个人档案的角色活动池里，点名字可以标记当期 UP。'),
    );
    UI.modal('统计说明', frag, 'form');
  }

  function enterExample() {
    const b = blank('示例档案');
    for (const [pool, count, hits] of [
      ['角色活动', 203, { 36: ['守岸人', true], 101: ['维里奈', false], 154: ['爱弥斯', true] }],
      ['武器活动', 97, { 44: ['裁春'], 79: ['裁春'] }],
      ['角色常驻', 58, { 50: ['安可'] }],
    ]) {
      for (let i = 1; i <= count; i++) {
        const item = hits[i];
        const time = new Date(Date.UTC(2026, 1, pool === '角色活动' ? 24 : 12, 12, i))
          .toISOString()
          .slice(0, 19)
          .replace('T', ' ');
        b.records.push({ pool, time, star: item ? 5 : i % 10 ? 3 : 4, name: item?.[0] || '示例武器', up: item?.[1] });
      }
    }
    example = b;
    activePool = '';
    more = 12;
    revealChart = true;
    UI.reactPet(0);
    render();
  }

  function leaveExample() {
    example = null;
    activePool = '';
    more = 12;
    revealChart = true;
    render();
  }

  function buildProgressSection(g) {
    if (g.left == null) {
      const why = g.invalid
        ? '计数超过上限，请核对记录顺序和卡池。'
        : !g.cap
          ? '该卡池单独统计，暂无保底估算。'
          : '还未记录到五星，暂时无法估算保底。';
      return el('div', { class: 'unknown' + (g.invalid ? ' gacha-alert' : ''), role: 'status' }, svgUse('star'), el('p', null, why));
    }
    const pct = (g.tail / g.cap) * 100;
    const ticks =
      g.cap === 80
        ? [0, 20, 40, 60, 80].map((v, i) => el('span', { class: i === 1 || i === 3 ? 'mid' : '' }, v))
        : [0, Math.round(g.cap / 2), g.cap].map((v) => el('span', null, v));
    return el(
      'section',
      {
        class: 'pity',
        role: 'meter',
        'aria-valuenow': g.tail,
        'aria-valuemin': '0',
        'aria-valuemax': g.cap,
        'aria-label': '已垫抽数',
        'aria-valuetext': `已垫 ${g.tail} 抽，距五星保底至多 ${g.left} 抽`,
      },
      el(
        'div',
        { class: 'pity-value' },
        el(
          'div',
          null,
          el('span', null, '距五星保底'),
          el('div', { class: 'number' }, el('strong', null, g.left), ' 抽'),
        ),
        el('span', { class: 'pity-used' }, '已垫 ', el('b', null, g.tail), ` / ${g.cap}`),
      ),
      el('div', { class: 'meter-track' }, el('div', {
        class: 'meter-fill', style: { transform: `translateX(${pct-100}%)` }
      }, pct > 0 ? svgUse('star') : '')),
      el('div', { class: 'meter-scale', 'aria-hidden': 'true' }, ticks),
    );
  }

  function buildHitRow(h, g) {
    const editable = !example && g.pool === '角色活动';
    const tag =
      h.up == null
        ? editable
          ? el('span', { class: 'mark' }, '标记 UP')
          : null
        : el('span', { class: 'mark' + (h.up ? ' gold' : '') }, h.up ? 'UP' : '非 UP');
    const info = el(
      'span',
      { class: 'hit-info' },
      el('span', null, el('strong', { class: 'name' }, h.name), tag),
      el('time', { datetime: h.time.replace(' ', 'T'), title: h.time }, h.time.slice(0, 16)),
    );
    const bar =
      g.cap && h.cost <= g.cap && !g.invalid
        ? el(
            'span',
            { class: 'cost-bar' + (h.partial ? ' partial' : ''), 'aria-hidden': 'true' },
            el('i', { style: { width: `${(100 * h.cost) / g.cap}%` } }),
          )
        : null;
    const total = el('span', { class: 'hit-total' }, el('b', null, (h.partial ? '≥ ' : '') + h.cost), ' 抽');
    const body = editable
      ? el(
          'button',
          {
            type: 'button',
            class: 'hit-body',
            'aria-label': `${h.name}，${h.time}，${h.partial ? '至少' : ''}${h.cost} 抽，${tag.textContent}，编辑当期 UP 标记`,
            'aria-haspopup': 'dialog',
            onclick: () => openEditHitSheet(h.index),
          },
          info,
          bar,
          total,
        )
      : el('div', { class: 'hit-body' }, info, bar, total);
    const art = buildHitArt(h.name, g.pool);
    art.dataset.focusKey = 'art-' + h.index;
    body.dataset.focusKey = 'hit-' + h.index;
    return el('div', { class: 'hit', role: 'listitem' }, art, body);
  }

  function render() {
    UI.redraw(pane, renderReport);
  }

  function renderReport() {
    const book = current();
    const d = R.analyze(book.records);
    const oldMeter = pane.querySelector('.meter-fill');
    const previous = oldMeter && oldMeter.getBoundingClientRect().width
      ? getComputedStyle(oldMeter).transform : null;
    pane.textContent = '';

    if (locked) {
      pane.appendChild(el('div', { class: 'gacha-alert', role: 'alert' }, '本地唤取档案读取失败，已停止写入以防覆盖原数据。'));
    }

    // Compact archive & quick action toolbar inside Tab 2
    const bar = el(
      'div',
      { class: 'gacha-bar' },
      el(
        'button',
        {
          type: 'button',
          class: 'gacha-book-btn',
          'data-focus-key': 'book',
          'aria-label': `切换档案，当前为 ${book.name} · ${book.channel}`,
          'aria-haspopup': 'dialog',
          onclick: openAccountsSheet,
        },
        el('span', null, `${book.name} · ${book.channel}`),
        svgUse('down'),
      ),
      el(
        'div',
        { class: 'gacha-quick' },
        example
          ? el('button', { type: 'button', class: 'gacha-pill accent', 'data-focus-key': 'example', onclick: leaveExample }, svgUse('back'), '退出示例')
          : [
              el('button', { type: 'button', class: 'gacha-pill accent', onclick: openImportSheet }, svgUse('import'), '导入'),
              el('button', { type: 'button', class: 'gacha-pill', disabled: !d.total, onclick: exportCurrent }, svgUse('save'), '导出'),
              el('button', { type: 'button', class: 'gacha-pill', onclick: openRestoreSheet }, svgUse('history'), '恢复'),
            ],
      ),
    );
    pane.appendChild(bar);

    if (!d.total) {
      pane.appendChild(
        el(
          'section',
          { class: 'empty' },
          el('div', { class: 'empty-art', 'aria-hidden': 'true' }, svgUse('history')),
          el('h2', null, '还没有唤取记录'),
          el('p', null, '导入鸣潮唤取明细，离线查看保底进度、五星历程和平均抽数。'),
          el('button', { type: 'button', class: 'primary', onclick: openImportSheet }, svgUse('import'), '导入 JSON 记录'),
          el('button', { type: 'button', class: 'link', 'data-focus-key': 'example', onclick: enterExample }, '查看示例数据', svgUse('next')),
        ),
      );
      pane.appendChild(
        el('p', { class: 'storage-note' }, svgUse('shield'), '记录仅存本机，不联网上传。卸载前请导出备份。'),
      );
      return;
    }

    const g = currentPool(d);
    const revCls = revealChart ? ' reveal' : '';
    revealChart = false;

    const chartScene = el(
      'div',
      { class: 'chart-scene' + revCls },
      el(
        'div',
        { class: 'chart-head' },
        el(
          'button',
          { type: 'button', class: 'pool-name', 'data-focus-key': 'pool', 'aria-haspopup': 'dialog', onclick: openPoolPicker },
          el('span', { class: 'name' }, g.pool),
          svgUse('down'),
        ),
        example
          ? el('span', { class: 'note-chip' }, '示例预览')
          : el('button', { type: 'button', class: 'link', onclick: openImportSheet }, svgUse('import'), '导入'),
      ),
      buildProgressSection(g),
    );
    const summary = el('section', { class: 'gacha-summary', 'aria-label': '卡池统计' }, chartScene);
    const journal = el('section', { class: 'gacha-journal', 'aria-label': '五星历程' });
    pane.appendChild(el('div', { class: 'gacha-report' }, summary, journal));
    if (revCls) pane.scrollTop = 0;
    const fill = chartScene.querySelector('.meter-fill');
    if (fill && revCls && !UI.reduceMotion()) {
      fill.animate([{transform:previous || 'translateX(-100%)'}, {transform:fill.style.transform}],
        {duration:360,easing:'cubic-bezier(.2,.76,.24,1)'});
    }

    if (g.pool === '角色活动' && !g.invalid && g.hits[0]?.up === false) {
      summary.appendChild(el('p', { class: 'guarantee' }, '按最近一次非 UP 标记，若记录连续，下个五星为 UP。'));
    }

    summary.appendChild(
      makeMetrics([
        [g.total, '累计唤取'],
        [g.hits.length, '获得五星', 'gold'],
        [g.average || '—', '平均出金抽数'],
      ]),
    );

    const hits = oldest ? g.hits.slice().reverse() : g.hits;
    const histTitle = el(
      'div',
      { class: 'history-title' },
      el('h2', null, '五星历程'),
      el('button', { type: 'button', class: 'plain explain', 'aria-label': '查看统计说明', onclick: openExplainSheet }, svgUse('help')),
      g.hits.length > 1
        ? el(
            'button',
            {
              type: 'button',
              class: 'plain history-sort',
              'aria-label': `五星历程，当前${oldest ? '最早' : '最新'}在前，切换排序`,
              onclick: () => {
                oldest = !oldest;
                more = 12;
                render();
                pane.querySelector('.history-sort').focus({ preventScroll: true });
              },
            },
            oldest ? '最早在前' : '最新在前',
            svgUse('sort'),
          )
        : null,
    );
    journal.appendChild(histTitle);

    const hist = el('section', { class: 'history' + revCls });
    if (hits.length) {
      const list = el('div', { role: 'list', 'aria-label': '五星唤取记录' });
      for (const h of hits.slice(0, more)) list.appendChild(buildHitRow(h, g));
      hist.appendChild(list);
      if (hits.length > more) {
        hist.appendChild(
          el(
            'button',
            {
              type: 'button',
              class: 'wide plain',
              onclick: () => {
                const start = more;
                more += 30;
                render();
                const firstNew = pane.querySelectorAll('.hit')[start];
                firstNew.tabIndex = -1;
                firstNew.focus({ preventScroll: true });
                firstNew.scrollIntoView({ block: 'nearest' });
              },
            },
            '显示更多',
            svgUse('down'),
          ),
        );
      }
      hist.appendChild(
        el(
          'p',
          { class: 'source-note' },
          (g.cap && !g.invalid ? '斜纹为首金下限，' : '首金为已知下限，') + '均值只算相邻五星的间隔。',
        ),
      );
    } else {
      hist.appendChild(el('p', null, '这个卡池还没有五星记录。'));
    }
    journal.appendChild(hist);
    pane.appendChild(
      el(
        'p',
        { class: 'storage-note' },
        svgUse('shield'),
        example ? '当前为独立示例数据，不会写入个人档案' : '仅保存在本机私有目录，卸载前请先导出备份',
      ),
    );
  }

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 12 * 1024 * 1024) throw new Error('文件超过 12 MB');
      inspectJsonText(await file.text());
    } catch (err) {
      fail(err);
    }
  });

  window.archiveResult = (status) => {
    try {
      if (status === 'read') inspectJsonText(native.takeImport());
      else if (status === 'saved') {
        UI.toast('记录已导出');
        UI.reactPet(0);
      } else {
        throw new Error(
          status === 'save-error' ? '导出失败，请重新选择保存位置' : '文件读取失败，请选择 12 MB 以内的 JSON',
        );
      }
    } catch (err) {
      fail(err);
    }
  };

  try {
    const saved = readStore(false);
    if (saved) db = saved;
    else persist(db);
  } catch {
    locked = true;
  }

  window.OmniGacha = {
    render,
    reveal() {
      // Account edits already render in place. Switching tabs should preserve the list and its position.
      if (!pane.childElementCount) render();
    },
    isExample: () => Boolean(example),
    leaveExample,
  };
})();
