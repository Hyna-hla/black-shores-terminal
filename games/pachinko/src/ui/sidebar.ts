import {
  CHIP_DEFS,
  DIRECTIVE_DEFS,
  GATE_META,
  MARBLE_SPECS,
  NEURAL_NODES,
} from '../sim/constants';
import {
  canOverclock,
  getOverclockMultiplier,
  getAutoDropRatePerSec,
  getBumperSplitChance,
  getChipSlotLimit,
  getExitFissionRate,
  getFloorHackCap,
  getFloorHackCost,
  getGlobalCreditMultiplier,
  getMultiDropCount,
  getOrInitFloorHack,
  getRootUnlockThreshold,
  getUpgradeCost,
  getUpgradeMaxLevel,
  hasNode,
  type RunUpgradeId,
} from '../sim/economy';
import type { GameEngine } from '../sim/engine';
import { icon } from './icons';
import { tryParseImportSave, serializeSave } from '../sim/save';
import type { ChipId, DirectiveId, MarbleType, NeuralNodeId, RootProtocol, SkillBranch } from '../sim/types';
import { formatDuration, formatNumber } from './format';
import { canWear,TRAILS } from '../sim/trails';

type TabId = 'army' | 'hack' | 'neural' | 'overclock' | 'archive';

export interface SidebarCallbacks {
  onSelectFloor: (f: number) => void;
  onReplaceSave: (rawJson: string) => void;
  onHardReset: () => void;
  onSettingsChanged: () => void;
  onPurchase: () => void;
  onRestart: () => void;
}

const UPGRADE_META = [
  {id:'dropRate', name:'自动投珠', glyph:'rate'},
  {id:'multiDrop', name:'多重齐射', glyph:'multi'},
  {id:'creditMult', name:'数据增幅', glyph:'data'},
  {id:'exitFission', name:'过洞增殖', glyph:'split'},
  {id:'bumperSplit', name:'撞击分裂', glyph:'impact'},
  {id:'magSlots', name:'弹夹扩容', glyph:'slots'},
] as const;

function preview(e:GameEngine, id:RunUpgradeId):string {
  const value = (increment:number) => {
    const run = {...e.run, upgrades: {...e.run.upgrades, [id]:e.run.upgrades[id]+increment}};
    switch(id) {
      case 'dropRate': return getAutoDropRatePerSec(run).toFixed(2);
      case 'multiDrop': return getMultiDropCount(run).toString();
      case 'exitFission': return '×'+getExitFissionRate(run,e.meta).toFixed(2);
      case 'bumperSplit': return (getBumperSplitChance(run)*100).toFixed(0)+'%';
      case 'magSlots': return String(run.magazine.length+increment);
      case 'creditMult': {
        const m=getGlobalCreditMultiplier(run,e.meta);
        return '×'+(m<100?Number(m.toFixed(2)):formatNumber(m));
      }
    }
  };
  const unit={dropRate:' 轮/秒',multiDrop:' 颗/轮',creditMult:'',exitFission:'',bumperSplit:'',magSlots:' 槽'}[id];
  return value(0)+(e.run.upgrades[id]<getUpgradeMaxLevel(id)?' → <span class="cyan">'+value(1)+'</span>':'')+unit;
}

export class SidebarUI {
  private activeTab: TabId = 'army';
  private tickerLines = ['巡航已启动，长按投珠可连续发射','按住井道启动引力，拖动引导弹珠'];
  private saveDraft = '';
  private armyKey = '';
  private nextUpgrade?:{cost:number;name:string};
  private dirKey = '';
  private rerollSeedChecked = false;
  private lastTabHtml = '';
  private pointerHeldInTab = false;
  private hardResetArmedUntil = 0;

  private elCredits = document.getElementById('hud-credits')!;
  private elCps = document.getElementById('hud-cps')!;
  private elKeys = document.getElementById('hud-keys')!;
  private mobileBalance=document.getElementById('mobile-balance')!;
  private elBalls = document.getElementById('hud-balls')!;
  private elDirBanner = document.getElementById('directive-banner')!;
  private elTabContent = document.getElementById('tab-content')!;
  private elTabs = document.getElementById('console-tabs')!;
  private elTicker = document.getElementById('ticker-box')!;
  private elToastLayer = document.getElementById('toast-layer')!;
  private elOfflineBanner = document.getElementById('offline-banner')!;

  private engineRef: GameEngine | null = null;
  private selectedFloorRef = 1;

  constructor(private callbacks: SidebarCallbacks) {
    this.elTabs.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-tab]');
      if (!btn) return;
      this.openTab(btn.dataset.tab as TabId);
    });

    this.elDirBanner.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action="abandon-dir"]');
      if (btn && this.engineRef) {
        this.engineRef.abandonDirective();
        this.callbacks.onRestart();
        this.lastTabHtml = '';
        this.showToast('已退出挑战协议', '恢复常规深井模式', 'warn');
      }
    });

    this.elTabContent.addEventListener('pointerdown', () => {
      this.pointerHeldInTab = true;
    });
    window.addEventListener('pointerup', () => {
      this.pointerHeldInTab = false;
    });
    window.addEventListener('pointercancel', () => {
      this.pointerHeldInTab = false;
    });
    this.elTabContent.addEventListener('click', (e) => this.handleTabClick(e));
    this.elTabContent.addEventListener('input', (e) => this.handleTabInput(e));
    this.elTabContent.addEventListener('change', (e) => this.handleTabChange(e));
  }

  public openTab(tab:TabId):void {
    this.activeTab=tab;
    this.elTabs.querySelectorAll<HTMLButtonElement>('button').forEach(btn=>{
      btn.classList.toggle('active',btn.dataset.tab===tab);
      btn.setAttribute('aria-pressed',String(btn.dataset.tab===tab));
    });
    this.lastTabHtml='';
    this.hardResetArmedUntil=0;
    if(this.engineRef) this.renderActiveTab(this.engineRef,this.selectedFloorRef);
    this.elTabContent.scrollTop=0;
  }

  public pushTicker(line: string): void {
    this.tickerLines.unshift(line);
    if (this.tickerLines.length > 2) this.tickerLines.length = 2;
    this.elTicker.innerHTML = this.tickerLines
      .map((l, idx) => `<div class="ticker-line ${idx === 0 ? '' : 'muted'}">${this.escapeHtml(l)}</div>`)
      .join('');
  }

  public resetTicker(): void {
    this.saveDraft='';
    this.hardResetArmedUntil=0;
    this.tickerLines = ['深井已就绪，长按投珠可连续发射','按住井道启动引力，拖动引导弹珠'];
    this.elTicker.innerHTML = this.tickerLines
      .map((l, idx) => `<div class="ticker-line ${idx === 0 ? '' : 'muted'}">${this.escapeHtml(l)}</div>`)
      .join('');
    this.lastTabHtml = '';
  }

  public showToast(title: string, body: string, kind: 'normal' | 'boss' | 'warn' = 'normal'): void {
    const div = document.createElement('div');
    div.className = `cyber-toast ${kind}`;
    div.innerHTML = `<div class="cyber-toast-title">${this.escapeHtml(title)}</div><div class="cyber-toast-body">${this.escapeHtml(body)}</div>`;
    if (this.elToastLayer.childElementCount >= 2) this.elToastLayer.firstElementChild?.remove();
    this.elToastLayer.appendChild(div);
    setTimeout(() => div.remove(), 3400);
  }

  public showOfflineBanner(elapsedSec: number, credits: number): void {
    this.elOfflineBanner.classList.remove('hidden');
    this.elOfflineBanner.innerHTML = `
      <div>
        <div class="mono cyan" style="font-weight:800;font-size:12px;">离线收益已到账</div>
        <div style="font-size:12px;margin-top:2px;">离线 ${formatDuration(elapsedSec)} · 回收 <b class="gold">+${formatNumber(credits)} ₵</b></div>
      </div>
      <button class="buy-btn" id="close-offline-btn">知道了</button>
    `;
    document.getElementById('close-offline-btn')?.addEventListener('click', () => {
      this.elOfflineBanner.classList.add('hidden');
    });
  }

  private escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  public update(engine: GameEngine, selectedFloor: number): void {
    this.engineRef = engine;
    this.selectedFloorRef = selectedFloor;

    const balance=(v:number)=>v>0 && v<10?String(Math.floor(v*100)/100):formatNumber(v);
    const updateText=(node:Element, val:string)=>{
      if(node.textContent!==val) node.textContent=val;
    };
    updateText(this.elCredits,balance(engine.run.credits));
    updateText(this.mobileBalance,balance(engine.run.credits));
    updateText(this.elCps,'+'+balance(engine.smoothedCps)+'/s');
    updateText(this.elKeys,formatNumber(engine.meta.coreKeys));
    updateText(this.elBalls,`在场 ${engine.marbles.length} / ${engine.settings.maxActiveMarbles}`);
    const dir=engine.run.activeDirective??'';
    if(dir!==this.dirKey) {
      this.dirKey=dir;
      const def=DIRECTIVE_DEFS.find(d=>d.id===dir);
      this.elDirBanner.classList.toggle('hidden',!def);
      this.elDirBanner.innerHTML=def?`<span>${def.name} · 目标 F${def.targetFloor}</span><button class="buy-btn" data-action="abandon-dir">退出</button>`:'';
    }
    if(this.activeTab==='archive' && this.lastTabHtml) {
      const t=engine.telemetry;
      const stats=[engine.run.maxUnlockedFloor,engine.meta.deepestEverFloor,t.totalMarblesDropped,t.comboRecord,t.breaches,t.nudgeShots,t.nearMisses,t.friendlyFires,t.decoySwallows,t.updraftBlows+t.gateSlams];
      this.elTabContent.querySelectorAll('b[data-stat]').forEach((el,i)=>updateText(el,formatNumber(stats[i])));
      const reset=document.getElementById('btn-reset');
      if (reset?.classList.contains('confirming') && Date.now()>=this.hardResetArmedUntil) {
        reset.classList.remove('confirming');
        reset.textContent='清除深井主局并重新开始';
      }
      return;
    }
    // Avoid rebuilding tab DOM while pointer click is mid-flight or user is typing/dragging inputs
    if (this.pointerHeldInTab) return;
    this.renderActiveTab(engine, selectedFloor);
  }

  private refreshGoals(engine:GameEngine){
    const balance=engine.run.credits,t=engine.telemetry,next=this.nextUpgrade;
    const hint=this.elTabContent.querySelector<HTMLElement>('[data-upgrade-hint]');
    if(hint){
      const label=next?next.name+' · '+(balance>=next.cost?'现在可买':'还差 '+formatNumber(Math.ceil(next.cost-balance))+' ₵'):'已全部升满';
      if(hint.textContent!==label)hint.textContent=label;
      hint.classList.toggle('affordable',!!next&&balance>=next.cost);
      const value=next?Math.min(1,balance/next.cost).toFixed(3):'1';
      if(hint.style.getPropertyValue('--paid')!==value)hint.style.setProperty('--paid',value);
    }
    const goal=TRAILS.find((_,i)=>!canWear(t,i));
    const row=this.elTabContent.querySelector<HTMLElement>('[data-trail-goal]');
    if(row){
      const text=goal?goal.name+' · '+goal.goal+' '+t[goal.key]+'/'+goal.need:'全部集齐 · 最高连击 '+formatNumber(t.comboRecord);
      if(row.textContent!==text)row.textContent=text;
    }
    this.elTabContent.querySelectorAll<HTMLButtonElement>('[data-action="trail"]').forEach((b,i)=>{
      const item=TRAILS[i],open=canWear(t,i);
      const title=item.name+' · '+(open?(i===t.trail?'已装备':'换上尾迹'):item.goal+' '+t[item.key]+'/'+item.need);
      if(b.title!==title){b.title=title;b.setAttribute('aria-label',title)}
      if(b.getAttribute('aria-disabled')!==String(!open))b.setAttribute('aria-disabled',String(!open));
      if(b.getAttribute('aria-pressed')!==String(i===t.trail))b.setAttribute('aria-pressed',String(i===t.trail));
    });
  }

  private renderActiveTab(engine: GameEngine, selectedFloor: number): void {
    let html = '';
    if (this.activeTab === 'army') {
      const run=engine.run;
      // Avoid replacing the entire console on every shot or price threshold.
      const key=[run.magazine.join(','),run.unlockedMarbles.join(','),Object.values(run.upgrades).join('/'),
        run.maxUnlockedFloor,engine.meta.neuralNodes.join(','),engine.meta.overclockCount,run.activeDirective].join('|');
      if (this.lastTabHtml && this.armyKey===key) {
        this.refreshGoals(engine);
        this.elTabContent.querySelectorAll<HTMLButtonElement>('.mag-slot').forEach((slot,i)=>{
          slot.classList.toggle('current',i===run.magazineCursor);
        });
        this.elTabContent.querySelectorAll<HTMLButtonElement>('[data-price]').forEach(btn=>{
          const disabled=Number(btn.dataset.price)>run.credits;
          if(btn.disabled!==disabled) btn.disabled=disabled;
        });
        return;
      }
      this.armyKey=key;
      html=this.buildArmyTab(engine);
    }
    else if (this.activeTab === 'hack') html = this.buildHackTab(engine, selectedFloor);
    else if (this.activeTab === 'neural') html = this.buildNeuralTab(engine);
    else if (this.activeTab === 'overclock') html = this.buildOverclockTab(engine);
    else html = this.buildArchiveTab(engine);

    if (html !== this.lastTabHtml) {
      this.lastTabHtml = html;
      const active=document.activeElement;
      const buttons=Array.from(this.elTabContent.querySelectorAll('button'));
      const focusIndex=buttons.indexOf(active as HTMLButtonElement);
      this.elTabContent.innerHTML = html;
      if (focusIndex>=0) this.elTabContent.querySelectorAll('button')[focusIndex]?.focus({preventScroll:true});
      if(this.activeTab==='archive') (document.getElementById('save-json-io') as HTMLTextAreaElement).value=this.saveDraft;
    }
    if(this.activeTab==='army')this.refreshGoals(engine);
  }

  private buildArmyTab(engine: GameEngine): string {
    const magSlotsHtml = engine.run.magazine
      .map((mType, idx) => {
        const spec = MARBLE_SPECS[mType];
        const isNext = idx === engine.run.magazineCursor % engine.run.magazine.length;
        return `<button class="mag-slot ${isNext?'current':''}" data-action="cycle-mag" data-slot="${idx}" data-order="${idx+1}" title="第 ${idx+1} 槽 · ${spec.name}，点击切换">
          <i class="ball" style="--orb:${spec.color}"></i>${spec.name.slice(0,2)}球</button>`;
      })
      .join('');

    const upgHtml = UPGRADE_META.map((u) => {
      const lv = engine.run.upgrades[u.id];
      const max = getUpgradeMaxLevel(u.id);
      const cost = getUpgradeCost(u.id, lv);
      const canBuy = lv < max && engine.run.credits >= cost;
      const locked = (u.id === 'exitFission' || u.id === 'bumperSplit') && engine.run.maxUnlockedFloor < 2;
      return `
        <div class="upg-row">
          <span class="upg-icon">${icon(u.glyph)}</span>
          <div class="upg-info">
            <div class="upg-name">${u.name} <span class="mono cyan">Lv.${lv}</span></div>
            <div class="upg-desc">${preview(engine,u.id)}</div>
          </div>
          <button class="buy-btn" data-action="buy-upg" data-id="${u.id}" data-price="${lv>=max || locked?Infinity:cost}" title="${u.name} · ${lv}/${max}" ${!canBuy || locked ? 'disabled' : ''}>
            ${lv >= max ? 'MAX' : `${formatNumber(cost)} ₵`}
          </button>
        </div>`;
    }).join('');

    this.nextUpgrade=UPGRADE_META
      .filter(u=>engine.run.upgrades[u.id]<getUpgradeMaxLevel(u.id)&&!((u.id==='exitFission'||u.id==='bumperSplit')&&engine.run.maxUnlockedFloor<2))
      .map(u=>({name:u.name,cost:getUpgradeCost(u.id,engine.run.upgrades[u.id])}))
      .sort((a,b)=>a.cost-b.cost)[0];
    const trails=TRAILS.map((t,i)=>`<button data-action="trail" data-id="${i}" style="--trail:linear-gradient(110deg,${t.colors.join(',')})"><i></i>${t.name}</button>`).join('');

    const marbleCards = (Object.keys(MARBLE_SPECS) as MarbleType[])
      .filter((t) => t !== 'standard')
      .map((t) => {
        const spec = MARBLE_SPECS[t];
        const unlocked = engine.run.unlockedMarbles.includes(t);
        const reached = Math.max(engine.run.maxUnlockedFloor, engine.meta.deepestEverFloor);
        const canUnlock = !unlocked && reached >= spec.unlockFloor && engine.run.credits >= spec.unlockCost;
        return `
          <div class="upg-row">
            <div class="upg-info">
              <div class="upg-name" style="color:${spec.color}"><i class="ball" style="--orb:${spec.color}"></i>${spec.name}</div>
              <div class="upg-desc"><b>优:</b> ${spec.pro}</div>
              <div class="upg-desc danger"><b>短:</b> ${spec.con}</div>
            </div>
            ${
              unlocked
                ? `<span class="mono emerald" style="font-size:12px;font-weight:700;">已解锁</span>`
                : `<button class="buy-btn" data-action="unlock-marble" data-type="${t}" data-price="${reached<spec.unlockFloor?Infinity:spec.unlockCost}" ${!canUnlock ? 'disabled' : ''}>
                    ${reached < spec.unlockFloor ? `需 F${spec.unlockFloor}` : `${formatNumber(spec.unlockCost)} ₵`}
                   </button>`
            }
          </div>`;
      })
      .join('');

    // Skill branch selector when E2/E3 unlocked
    const hasSing = hasNode(engine.meta, 'skill_singularity');
    const hasDemo = hasNode(engine.meta, 'skill_demolition');
    const skillSwitchHtml = hasSing || hasDemo
      ? `<div class="panel-card">
          <div class="card-title"><span>[E] 主动技能分支</span><span class="mono muted">随时切换</span></div>
          <div class="root-grid">
            <button class="root-btn ${engine.run.activeSkill === 'slowmo' ? 'active' : ''}" data-action="set-skill" data-skill="slowmo">E1 时空缓滞</button>
            <button class="root-btn ${engine.run.activeSkill === 'singularity' ? 'active' : ''}" data-action="set-skill" data-skill="singularity" ${!hasSing ? 'disabled' : ''}>E2 量子奇点</button>
            <button class="root-btn ${engine.run.activeSkill === 'demolition' ? 'active' : ''}" data-action="set-skill" data-skill="demolition" ${!hasDemo ? 'disabled' : ''}>E3 拆迁火炮</button>
          </div>
        </div>`
      : '';

    return `
      <div class="panel-card">
        <div class="card-title"><span>循环弹夹</span><span>${engine.run.unlockedMarbles.length===1?'亮框为下一发':'点击槽位切换球种'}</span></div>
        <div class="mag-grid">${magSlotsHtml}</div>
        <div class="trail-caption"><b>尾迹</b><span data-trail-goal></span></div>
        <div class="trail-shelf">${trails}</div>
      </div>
      ${skillSwitchHtml}
      <div class="panel-card upgrades">
        <div class="card-title"><span>全局升级</span><span data-upgrade-hint></span></div>
        ${upgHtml}
      </div>
      <div class="panel-card">
        <div class="card-title"><span>特种弹珠</span><span class="muted" style="font-size:12px;">解锁后可装配</span></div>
        ${marbleCards}
      </div>`;
  }

  private buildHackTab(engine: GameEngine, selectedFloor: number): string {
    const f = Math.max(1, Math.min(engine.run.maxUnlockedFloor, selectedFloor));
    const def = engine.floors.get(f);
    const rt = engine.floorRuntimes.get(f);
    if (!def || !rt) return '';

    const navHtml = `
      <div class="panel-card" style="display:flex;justify-content:space-between;align-items:center;">
        <button class="chip-btn" data-action="step-floor" ${f===1?'disabled':''} data-floor="${Math.max(1, f - 1)}">▲ 上层</button>
        <div class="mono" style="text-align:center;">
          <div style="font-weight:800;color:${def.biome.primary};">F${String(f).padStart(2, '0')} // ${def.title}</div>
          <div style="font-size:12px;color:#7f95b8;">${def.code}${def.mutators.length ? ` · ${def.mutators.join(', ')}` : ''}</div>
        </div>
        <button class="chip-btn" data-action="step-floor" ${f===engine.run.maxUnlockedFloor?'disabled':''} data-floor="${Math.min(engine.run.maxUnlockedFloor, f + 1)}">下层 ▼</button>
      </div>`;

    if (def.kind === 'boss') {
      const pct = Math.max(0, (rt.bossHp / Math.max(1, rt.bossMaxHp)) * 100);
      return `${navHtml}
        <div class="panel-card">
          <div class="card-title"><span class="danger">☠ 防火墙核心 BOSS 战</span><span class="mono">${rt.bossDefeated ? '已击碎' : `${Math.ceil(rt.bossHp)}/${rt.bossMaxHp}`}</span></div>
          <div class="fever-track" style="height:12px;margin:8px 0;"><div class="fever-fill" style="width:${pct}%"></div></div>
          <div class="upg-desc">弹珠钻过双层旋转装甲缺口撞击核心扣血。重钢球 2×、连穿破城锤 5×、×N聚合球等比加伤！击碎后本轮畅通并计入跃迁光纤。</div>
        </div>`;
    }

    if (def.kind === 'vault' || def.kind === 'zero_g') {
      return `${navHtml}
        <div class="panel-card">
          <div class="card-title"><span class="gold">✦ 深渊奇观层</span></div>
          <div class="upg-desc">${def.kind === 'vault' ? '限时18秒打砖块金库：期间关闭回收槽（不死球），撞碎24枚金砖疯狂洗钱，倒计时结束全军开闸下潜！' : '零重力脉冲星环：重力归零，中央引力星驱动高速轨道互撞狂刷 7-7-7 老虎机与技能充能！'}</div>
        </div>`;
    }

    const meta = GATE_META[def.gateType];
    const h = getOrInitFloorHack(engine.run, f);
    const cap = getFloorHackCap(engine.meta);
    const levels: [number, number, number] = [h.h0, h.h1, h.h2];
    const sum = h.h0 + h.h1 + h.h2;
    const rootThresh = getRootUnlockThreshold(engine.meta);
    const noHacks = engine.run.activeDirective === 'no_hacks';

    const hackRows = ([0, 1, 2] as const)
      .map((slot) => {
        const lv = levels[slot];
        const cost = getFloorHackCost(f, lv, engine.meta);
        const canBuy = !noHacks && lv < cap && engine.run.credits >= cost;
        return `
          <div class="upg-row">
            <div class="upg-info">
              <div class="upg-name">${meta.hackLabels[slot]} <span class="mono emerald">Lv.${lv}/${cap}</span></div>
              <div class="upg-desc">${meta.hackDesc[slot]}</div>
            </div>
            <button class="buy-btn" data-action="buy-hack" data-floor="${f}" data-slot="${slot}" ${!canBuy ? 'disabled' : ''}>
              ${noHacks ? '挑战禁用' : lv >= cap ? 'MAX' : `${formatNumber(cost)} ₵`}
            </button>
          </div>`;
      })
      .join('');

    const rootUnlocked = sum >= rootThresh;
    return `${navHtml}
      <div class="panel-card">
        <div class="card-title">
          <span>有限黑入改造 ${h.pwned ? '<b class="emerald">[100% PWNED]</b>' : ''}</span>
          <span class="mono muted">${sum}/${cap * 3}</span>
        </div>
        ${hackRows}
      </div>
      <div class="panel-card">
        <div class="card-title">
          <span>[ROOT] 终极管线协议 (3选1)</span>
          <span class="mono ${rootUnlocked ? 'emerald' : 'muted'}">${rootUnlocked ? '已解锁' : `需黑入总计 ${rootThresh} 级`}</span>
        </div>
        <div class="root-grid">
          <button class="root-btn ${h.root === 'express' ? 'active' : ''}" data-action="set-root" data-floor="${f}" data-root="${h.root === 'express' ? 'none' : 'express'}" ${!rootUnlocked ? 'disabled' : ''}>
            <b>导流高速管</b><br/><span class="muted" style="font-size:12px;">机关减速<br/>金币-90%</span>
          </button>
          <button class="root-btn ${h.root === 'miner' ? 'active' : ''}" data-action="set-root" data-floor="${f}" data-root="${h.root === 'miner' ? 'none' : 'miner'}" ${!rootUnlocked ? 'disabled' : ''}>
            <b>算力印钞场</b><br/><span class="muted" style="font-size:12px;">收益×4.5+返顶<br/>真洞缩窄</span>
          </button>
          <button class="root-btn ${h.root === 'fission' ? 'active' : ''}" data-action="set-root" data-floor="${f}" data-root="${h.root === 'fission' ? 'none' : 'fission'}" ${!rootUnlocked ? 'disabled' : ''}>
            <b>裂变兵工厂</b><br/><span class="muted" style="font-size:12px;">过洞+0.65×球<br/>机关加速30%</span>
          </button>
        </div>
      </div>`;
  }

  private buildNeuralTab(engine: GameEngine): string {
    const chipLimit = getChipSlotLimit(engine.meta);
    const chipsHtml = CHIP_DEFS.map((c) => {
      const unlocked = engine.meta.unlockedChips.includes(c.id);
      const equipped = engine.meta.equippedChips.includes(c.id);
      return `
        <div class="chip-card ${equipped ? 'equipped' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-weight:800;font-size:12px;color:${c.color};">◈ ${c.name}</span>
            ${
              unlocked
                ? `<button class="buy-btn ${equipped ? 'active-btn' : ''}" data-action="toggle-chip" data-chip="${c.id}" ${!equipped && engine.meta.equippedChips.length >= chipLimit ? 'disabled' : ''}>${equipped ? '已装备' : '装备'}</button>`
                : `<span class="mono muted" style="font-size:12px;">${c.unlockHint}</span>`
            }
          </div>
          <div class="upg-desc" style="margin-top:3px;">${c.desc}</div>
          <div class="upg-desc danger">代价: ${c.drawback}</div>
        </div>`;
    }).join('');

    const branchNames: Record<string, string> = {
      throughput: '吞吐与光纤分支',
      hacker: '黑客与自动化分支',
      fever: '狂热与技能分支',
      core: '核心与芯片槽分支',
    };

    const branchesHtml = (['throughput', 'hacker', 'fever', 'core'] as const)
      .map((branch) => {
        const nodes = NEURAL_NODES.filter((n) => n.branch === branch);
        const cards = nodes
          .map((n) => {
            const owned = engine.meta.neuralNodes.includes(n.id);
            const reqMet = !n.requires || n.requires.every((r) => engine.meta.neuralNodes.includes(r));
            const depthMet = !n.minDeepestFloor || engine.meta.deepestEverFloor >= n.minDeepestFloor;
            const canBuy = !owned && reqMet && depthMet && engine.meta.coreKeys >= n.cost;
            return `
              <div class="node-card ${owned ? 'owned' : !reqMet || !depthMet ? 'locked' : ''}">
                <div>
                  <div style="font-size:12px;font-weight:800;">${n.name}</div>
                  <div class="upg-desc">${n.desc}</div>
                </div>
                <button class="buy-btn ${owned ? 'active-btn' : 'gold-btn'}" data-action="buy-node" data-node="${n.id}" ${!canBuy ? 'disabled' : ''}>
                  ${owned ? '✓ 已激活' : !depthMet ? `需 F${n.minDeepestFloor}` : !reqMet ? '需前置' : `${n.cost} ◆`}
                </button>
              </div>`;
          })
          .join('');
        return `<div class="panel-card"><div class="card-title"><span>${branchNames[branch]}</span></div><div class="branch-grid">${cards}</div></div>`;
      })
      .join('');

    const autoHackerToggle = hasNode(engine.meta, 'auto_hacker')
      ? `<div class="panel-card" style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;font-weight:700;">Auto-Hacker 浅层自动黑入</span>
          <button class="buy-btn ${engine.meta.autoHackerEnabled ? 'active-btn' : ''}" data-action="toggle-autohacker">${engine.meta.autoHackerEnabled ? '运行中' : '已暂停'}</button>
        </div>`
      : '';

    return `
      ${autoHackerToggle}
      <div class="panel-card">
        <div class="card-title"><span class="gold">主板物理芯片 (${engine.meta.equippedChips.length}/${chipLimit} 槽)</span><span class="muted" style="font-size:12px;">热插拔改手感</span></div>
        ${chipsHtml}
      </div>
      ${branchesHtml}`;
  }

  private buildOverclockTab(engine: GameEngine): string {
    const eligible = canOverclock(engine.run);
    const current = getOverclockMultiplier(engine.meta.overclockCount).toFixed(2);
    const next = getOverclockMultiplier(engine.meta.overclockCount + 1).toFixed(2);
    const dirUnlocked = hasNode(engine.meta, 'directives_unlock');

    const dirHtml = DIRECTIVE_DEFS.map((d) => {
      const done = engine.meta.completedDirectives.includes(d.id);
      const active = engine.run.activeDirective === d.id;
      return `
        <div class="chip-card ${done ? 'equipped' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="mono" style="font-weight:800;font-size:12px;color:${done ? '#29ffa3' : '#ff4fd8'};">[${d.code}] ${d.name} ${done ? '✓' : ''}</span>
            <button class="buy-btn" data-action="start-dir" data-dir="${d.id}" ${!dirUnlocked || active ? 'disabled' : ''}>
              ${active ? '进行中' : !dirUnlocked ? '需星图解锁' : '启动挑战'}
            </button>
          </div>
          <div class="upg-desc" style="margin-top:4px;"><b>规则:</b> ${d.rules}</div>
          <div class="upg-desc emerald"><b>奖励:</b> ${d.rewardDesc}</div>
        </div>`;
    }).join('');

    return `
      <div class="panel-card">
        <div class="card-title"><span class="gold">⚡ 系统软超频 (Soft Overclock)</span><span class="mono">第 ${engine.meta.overclockCount} 周目</span></div>
        <div class="upg-desc" style="line-height:1.5;margin-bottom:8px;">
          超频收益倍率 <b class="emerald">×${current} → ×${next}</b><br/>
          本轮抵达 F05 后可超频一次。超频会重置本轮数据币、军备和楼层改造，回到 F01。<b>保留</b>密钥、星图、芯片、成就与荣耀殿堂。
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:8px;cursor:pointer;">
          <input type="checkbox" data-setting="reroll-seed" ${this.rerollSeedChecked ? 'checked' : ''}/>
          <span>超频时重新随机深井种子 (当前 #${engine.meta.worldSeed})</span>
        </label>
        <button class="buy-btn gold-btn" style="width:100%;padding:8px;" data-action="trigger-overclock" ${!eligible ? 'disabled' : ''}>
          ${eligible ? '执行软超频 · 永久倍率 ×'+next : '本轮抵达 F05 后可超频'}
        </button>
      </div>
      <div class="panel-card">
        <div class="card-title"><span>超频变异挑战协议 (Directives)</span><span class="mono">${engine.meta.completedDirectives.length}/3</span></div>
        ${dirHtml}
      </div>
      <div class="panel-card">
        <div class="card-title"><span>终局里程碑灯塔</span></div>
        <div class="upg-desc">
          • <b>F50 主脑外壳</b>：${engine.meta.f50Cleared ? '<span class="emerald">✓ 已击破 (第一结局达成)</span>' : `未击破 (当前纪录 F${engine.meta.deepestEverFloor})`}<br/>
          • <b>F100 赛博奇点</b>：${engine.meta.f100Cleared ? '<span class="gold">♛ 已击破 (真结局达成)</span>' : `未击破 (距离 ${Math.max(0, 100 - engine.meta.deepestEverFloor)} 层)`}
        </div>
      </div>`;
  }

  private buildArchiveTab(engine: GameEngine): string {
    const hof = engine.telemetry.hallOfFame.length
      ? engine.telemetry.hallOfFame
          .slice(0, 8)
          .map(
            (r, i) => `
          <div class="upg-row">
            <div class="upg-info">
              <div class="upg-name gold">#${i + 1} ♛ ${this.escapeHtml(r.codename)}</div>
              <div class="upg-desc">抵达 F${String(r.maxFloor).padStart(2, '0')} · 连穿 ×${r.pierceStreak} · ${MARBLE_SPECS[r.marbleType].name}</div>
            </div>
          </div>`,
          )
          .join('')
      : '<div class="upg-desc">尚未诞生天选之球（单球连续快速穿透 ≥8 层自动封王登榜）。</div>';

    const resetArmed = Date.now() < this.hardResetArmedUntil;
    return `
      <div class="panel-card">
        <div class="card-title">画面与操作</div>
        <label class="setting-row">绘卷主题 · 月下狐火
          <input type="checkbox" ${engine.settings.illustrated!==false?'checked':''} data-setting="illustrated">
        </label>
        <label class="setting-row">
          <span>同屏弹珠上限 (<b id="max-count" class="mono cyan">${engine.settings.maxActiveMarbles}</b>)</span>
          <input type="range" min="80" max="240" step="10" value="${engine.settings.maxActiveMarbles}" data-setting="maxMarbles" />
        </label>
        <div class="upg-desc" style="margin-bottom:6px;">超过上限后，新弹珠将合并为带倍率的聚合球。</div>
        <label class="setting-row">
          <span>音效音量 (<b id="volume-label" class="mono">${Math.round(engine.settings.volume * 100)}%</b>)</span>
          <input type="range" min="0" max="100" step="5" value="${Math.round(engine.settings.volume * 100)}" data-setting="volume" />
        </label>
        <label class="setting-row">
          <span>怒气蓄满时自动开启狂热</span>
          <input type="checkbox" ${engine.settings.autoFever ? 'checked' : ''} data-setting="autoFever" />
        </label>
        <label class="setting-row">
          <span>关闭屏幕震动</span>
          <input type="checkbox" ${engine.settings.reduceShake ? 'checked' : ''} data-setting="reduceShake" />
        </label>
        <label class="setting-row">
          <span>减弱全屏闪光</span>
          <input type="checkbox" ${engine.settings.reduceFlash ? 'checked' : ''} data-setting="reduceFlash" />
        </label>
      </div>
      <div class="panel-card">
        <div class="card-title">深井主局存档</div>
        <div class="upg-desc">离线超过 10 秒后，按近期每秒产出的 50% 结算，最多 8 小时。首通奖金和离线收入不计入产出。试炼纪录单独保存在本机。</div>
        <textarea id="save-json-io" aria-label="存档 JSON" rows="3" placeholder="在这里粘贴存档 JSON"></textarea>
        <div class="save-actions">
          <button class="buy-btn" data-action="export-save">复制存档</button>
          <button class="buy-btn" data-action="import-save">导入存档</button>
        </div>
      </div>
      <div class="panel-card">
        <div class="card-title">深井记录</div>
        <div class="stats-card">
          ${['本轮深度','最深纪录','累计投珠','最高连击','累计穿洞','拍台穿洞','擦边','内鬼','假洞','风 / 闸'].map(label=>`<span>${label}<b data-stat>0</b></span>`).join('')}
        </div>
        <div class="card-title"><span class="gold">天选之球</span></div>
        ${hof}
        <button id="btn-reset" class="buy-btn ${resetArmed?'confirming':''}" data-action="hard-reset">
          ${resetArmed?'再点一次清除主局进度':'清除深井主局并重新开始'}
        </button>
      </div>`;
  }

  private handleTabClick(e: Event): void {
    const engine = this.engineRef;
    if (!engine) return;
    const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if(action==='trail'){
      const i=Number(btn.dataset.id),t=TRAILS[i];
      if(!t)return;
      if(!canWear(engine.telemetry,i)){
        this.showToast(t.name+' · 待解锁',t.goal+' '+engine.telemetry[t.key]+'/'+t.need+(t.key==='nudgeShots'?'，每次拍台最多计一次':''));
      }else if(engine.chooseTrail(i)){
        this.callbacks.onPurchase();this.refreshGoals(engine);this.pushTicker('已换上「'+t.name+'」尾迹');
      }
      return;
    }
    if (action === 'cycle-mag') {
      const slot = Number(btn.dataset.slot);
      const cur = engine.run.magazine[slot];
      const unlocked = engine.run.unlockedMarbles;
      if (unlocked.length===1) {
        this.elTabContent.querySelector('[data-action="unlock-marble"]')?.scrollIntoView({block:'center'});
        this.pushTicker('解锁特种弹珠后，点击任意槽位切换球种');
        return;
      }
      const next = unlocked[(unlocked.indexOf(cur) + 1) % unlocked.length];
      engine.setMagazine(slot, next);
    } else if (action === 'buy-upg') {
      const id = btn.dataset.id as RunUpgradeId;
      if(engine.buyUpgrade(id)) {
        this.callbacks.onPurchase();
        this.pushTicker(`${UPGRADE_META.find(u=>u.id===id)!.name} 已升至 Lv.${engine.run.upgrades[id]}`);
      }
    } else if (action === 'unlock-marble') {
      const t = btn.dataset.type as MarbleType;
      if (engine.unlockMarble(t)) {
        this.showToast(`解锁特种弹珠: ${MARBLE_SPECS[t].name}`, engine.run.magazine.includes(t)?'已装入循环弹夹，点击槽位可调整顺序':'点击弹夹槽位装配新弹珠');
      }
    } else if (action === 'set-skill') {
      engine.setActiveSkillBranch(btn.dataset.skill as SkillBranch);
    } else if (action === 'step-floor') {
      this.callbacks.onSelectFloor(Number(btn.dataset.floor));
    } else if (action === 'buy-hack') {
      const f = Number(btn.dataset.floor);
      const slot = Number(btn.dataset.slot) as 0 | 1 | 2;
      if(engine.buyHack(f, slot)) this.callbacks.onPurchase();
    } else if (action === 'set-root') {
      const f = Number(btn.dataset.floor);
      const root = btn.dataset.root as RootProtocol;
      engine.setFloorRoot(f, root);
    } else if (action === 'buy-node') {
      const id = btn.dataset.node as NeuralNodeId;
      if (engine.buyNode(id)) {
        const def = NEURAL_NODES.find((n) => n.id === id);
        if (def) this.showToast(`深网节点已激活: ${def.name}`, def.desc);
      }
    } else if (action === 'toggle-chip') {
      engine.toggleChip(btn.dataset.chip as ChipId);
    } else if (action === 'toggle-autohacker') {
      engine.meta.autoHackerEnabled = !engine.meta.autoHackerEnabled;
    } else if (action === 'trigger-overclock') {
      if (!engine.overclock(this.rerollSeedChecked)) return;
      this.callbacks.onRestart();
      this.showToast('系统软超频完成!', `第 ${engine.meta.overclockCount} 周目启动，永久倍率提升`, 'boss');
    } else if (action === 'start-dir') {
      const dirId = btn.dataset.dir as DirectiveId;
      engine.beginDirective(dirId);
      this.callbacks.onRestart();
      const def = DIRECTIVE_DEFS.find((d) => d.id === dirId);
      if (def) this.showToast(`挑战协议启动: ${def.code}`, def.rules, 'warn');
    } else if (action === 'export-save') {
      const json = serializeSave(engine.exportSaveData());
      const ta = document.getElementById('save-json-io') as HTMLTextAreaElement | null;
      this.saveDraft=json;
      if (ta) { ta.value = json; ta.select(); }
      if(navigator.clipboard) {
        void navigator.clipboard.writeText(json)
          .then(()=>this.showToast('存档已复制','也可以在档案文本框中查看'))
          .catch(()=>this.showToast('存档已导出','请手动复制文本框里的存档'));
      } else this.showToast('存档已导出','请手动复制文本框里的存档');
      return;
    } else if (action === 'import-save') {
      const ta = document.getElementById('save-json-io') as HTMLTextAreaElement | null;
      if (!ta?.value.trim()) {
        this.showToast('请先粘贴存档','导入需要完整的存档 JSON','warn');
        return;
      } else {
        const parsed = tryParseImportSave(ta.value);
        if (!parsed) {
          this.showToast('存档导入失败', 'JSON 格式无效，当前游戏进度未被修改', 'warn');
        } else {
          this.callbacks.onReplaceSave(serializeSave(parsed));
          this.showToast('存档导入成功', `已恢复至纪录 F${parsed.meta.deepestEverFloor}`);
        }
      }
    } else if (action === 'hard-reset') {
      const now = Date.now();
      if (now < this.hardResetArmedUntil) {
        this.hardResetArmedUntil = 0;
        this.callbacks.onHardReset();
        return;
      }
      this.hardResetArmedUntil = now + 5000;
      btn.classList.add('confirming');
      btn.textContent='再点一次清除主局进度';
      this.showToast('确认清除主局进度？', '5 秒内再次点击将清除深井存档，保留限珠试炼纪录', 'warn');
      return;
    }

    this.lastTabHtml = '';
    this.update(this.engineRef!, this.selectedFloorRef);
  }

  private handleTabInput(e: Event): void {
    const engine = this.engineRef;
    if (!engine) return;
    const input = e.target as HTMLInputElement | null;
    if(input?.id==='save-json-io') this.saveDraft=input.value;
    if (!input || !input.dataset.setting) return;
    if (input.dataset.setting === 'maxMarbles') {
      engine.settings.maxActiveMarbles = Math.max(80, Math.min(240, Number(input.value)));
      document.getElementById('max-count')!.textContent=input.value;
    } else if (input.dataset.setting === 'volume') {
      engine.settings.volume = Math.max(0, Math.min(1, Number(input.value) / 100));
      document.getElementById('volume-label')!.textContent=input.value+'%';
      this.callbacks.onSettingsChanged();
    }
  }

  private handleTabChange(e: Event): void {
    const engine = this.engineRef;
    if (!engine) return;
    const input = e.target as HTMLInputElement | null;
    if (!input || !input.dataset.setting) return;
    const s = input.dataset.setting;
    if (s === 'illustrated') {engine.settings.illustrated=input.checked;this.callbacks.onSettingsChanged();}
    else if (s === 'autoFever') engine.settings.autoFever = input.checked;
    else if (s === 'reduceShake') engine.settings.reduceShake = input.checked;
    else if (s === 'reduceFlash') engine.settings.reduceFlash = input.checked;
    else if (s === 'reroll-seed') this.rerollSeedChecked = input.checked;
  }
}
