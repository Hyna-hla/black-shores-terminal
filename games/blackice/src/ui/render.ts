import { ACHIEVEMENTS, ASCENSION_UPGRADES, CYBER_UPGRADES, GHOST_TABLES, HACKS, VENUES } from '../data/content';
import { formatDuration, formatInt, formatNum as n, formatNum, formatPercent, isRedSuit, rankLabel, suitSymbol } from '../engine/format';
import { DECK_SUITS, type GameEngine } from '../engine/game';
import { computeDeckOdds, evaluateHand } from '../engine/poker';
import { RELICS, TACTICS, handLimit, has } from '../engine/trial';
import type { DeckCard, Suit, GameState } from '../types';
import { GATES, LEVELS, armorLimit, gateAt, masteryLevel, trainingAt } from '../engine/mastery';
import { nearGate, trainingLine, trainingPanel } from './training';
import { BACKS, PAGES } from '../engine/album';
import { ASSETS, getBossPortraitUrl } from './portraits';
import { HACK_ICONS, ICONS, renderEcgWaveformSvg, renderLuxuryCardFace, renderPotChipsHtml } from './visuals';

const esc = (s:string) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const tabList = [
  ['cyberware','义体',ICONS.bolt],['ghosts','分桌',ICONS.server],['deck','牌库',ICONS.cards],
  ['venues','场馆',ICONS.crown],['ascension','飞升',ICONS.ascend],['archives','牌谱与成就',ICONS.trophy],
];
const mottos = ['看牌容易，看人难。','你听见的心跳，是我放给你听的。','再加一次。我等得起。','你的每一步，都有记录。','第三轮，才算入席。','我见过你手里的每一种未来。'];
const names = ['铁锈巷','霓虹夜市','义体黑市','黑冰金库','轨道贵宾厅','奇点终局'];
const controls = ['扫描','破译','换牌','干扰','覆写'];
const hotkeys = ['Q','W','E','R','T'];
function trialRule(s:GameState) {
  if(s.trial && s.currentVenue===4)return '进入第三轮时单注翻倍。';
  if(s.trial && s.currentVenue===3)return '首道协议少耗 25% 带宽，后续每次多耗 12。';
  return VENUES[s.currentVenue].modifierDesc;
}
const delta = (num:number) => (num>0?'+':'') + n(num);
const dis = (when:boolean) => when ? 'disabled' : '';
const lotus = `<svg viewBox="0 0 60 60" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M30 1L58 30 30 59 2 30ZM30 7L39 24 53 30 37 37 30 53 23 37 7 30 21 24Z"/><path d="M30 15C26 21 17 24 17 32Q20 40 29 34L26 42H34L31 34Q40 40 43 32C43 24 34 21 30 15Z" fill="currentColor"/><path d="M6 12L18 18 12 6M54 12L42 18 48 6M6 48L18 42 12 54M54 48L42 42 48 54"/></svg>`;
type Overlay = 'training'|'settings'|'rules'|'offline'|'menu'|'modes'|'history'|'reward'|'result'|'auto'|'tactics'|'draft'|'protocols'|'relics';
type Tab = GameState['activeTab'];

export class GameUI {
  selectedCardUid: string | null = null;
  selectedHand = -1;
  targetSuit: Suit = 'S';
  activeModal: Overlay | null = null;
  offlineReport: null | { seconds: number; credits: number; shards: number } = null;
  private lastTabKey = '';
  private lastDeckSig = '';
  private lastPanelSig = '';
  private elDockBody!: HTMLElement;
  private dialog: HTMLDialogElement;
  private lastOverlay: Overlay|null = null;
  private html = new Map<string,string>();
  private toastId = 0;
  private lastRound?: GameState['round'];
  private lastPhase = '';
  private lastHistory = 0;
  private lastVenue = -1;
  private needle: HTMLElement;
  private root: HTMLElement;
  engine: GameEngine;
  hasTrial = false;
  best = 0;

  constructor(root:HTMLElement,engine:GameEngine) {
    this.root=root;
    this.engine=engine;
    root.style.setProperty('--back', `url("${ASSETS.cardBack}")`);
    root.innerHTML = `
      <div class="world" aria-hidden="true"><img id="scene" alt=""><div class="rain"></div></div>
      <header class="top">
        <button class="brand" data-action="modes" aria-label="黑冰金花，选择模式">${lotus}<span>黑冰金花<small>BLACK ICE</small></span></button>
        <div class="top-nav" id="mode"></div>
        <div class="resources" id="money"></div>
        <div class="tools">
          <button data-action="history" aria-label="牌局记录" title="牌局记录">${ICONS.wave}</button>
          <button data-action="rules" aria-label="玩法说明" title="玩法说明">${ICONS.book}</button>
          <button data-action="toggle-mute" id="sound" aria-label="音效"></button>
          <button data-action="settings" title="设置与存档" aria-label="设置与存档">${ICONS.sliders}</button>
        </div>
      </header>
      <main>
        <section class="opponent">
          <div class="portrait" id="portrait"></div>
          <div id="boss-info"></div>
          <div class="vitals" id="vitals"></div>
        </section>
        <section class="arena">
          <div class="rival">
            <div id="ai-hand" class="fan"></div><div id="ai-line"></div>
          </div>
          <div class="center" id="center" aria-live="polite"></div>
          <div class="self">
            <div class="fan" id="my-hand"></div>
            <div id="my-line"></div><div id="extra"></div>
          </div>
        </section>
        <section class="side"><div id="route"></div><div id="contract"></div><div id="bonus"></div></section>
      </main>
      <nav id="nav" aria-label="养成菜单"></nav>
      <div class="tray">
        <div id="reactor"><button class="clock" data-action="overclock" title="按空格超频，指针进入金区时暴击">
          <span id="combo"></span><i class="track"><i id="sweet"></i><i id="needle"></i></i>
          <i class="heat" id="heat"></i>
        </button></div>
        <div class="actions"><div id="left-btns"></div>
          <button class="primary" id="primary" data-action="main"></button>
          <div id="right-btns"></div>
        </div>
        <div id="hacks"></div>
      </div>
      <div class="toast" role="status" id="toast"></div>
      <div id="storage-error"></div>
      <dialog id="overlay" aria-labelledby="modal-title"></dialog>`;
    this.dialog = this.q('overlay') as HTMLDialogElement;
    this.needle = this.q('needle');
    this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close()});
    this.dialog.addEventListener('click',e=>{
      if (e.target === this.dialog) {
        const b=this.dialog.getBoundingClientRect();
        if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)this.close();
      }
    });
  }
  private q(id:string) {return document.getElementById(id)!}
  private patch(id:string,html:string) {
    if (this.html.get(id)===html) return;
    this.q(id).innerHTML=html;
    this.html.set(id,html);
  }
  toast(text:string) {
    const el=this.q('toast');
    el.textContent=text;
    el.classList.add('visible');
    clearTimeout(this.toastId);
    this.toastId=window.setTimeout(()=>el.classList.remove('visible'),1800);
  }
  open(name:Overlay,tab?:Tab){
    if(tab) this.engine.state.activeTab=tab;
    this.activeModal=name;
    this.engine.autoPaused=true;
    this.render();
  }
  close(){
    this.engine.autoPaused=false;
    this.activeModal=null;
    this.render();
  }
  switchEngine(engine:GameEngine) {
    this.engine=engine;
    this.lastHistory=engine.state.stats.totalHands;
    this.selectedCardUid=null;
    this.lastRound=undefined;
    this.close();
  }
  updateFastVisuals(){
    if(!this.engine.state.trial) this.needle.style.transform=`translateX(${(this.engine.getReactorNeedle()*100).toFixed(2)}%)`;
  }
  render(){
    const e=this.engine,s=e.state,r=s.round,v=e.getVenue(),t=s.trial;
    const fresh=this.lastRound!==r;
    if(fresh) this.selectedHand=-1;
    const newResult = this.lastPhase==='betting' && r.phase==='settled' && this.lastHistory!==s.stats.totalHands;
    this.lastHistory=s.stats.totalHands;
    this.lastRound=r;
    this.lastPhase=r.phase;
    this.root.classList.toggle('motion-off',s.settings.reduceMotion);
    this.root.classList.toggle('fever',s.feverTimeLeft>0);
    this.root.classList.toggle('trial',!!t);
    this.root.dataset.phase=r.phase;
    if(this.root.dataset.skin!==String(s.cardBack))this.root.dataset.skin=String(s.cardBack);

    this.patch('mode',`<button data-action="modes" class="mode">${t?t.daily?'每日试炼':'六门试炼':'自由牌局'} <i>⌄</i></button>${t?'':'<button class="trial-link" data-action="modes">'+ICONS.crown+(this.hasTrial?'继续试炼':'六门试炼')+'</button>'}`);
    const creditRate=e.getTotalGhostCps();
    this.patch('money',`<span class="gold">${ICONS.chip}<b>${n(s.credits)}</b> <small>CR</small>${creditRate?`<small>+${n(creditRate)}/s</small>`:''}</span>
      <span class="ice">${ICONS.bolt}<b>${Math.floor(s.bandwidth)}</b><small>/ ${s.maxBandwidth} BW</small></span>
      ${t?`<span>积分 <b>${t.score}</b></span>`:`<span class="shards">${ICONS.prism}<b>${n(s.dataShards)}</b><small>DS</small></span>
      <span class="cores">${ICONS.ascend}<b>${n(s.blackIce)}</b><small>BIC</small></span>`}`);
    this.patch('sound',s.settings.muted?ICONS.soundOff:ICONS.soundOn);
    if(this.lastVenue!==v.index) {
      if(Math.floor(this.lastVenue/2)!==Math.floor(v.index/2)) (this.q('scene') as HTMLImageElement).src=ASSETS.scenes[Math.floor(v.index/2)];
      this.root.dataset.hall=String(Math.floor(v.index/2));
      this.root.style.setProperty('--shift',['0','-50','0','118','0','55'][v.index]+'deg');
      this.patch('portrait',`<img src="${getBossPortraitUrl(v.index)}" alt="${v.bossName}"><div class="print">${v.bossTitle}</div><h1>${v.bossName}</h1>`);
      this.lastVenue=v.index;
    }
    const defeated=!!r.outcome?.bossCleared;
    const hp=defeated?0:s.bossRemaining[v.index];
    const max=defeated&&!t ? Math.round(v.bossBankroll*(1+Math.max(0,s.winsByVenue[v.index]-1)*.35)):e.getBossMax();
    const floor=armorLimit(s), g=nearGate(s);
    this.patch('boss-info',`<div class="hp-title"><span>${defeated?'已击穿':s.winsByVenue[v.index]&&!t?'赏金 '+(s.winsByVenue[v.index]+1)+' 层':'对手耐力'}</span><span><b>${hp}</b> / ${max}</span></div><div class="hp"><div style="width:${100*hp/max}%"></div>${floor?'<i class="plating" style="width:'+100*Math.min(hp,floor)/max+'%"></i>':''}</div>`);
    this.patch('vitals',`<div class="ecg">${renderEcgWaveformSvg(r.tell)}<b>${r.tell.bpm} <small>BPM</small></b><span>压力 ${r.tell.stress}%</span></div>
      ${g && r.phase!=='betting' ? trainingLine(s,g) : `<div class="read ${r.tell.intentHint}">${r.phase==='idle'?mottos[v.index]:r.phase==='settled'?this.comment():esc(r.tell.signalText)}</div>`}`);
    this.renderTable(fresh);
    this.renderSide();
    this.renderBar();
    if(newResult) {
      this.collectEffect();
      if(r.outcome?.bossDamage && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.q('portrait').animate?.(s.settings.reduceMotion?[]:[{filter:'brightness(1.5)',transform:'translateX(-4px)'},{filter:'none',transform:'none'}],250);
      if(t && t.status!=='playing') this.activeModal=t.status==='draft'?'draft':'result';
      const train=r.outcome?.training;
      const level=masteryLevel(s.mastery);
      if(train && masteryLevel(s.mastery-train.xp)!==level) {
        const broken=GATES.some(x=>x.level===level);
        this.toast((train.shortcut?'技巧突破':broken?'护甲击破':'破甲升级')+' · Lv.'+level+(broken?'　关底伤害翻倍':'　胜局伤害 +'+level*2));
        if(!s.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          this.q('boss-info').animate([{filter:'brightness(1)'},{filter:'brightness(2.1)',scale:1.06},{filter:'none',scale:1}],{duration:460});
      } else if(train?.skill && g) this.toast('技巧达成　'+s.technique[g.slot]+' / '+g.count);
      else if(floor && hp<=floor && r.outcome?.bossDamage) this.toast('触发护甲 · 点「护甲锁定」查看突破方法');
      else if(!t && r.manual && r.outcome?.winner!=='fold_player' && s.stamps>0 && s.stamps%5===0) this.toast('集齐五枚印记 · 可领取连庄赏金');
      else if(r.outcome?.discoveries?.length){
        const count=r.outcome.discoveries.length;
        const skin=BACKS.find(b=>b.need>s.album.length-count&&b.need<=s.album.length);
        this.toast(skin?'新牌背 · '+skin.name+'　可在「牌谱与成就」换装':'牌谱收录 · '+PAGES.filter(p=>r.outcome!.discoveries!.includes(p.id)).map(p=>p.name).join(' / '));
      }
    }
    if(this.q('storage-error').textContent!==e.storageIssue)this.q('storage-error').textContent=e.storageIssue;
    this.renderModal();
  }

  private comment() {
    const s=this.engine.state,o=s.round.outcome!;
    if(o.bossCleared && !s.trial && s.winsByVenue[s.currentVenue]===1) return ['已开放牌库改造。','黑市的门开了。','量子锻造已解锁。','飞升产量提升 25%。','狂热充能提升 40%。','奇点王座，归你了。'][s.currentVenue];
    if(o.bossCleared) return '拿好你的战利品。下次再见。';
    if(!s.trial&&s.credits<this.engine.getVenue().ante*5){
      if(s.stamps>=5)return '有五枚印记，先领筹码补给。';
      if(s.credits<this.engine.getVenue().ante)return '按空格超频，能补回底注。';
      if(o.winner==='ai'&&s.round.playerPeeked)return '不看牌直接比，比牌费减半。';
    }
    if(o.winner==='fold_player') return '知道什么时候停手，也是一门手艺。';
    if(o.winner==='fold_ai') return '这把算你的。';
    if(o.winner==='ai') return ['还来吗？我手正热。','你信了。','这手，在我的计算之内。','偏差已修正。','筹码不嫌多。','结局没有改变。'][s.currentVenue];
    return ['好手气。敢再来一把吗？','这次，算你看穿我了。','意料之外。','重新审计。','下次，赌大一点。','又多了一种未来。'][s.currentVenue];
  }

  private renderTable(fresh:boolean) {
    const e=this.engine,s=e.state,r=s.round,v=e.getVenue(),o=r.outcome;
    const betting=r.phase==='betting';
    const renderCards=(cards:DeckCard[],ai:boolean)=>{
      const id=ai?'ai-hand':'my-hand';
      const el=this.q(id);
      if (!el.childElementCount) el.innerHTML=[0,1,2].map(i=>`<div class="slot" style="--i:${i}"><div class="inner"><div class="face back"></div><div class="front-slot"></div></div></div>`).join('');
      for(let i=0;i<3;i++){
        const slot=el.children[i] as HTMLElement,c=cards[i],front=slot.querySelector<HTMLElement>('.front-slot')!;
        const show = c && (!!o || (ai?r.revealedAiIndices.includes(i):r.playerPeeked));
        const tag = show ? c.uid+c.mod+c.rank+c.suit : '-';
        if (front.dataset.tag!==tag) {
          front.innerHTML=show?renderLuxuryCardFace(c,ai):'';
          front.dataset.tag=tag;
          slot.classList.toggle('shown',!!show);
        }
        const select=!ai && betting && r.playerPeeked && e.isHackUnlocked('swap') && r.swapUsedCount < e.maxSwaps();
        const peek=!ai && betting && !r.playerPeeked;
        slot.classList.toggle('selected',select && this.selectedHand===i);
        if (peek || select) {
          slot.dataset.action=peek?'peek':'pick-hand';
          slot.dataset.index=String(i);
          slot.title=peek?'点开手牌':'选中后使用换牌';
          slot.tabIndex=0;
          slot.setAttribute('role','button');
          slot.setAttribute('aria-label',peek?'看牌':`选择第 ${i+1} 张牌${rankLabel(c.rank)}${suitSymbol(c.suit)}`);
        } else {
          delete slot.dataset.action;
          slot.removeAttribute('role');
          slot.removeAttribute('aria-label');
          slot.removeAttribute('title');
          slot.removeAttribute('tabindex');
        }
        if(fresh && betting && !s.settings.reduceMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches){
          slot.animate([{translate:'75px -56px',opacity:0,rotate:'17deg'},{translate:'0 3px',opacity:1,rotate:'0deg',offset:.82},{translate:'0 0',opacity:1}],{delay:45*i+(ai?0:75),duration:285,easing:'ease-out',fill:'backwards'});
        }
      }
    };
    renderCards(r.aiCards,true);
    renderCards(r.playerCards,false);
    const aiLabel = o ? esc(o.aiEval.label) : r.tellDecoded ? '破译 · '+evaluateHand(r.aiCards).label : esc(r.aiLastAction);
    this.patch('ai-line',`<span>${aiLabel}${r.jammerActive && betting?' · 干扰中':''}</span>`);
    const myLabel=o?esc(o.playerEval.label):betting?r.playerPeeked?evaluateHand(r.playerCards).label:'闷牌 · 奖金 ×'+n(e.getBlindMultiplier()):'不看牌，跟注半价';
    const offset = this.selectedHand;
    this.patch('my-line', `<b>${myLabel}</b>${betting && r.playerPeeked && e.isHackUnlocked('swap') && r.swapUsedCount < e.maxSwaps()?`<span>${offset>=0?'已选第 '+(offset+1)+' 张 · 点换牌':'点选一张可换牌'}</span>`:r.phase!=='idle'?`<span>投入 ${n(r.playerInvested)} CR</span>`:''}`);
    if(o){
      const win=o.winner==='player'||o.winner==='fold_ai';
      const floor=armorLimit(s);
      const blocked=floor && s.bossRemaining[v.index]<=floor;
      const camp=trainingAt(s);
      const train=o.training;
      const kept=!s.trial&&r.manual&&o.winner!=='fold_player'
        ?[train?.xp?'熟练度 +'+train.xp:'','印记 +1',o.discoveries?.length?'牌谱 +'+o.discoveries.length:''].filter(Boolean).join(' · '):'';
      const finale=o.bossCleared && v.index===5 && !s.trial && s.winsByVenue[v.index]===1;
      const progress=finale?'奇点王座 · 查看战果':blocked||camp ? `${blocked?'护甲锁定':'加速练级'} · ${train?'熟练度 +'+train.xp:'手动对局可练级'}${train?.skill?' · 技巧 +1':''}`:'';
      this.patch('center',`<button class="verdict ${win?'victory':'defeat'}" data-action="result">
        <small>${finale?'六馆制霸':o.bossCleared?'击败 '+v.bossName:esc(o.headline)}</small>
        <strong>${delta(o.netDelta)} <em>CR</em></strong>
        <span>${progress||(o.bossDamage?`耐力 −${o.bossDamage}${o.bounty?' · '+esc(o.bounty):''}${o.shardsEarned?'  /  +'+o.shardsEarned+' DS':''}`:kept||'查看本手')}　›</span></button>`);
    }else if(betting){
      this.patch('center',`<div class="pot"><small>第 ${r.roundNum} / 5 轮　·　底池</small>
        <div class="amount">${renderPotChipsHtml(r.pot,v.ante)}<strong>${n(r.pot)} <em>CR</em></strong></div>
        <span>${r.precision?'精准发牌 · 伤害 +4　':''}单注 ${n(r.currentStake)}　·　对方投入 ${n(r.aiInvested)}</span></div>`);
    }else this.patch('center',`<div class="table-name"><small>SECTOR　0${v.index+1}</small><strong>${names[v.index]}</strong>
        <span>底注 ${n(v.ante)} CR　·　${v.modifierLabel}</span></div>`);
  }

  private renderSide() {
    const e=this.engine,s=e.state,t=s.trial,r=s.round,v=e.getVenue(),task=TACTICS[s.contractChoice],playing=r.phase==='betting';
    const next=!playing && !t && s.highestUnlockedVenue>v.index;
    const g=gateAt(s), camp=trainingAt(s), floor=armorLimit(s);
    const blocked=floor>0 && s.bossRemaining[v.index]<=floor;
    const target=g??camp;
    const pending=target && s.mastery<LEVELS[target.level];
    const title=pending && target ? blocked?'护甲锁定':camp?'加速练级':'破甲 Lv.'+target.level:v.name;
    const explain=pending && target ? `还差 ${LEVELS[target.level]-s.mastery} 点熟练度。${g?'技巧 '+s.technique[g.slot]+'/'+g.count+' · '+g.goal+'。':'手动对局每手额外 +1。'}`:trialRule(s);
    this.patch('route',`<button class="route" data-action="${t?'relics':target?'training':'tab'}" data-tab="venues">
      <small>${t?'第 '+(v.index+1)+' 门　·　还剩 '+(handLimit(s)-t.stageHands)+' 手':target?'第 '+(target.index+1)+' 关 · 突破方法':'场馆进度　'+s.venuesCleared.filter(Boolean).length+' / 6'} <i>›</i></small>
      <div class="nodes">${VENUES.map(x=>`<i class="${x.index===v.index?'here':s.venuesCleared[x.index]?'done':''} ${!t&&(x.index+1)%3===0?'checkpoint':''}"></i>`).join('')}</div>
      <b>${title}</b><span>${explain}</span></button>
      ${blocked && !playing && v.index<=s.highestUnlockedVenue?`<button class="route-next camp-link" data-action="select-venue" data-index="${v.index-1}">去${v.index===2?'夜市':'贵宾厅'}练级 →</button>`:''}
      ${next?`<button class="route-next" data-action="select-venue" data-index="${v.index+1}">前往${names[v.index+1]} →</button>`:''}`);
    this.patch('contract',`<button class="contract" data-action="tactics"><span class="suit">${task.mark}</span><span><small>${playing?'本手战术':'选择战术'}　<i>›</i></small>
      <b>${task.name}</b><span>${task.goal}　<em>+${task.bonus+(has(s,'bounty')?10:0)} 伤害</em></span></span></button>`);
    const filled=Math.min(5,s.stamps);
    this.patch('bonus', t?`<button class="prizes" data-action="relics"><small>已获强化 · ${t.relics.length}　›</small>
      <div class="badges">${t.relics.map(id=>ICONS[RELICS.find(x=>x.id===id)!.icon]).join('') || '击败对手后，三选一'}</div></button>`:
      `<button class="prizes ${filled===5?'ready':''}" data-action="reward"><small>连庄赏金 <i>${filled} / 5</i></small>
      <div class="stamps">${[0,1,2,3,4].map(i=>`<span class="${i<filled?'got':''}">${lotus}</span>`).join('')}</div>
      <span>${filled===5?`${playing?'局后可领':'领取奖励'} ×${Math.floor(s.stamps/5)}　›`:'还差 '+(5-filled)+' 手，选奖励'}</span></button>`);
    const auto=s.settings.autoDeal || s.settings.autoPlayMode!=='off';
    this.patch('nav',t ? `<button data-action="modes">${ICONS.crown} 试炼菜单</button><button data-action="relics">${ICONS.prism} 强化</button><button data-action="history">${ICONS.book} 战绩</button>`:
      tabList.map(([tab,title,icon])=>`<button data-action="tab" data-tab="${tab}" class="${(tab==='venues'&&next)||(tab==='ascension'&&e.getPendingBlackIce()>=1)|| (tab==='deck'&&s.dataShards>=e.getSurgeryCost('purge'))?'lit':''}">${icon}${title}</button>`).join('')+
      (e.getUpgradeLevel('auto_dealer')?`<button data-action="${auto?'stop-auto':'auto'}" class="${auto?'gold':''}">${auto?'停托管':'托管'}</button>`:''));
  }
  private renderBar() {
    const e=this.engine,s=e.state,r=s.round,t=s.trial,betting=r.phase==='betting';
    const paid=(a:number)=>n(Math.min(a,s.credits));
    const btn=(action:string,label:string,price:string,key:string,disabled=false)=>`<button data-action="${action}" ${dis(disabled)}><span>${label} <kbd>${key}</kbd></span>${price?`<small>${price}</small>`:''}</button>`;
    const dealCost=e.getVenue().ante;
    const empty=s.credits<dealCost;
    const short=!t&&!betting&&s.credits<dealCost*5;
    const done=t && t.status!=='playing';
    const main=this.q('primary') as HTMLButtonElement;
    const direct=r.roundNum!==1;
    const title=done?t.status==='draft'?'挑选强化':'试炼结算':!betting?empty?'救急金':r.phase==='idle'?'发牌':'再来一手':direct?'比牌':r.playerPeeked?'跟注':'闷跟';
    const cost=done?'':!betting?empty?'后三胜扣 20%':'底注 '+n(dealCost)+' CR':paid(direct?e.getShowdownCost():e.getCallCost())+' CR';
    this.patch('primary', `<span>${title}</span><small>${cost}</small><kbd>Enter</kbd>`);
    main.setAttribute('aria-label',title+' '+cost);
    const auto=s.settings.autoPlayMode!=='off'||s.settings.autoDeal;
    this.patch('left-btns',betting?
      btn('peek',r.playerPeeked?'已看':'看牌','','1',r.playerPeeked)+btn('raise2','加注',(e.getRaiseCost(2)<2*e.getCallCost()?'封顶 ':'×2 · ')+n(e.getRaiseCost(2)),'3',!e.canRaise(2)):
      short&&s.stamps>=5?`<button class="supply" data-action="reward"><span>筹码补给</span><small>可选 +${n(e.getStampRewards().credits)} CR</small></button>`:
      short?`<button class="supply" data-action="overclock" ${dis(s.reactorHeat>=85)}><span>超频补筹码</span><small>${s.reactorHeat>=85?'冷却中':empty?'还差 '+n(dealCost-s.credits)+' CR 开局':'指针对准金区'}</small></button>`:
      `<div class="run-info">${t?'本关余 '+(handLimit(s)-t.stageHands)+' 手':s.boostHands?'伤害翻倍 · 余 '+s.boostHands+' 手':s.debtRemainingWins?'还款余 '+s.debtRemainingWins+' 胜':s.streak?s.streak+' 连胜 · ×'+n(e.getStreakMultiplier()):'<span class="pc-only">按 Enter 连续打牌</span><span class="touch-only">点金色按钮</span>'}</div>`);
    this.patch('right-btns', betting?
      btn(direct?'call':'showdown',direct?'再跟':'比牌',paid(direct?e.getCallCost():e.getShowdownCost()),direct?'2':'5')+btn('fold','弃牌','','F'):
      `<div class="run-info">${auto?'托管运行中':t?'每手恢复 '+(has(s,'relay')?24:12)+' BW':s.feverTimeLeft>0?'狂热 ×'+n(e.getFeverMultiplier())+' · '+Math.ceil(s.feverTimeLeft)+'s':s.stats.totalHands?'狂热 '+Math.floor(s.feverGauge)+'%':'跟注后再点比牌'}</div>`);
    this.q('reactor').hidden=!!t;
    const hot=s.reactorHeat>=85;
    this.q('reactor').classList.toggle('hot',hot);
    this.patch('combo',`<b>${ICONS.bolt} ${hot?'冷却中':'超频'} <kbd>Space</kbd></b><small>${s.reactorCombo?('连击 ×'+s.reactorCombo):'金区暴击'}</small>`);
    const half=Math.min(.22,.1+e.getUpgradeLevel('knuckles')*.005);
    this.q('sweet').style.width=half*200+'%';
    this.q('heat').style.transform='scaleX('+s.reactorHeat/100+')';
    if (!this.q('hacks').childElementCount) this.patch('hacks',HACKS.map((h,i)=>`<button data-action="hack" data-id="${h.id}" title="${h.name}　${h.desc} [${hotkeys[i]}]">${HACK_ICONS[h.id]}<span>${controls[i]}</span><small></small></button>`).join(''));
    HACKS.forEach((h,i)=>{
      const b=this.q('hacks').children[i] as HTMLButtonElement;
      const locked=!e.isHackUnlocked(h.id);
      const used=[r.revealedAiIndices.length===3,r.tellDecoded,r.swapUsedCount>=e.maxSwaps(),r.jammerActive,r.injectUsed][i];
      const cost=e.getHackCost(h.id);
      b.classList.toggle('locked',locked);
      b.disabled=!betting||locked||used||s.bandwidth<cost||(h.id==='swap'&&!r.playerPeeked);
      const tip=locked?'锁定':betting&&used?'已用':h.id==='swap'&&betting&&!r.playerPeeked?'先看牌':String(cost);
      if(b.lastElementChild!.textContent!==tip)b.lastElementChild!.textContent=tip;
    });
    const trick=betting ? btn('raise5','重注',(e.getRaiseCost(5)<5*e.getCallCost()?'封顶 ':'×5 · ')+n(e.getRaiseCost(5)),'4',!e.canRaise(5))+
      btn('allin',e.getAllInCost()<s.credits?'封顶':'全下',n(e.getAllInCost()),'6',s.credits<=e.getCallCost()) : '';
    
    this.patch('extra',trick);
  }

  updateLock(dt:number) {
    const lock=this.engine.state.lockpick;
    if (this.activeModal!=='reward' || !lock || lock.taps>=3) return;
    lock.phase = (lock.phase + Math.min(.05,dt)*(.84+lock.taps*.22))%2;
    const el=document.getElementById('pick-needle');
    if (el) el.style.transform=`translateX(${(1-Math.abs(1-lock.phase))*100}%)`;
  }

  refreshReward() {
    const inside=this.dialog.querySelector<HTMLElement>('.inside')!;
    inside.innerHTML=this.modalContent('reward');
    this.updateLock(0);
    if(this.engine.state.lockpick?.taps===3)inside.querySelector<HTMLButtonElement>('[data-action="claim"]')?.focus({preventScroll:true});
  }

  private lockpickView() {
    const s=this.engine.state,lock=s.lockpick;
    if(s.stamps<5 || s.round.phase==='betting')return '';
    if(!lock)return `<button class="pick-play" data-action="pick-start">${ICONS.bolt} 挑战三次停针　<small>失手保底，可直接领奖</small></button>`;
    const width=.145-.025*lock.taps;
    return `<div class="lock"><div class="pick-head"><b>三次停针</b><span>命中 ${lock.hits}　·　${lock.taps<3?'还剩 '+(3-lock.taps)+' 次':'已完成'}</span></div>
      ${lock.taps===3?`<h3>${['保底奖励','一环命中','双环命中','三环全中'][lock.hits]} · 选择下方奖励</h3>`:
        `<div class="pick-track"><span style="left:${100*(lock.center-width)}%;width:${width*200}%"></span><i id="pick-needle"></i></div>
          <button class="pick-play" data-action="pick-tap">进入金区时点这里　<kbd>Space</kbd></button>`}</div>`;
  }

  private collectEffect() {
    const r=this.engine.state.round;
    if(this.engine.state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    if(r.manual && !this.engine.state.trial && r.outcome?.winner!=='fold_player'){
      const last=this.q('bonus').querySelectorAll('.got');
      last[last.length-1]?.animate([{scale:.55,opacity:0,rotate:'-30deg'},{scale:1.3,opacity:1,rotate:'6deg'},{scale:1,rotate:'0deg'}],{duration:350});
    }
    if (!r.outcome || r.outcome.netDelta<=0) return;
    const box=this.q('center').getBoundingClientRect(), dest=this.q('money').querySelector('b')!.getBoundingClientRect();
    const x=box.left+box.width*.5,y=box.top+box.height*.55;
    const count=r.outcome.bossCleared?14:r.outcome.playerEval.tierPower>=2?11:6;
    for(let i=0;i<count;i++) {
      const chip=document.createElement('span');
      chip.className='coin-flight';
      chip.style.left=x+'px';
      chip.style.top=y+'px';
      this.root.appendChild(chip);
      const arc = (i%2?-1:1)*(45+i*9);
      const anim=chip.animate([{transform:'translate(0,0) scale(.2)',opacity:0},
        {transform:`translate(${arc}px,-38px) rotateY(140deg)`,opacity:1,offset:.28},
        {transform:`translate(${dest.left+dest.width*.5-x}px,${dest.top-y}px) rotateY(400deg) scale(.65)`,opacity:.8}],
        {duration:495,delay:i*32,easing:'cubic-bezier(.16,.62,.6,.95)',fill:'backwards'});
      anim.onfinish=()=>chip.remove();
    }
    this.q('money').animate([{scale:1},{scale:1.045},{scale:1}],{duration:260,delay:450});
  }

  private renderModal(){
    const name=this.activeModal,s=this.engine.state;
    if (!name){
      if(this.dialog.open) this.dialog.close();
      this.lastOverlay=null;
      return;
    }
    const changed=this.lastOverlay!==name;
    this.engine.autoPaused=true;
    if(changed){
      this.lastOverlay=name;
      this.lastPanelSig='';
      this.lastTabKey='';
      this.dialog.dataset.type=name;
      const titles={training:'破甲训练',settings:'设置与存档',offline:'离线收益',modes:'选择牌局',history:'对局记录',rules:'怎么玩',reward:'连庄赏金',result:'本手结算',auto:'自动发牌与托管',menu:'地下市场',tactics:'本手战术',draft:'选择一件强化',protocols:'带宽协议',relics:'试炼进度'};
      this.dialog.innerHTML=`<div class="modal-head"><h2 id="modal-title">${titles[name]}</h2>${name==='menu'?'<div id="purse"></div>':''}<button class="close" data-action="close" aria-label="关闭">×</button></div>${name==='menu'?'<div id="tabs" class="dock-tabs"></div><div class="dock-body" id="dock-body"></div>':'<div class="inside">'+this.modalContent(name)+'</div>'}`;
      if (!this.dialog.open) this.dialog.showModal();
      this.dialog.scrollTop=0;
      if(name==='menu') this.elDockBody=this.q('dock-body');
    }
    if(name==='menu'){
      const purse=this.q('purse');
      const amount= s.activeTab==='deck'?n(s.dataShards)+' DS':s.activeTab==='ascension'?n(s.blackIce)+' BIC':n(s.credits)+' CR';
      if(purse.textContent!==amount)purse.textContent=amount;
      const tab=s.activeTab;
      const force=this.lastTabKey!==tab;
      if(force){
        this.q('tabs').innerHTML=tabList.map(([id,label,icon])=>`<button data-action="tab" class="dock-tab ${id===tab?'active':''}" data-tab="${id}">${icon}${label}</button>`).join('');
        this.elDockBody.scrollTop=0;
      }
      if(tab==='ascension' && !force) {
        const earned=document.getElementById('run-earned');
        if(earned) earned.textContent=n(s.stats.runCreditsEarned)+' CR';
      }
      const sig=tab==='venues'?JSON.stringify([s.highestUnlockedVenue,s.currentVenue,s.winsByVenue,s.mastery,s.technique]):tab==='ascension'?JSON.stringify([this.engine.getPendingBlackIce(),s.blackIce,s.ascensionUpgrades]):JSON.stringify([tab,s.stats,s.achievements,s.album.length,s.cardBack]);
      if(force || this.lastPanelSig!==sig || ['ghosts','cyberware','deck'].includes(tab)) {
        this.lastPanelSig=sig;
        switch(tab) {
          case 'cyberware':this.renderCyberwareTab(force);break;
          case 'ghosts':this.renderGhostsTab(force);break;
          case 'deck':this.renderDeckTab(force);break;
          case 'ascension':this.renderAscensionTab();break;
          case 'venues':this.renderVenuesTab();break;
          case 'archives':this.renderArchivesTab();break;
        }
      }
    }
  }

  private modalContent(name:Exclude<Overlay,'menu'>){
    const e=this.engine,s=e.state,p=s.settings,r=s.round,o=r.outcome,t=s.trial;
    const action=(id:string,label:string,extra='')=>`<button class="ghost-btn" data-action="${id}" ${extra}>${label}</button>`;
    const relic=(id:string,pick=false)=>{
      const x=RELICS.find(a=>a.id===id)!;
      return `<button class="option" data-action="relic" data-id="${id}" ${dis(!pick)}>${ICONS[x.icon]}<span><b>${x.name}</b>${x.text}</span></button>`;
    };
    switch(name){
      case 'training': return trainingPanel(s);
      case 'modes':
        return `<div class="choices">
          <button class="option" data-action="free">${ICONS.chip}<span><b>自由牌局　${!t?'· 当前':''}</b>打五手拿赏金。第 3、6 关要练级或靠技巧突破护甲。</span></button>
          ${this.hasTrial||t?`<button class="option" data-action="resume">${ICONS.crown}<span><b>返回试炼</b>延续上次保存的独立挑战。</span></button>`:''}
          <button class="option" data-action="challenge">${ICONS.swords}<span><b>六门试炼</b>独立牌库，前五门各 8 手，终局 9 手。每过一关选一件强化。</span></button>
          <button class="option" data-action="daily">${ICONS.prism}<span><b>每日试炼</b>按本地日期生成种子。相同决策会得到相同牌序，可重复挑战。</span></button></div>
          <div class="seed-entry"><input id="trial-seed" inputmode="numeric" type="number" step="1" min="1" max="4294967295" required placeholder="输入种子，例如 2" aria-label="自选试炼种子">${action('seed-trial','指定种子开局')}</div>
          <p>每手恢复 12 带宽，过关再补 18。手数耗尽或付不起底注即结束。每点有效伤害 10 分，过关加 1000 分，每剩一手再加 100 分。</p>
          <p class="gold">试炼最高分　${this.best}　·　自由牌局单独保存</p>`;
      case 'relics':
      case 'draft':
        return t?`<p>第 ${s.currentVenue+1} 门　·　${names[s.currentVenue]}　·　${t.score} 分</p>
        <p>${name==='draft'?`已击败${e.getVenue().bossName}。下关为${names[s.currentVenue+1]}，筹码重置为 30 倍底注。`:`本关用了 ${t.stageHands} / ${handLimit(s)} 手，牌库 ${s.deck.length} 张，种子 ${s.seed}。${trialRule(s)}`}</p>
        <div class="choices">${(name==='draft'?t.choices:t.relics).map(x=>relic(x,name==='draft')).join('')||'过关后，在三件强化里选一件。'}</div>
        ${name==='relics'?action('modes','切换模式'):''}`:'';
      case 'tactics':
        return `<p>${r.phase==='betting'?'本手已锁定，结束后可以切换。':'选择后一直生效，随时可在两手之间更换。'}达成条件后额外扣除对手耐力。${t?'':'另得 1 碎片。'}</p>
          <div class="choices">${TACTICS.map((x,i)=>`<button class="option ${s.contractChoice===i?'chosen':''}" data-action="tactic" data-index="${i}" ${dis(r.phase==='betting')}><em>${x.mark}</em><span><b>${x.name}</b>${x.goal} · 伤害 +${x.bonus+(has(s,'bounty')?10:0)}</span></button>`).join('')}</div>`;
      case 'reward': {
        const reward=e.getStampRewards();
        return `<p>手动打完 5 手可领一次，输赢都算。弃牌和托管不计。每次停针命中都会提高三项奖励，随时可以收下其中一项。</p><p class="gold">已有 ${s.stamps} 枚印记　${r.phase==='betting'?'本手结束后可领取':''}</p>${this.lockpickView()}
          <div class="choices">${[['筹码补给','立即获得 '+n(reward.credits)+' CR',ICONS.chip],['牌库补给','立即获得 '+reward.shards+' 碎片',ICONS.cards],['乘胜追击','接下来 '+reward.boost+' 手，伤害翻倍',ICONS.swords]].map(([label,desc,icon],i)=>`<button class="option" data-action="claim" data-index="${i}" ${dis(s.stamps<5||r.phase==='betting')}>${icon}<span><b>${label}</b>${desc}</span></button>`).join('')}</div>`;
      }
      case 'result':{
        const end=t && ['lost','won'].includes(t.status);
        const finale=!t && o?.bossCleared && s.currentVenue===5 && s.winsByVenue[5]===1;
        return `${finale?`<div class="coronation">${ICONS.crown}<h3>六馆制霸</h3>本轮累计赢取 ${n(s.stats.runCreditsEarned)} CR　·　破甲 Lv.${masteryLevel(s.mastery)}
          <p>已夺得奇点王座。留下挑战更高赏金，或带着破甲等级飞升。</p>
          ${action('close','继续打赏金')} ${action('tab','查看飞升','data-tab="ascension"')}</div>`:''}${end?`<h3>${t.status==='won'?'六门全破':s.credits<e.getVenue().ante?'筹码耗尽':'本关手数用尽'}　·　${t.score} 分</h3><p>闯到第 ${s.currentVenue+1} 门，共 ${s.stats.totalHands} 手，赢下 ${s.stats.totalWins} 手。种子 ${s.seed}。</p>${action('retry','同种子再战')} ${action('modes','选择模式')}`:''}
          ${o?`<h3>${esc(o.headline)}　${delta(o.netDelta)} CR</h3>
          <p>你 · ${esc(o.playerEval.label)}　/　对手 · ${esc(o.aiEval.label)}</p>
          ${o.breakdown.map(b=>`<div class="ledger"><span>${esc(b.label)}</span><b>${esc(b.valueText)}</b></div>`).join('')}
          ${o.discoveries?.length?action('tab','查看牌谱与牌背','data-tab="archives"'):''}
          <p>投入 ${n(r.playerInvested)}　到账 ${n(o.grossPayout)}　实际伤害 ${o.bossDamage}</p>
          ${nearGate(s)?action('training',armorLimit(s)?'查看破甲条件':'查看训练进度'):''}
          ${o.bossCleared&&!t?`<p class="gold">${e.getVenue().trophyName} · ${e.getVenue().trophyDesc}</p>`:''}`:''}`;
      }
      case 'auto':return `<p>打开菜单时暂停托管。手动操作牌局可以立即接管。</p>
        <div class="choices">${['停止','仅自动发牌','闷牌托管','稳健托管','鲨鱼托管'].map((x,i)=>action('auto-mode',x,`data-index="${i}" ${dis(e.getUpgradeLevel('auto_dealer')<[0,1,2,2,3][i])}`)).join('')}</div>`;
      case 'history':return `<p>共 ${s.stats.totalHands} 手　·　胜 ${s.stats.totalWins}　·　负 ${s.stats.totalLosses}　·　弃 ${s.stats.totalFolds}</p>
        ${s.history.slice(0,30).map(h=>`<div class="record"><b>${names[h.venue]} / ${esc(h.reason)}　${delta(h.delta)} CR</b>
          <div>${h.rounds} 轮 ${h.blind?'闷':'明'}　${esc(h.own)}　vs　${esc(h.opponent)}</div></div>`).join('')||'<p>打完一手后，在这里查看双方手牌。</p>'}
        <details><summary>系统记录</summary>${s.logs.slice().reverse().map(l=>`<p>${esc(l.time)}　${esc(l.text)}</p>`).join('')}</details>`;
      case 'offline':return this.offlineReport?`<p>分桌已结算 ${formatDuration(this.offlineReport.seconds)} 离线收益。</p><h3>+${n(this.offlineReport.credits)} CR　+${this.offlineReport.shards} DS</h3>${action('close','回到牌桌')}`:'';
      case 'rules':
      case 'protocols':return `<h3>连点金色按钮或按 Enter 就能打一手</h3>
        <p>发牌 → 闷跟 → 比牌。想看手牌时，点牌面或按 1。闷牌跟注只付一倍单注，看牌后付两倍。前两轮主动比牌收两次跟注费，第三轮起只收一次。第五轮跟完自动开牌。</p>
        <p>对手耐力归零就能进下一场。比牌赢得 15 点基础伤害，每高一档加 4，逼退得 10 点。对方投入越多伤害越高。胜局返还本金，只对赢来的筹码和红利计算倍率。逼退不结算牌型倍率。</p>
        <p>${t?'手数和带宽有限，等待不会回血。每手恢复 12 BW，过关选强化。':'指针进入金区时发牌，恢复 8 带宽，本手胜利额外伤害 +4。按空格超频，过热后会短暂冷却。赢牌可积攒狂热并提高奖金。'}</p>
        ${t?'':'<p>第 3、6 关有护甲。手动打完一手得 1 点熟练度，完成战术再加 1，弃牌与托管不计。破甲每级伤害 +2，升级和技巧突破都能破甲。点场馆查看条件。</p>'}
        <h3>牌型从大到小</h3>
        <table>${[['豹子','三张同点','24'],['顺金','同花连号','14'],['金花','同花色','5.5'],['顺子','连号，AKQ 最大，A23 最小','3.2'],['对子','先比对子，再比单牌','1.6'],['散牌','从大到小逐张比','1']].map(row=>`<tr><td>${row[0]}</td><td>${row[1]}</td><td>×${row[2]}</td></tr>`).join('')}</table>
        <p>三个花色各不相同的 235 只在对豹子时反杀，基础奖励 ×60。平局庄家胜，仲裁器或陷阱可反胜。双方使用独立牌库，克隆同花豹子额外 ×1.6。</p>
        <h3>带宽协议</h3>${HACKS.map((h,i)=>`<p><b>${hotkeys[i]} · ${h.name}</b>　${h.desc}${i>=2&&!t?'　解包器 '+(i-1)+' 级解锁。':''}</p>`).join('')}
        <p>1 看牌　2 跟注　3 / 4 加注　5 比牌　6 封顶或全下　F 弃牌　Esc 返回</p>`;
      case 'settings':return `
        <div class="ledger">音效 ${action('toggle-mute',p.muted?'已静音':'已开启')}</div>
        ${[['音量','volume',p.volume],['震动','shakeStrength',p.shakeStrength]].map(([x,id,val])=>`<label class="ledger">${x}<input type="range" min="0" max="100" value="${Math.round(Number(val)*100)}" data-range="${id}"></label>`).join('')}
        <div class="ledger">减弱闪光 ${action('toggle-flash',p.reduceFlash?'开启':'关闭')}</div>
        <div class="ledger">减少动态效果 ${action('toggle-motion',p.reduceMotion?'开启':'关闭')}</div>
        <p>${t?'试炼':'自由牌局'}存档　·　自动保存在当前浏览器与地址下。切换版本或设备时可用存档码迁移。</p>
        <textarea id="save-box" spellcheck="false" placeholder="导出或粘贴同模式的存档码"></textarea>
        <div class="save-tools">${action('export-save','导出存档码')}${action('import-save','导入存档')}${!t?action('hard-reset','清除自由牌局'):''}</div>
        <p id="save-message" role="status"></p>`;
    }
  }
  private renderCyberwareTab(forceAll: boolean): void {
    const s = this.engine.state;
    if (forceAll || this.lastTabKey !== 'cyberware') {
      this.lastTabKey = 'cyberware';
      const groups: Array<{ cat: string; title: string }> = [
        { cat: 'core', title: '核心神经义体' },
        { cat: 'hand', title: '牌型倍率芯片' },
        { cat: 'hack', title: '黑客算力套件' },
        { cat: 'auto', title: '托管与碎片采集' },
      ];
      this.elDockBody.innerHTML = '<div class="shop-filters">'+groups.map(g=>`<button data-action="jump" data-id="${g.cat}">${({core:'核心',hand:'牌型',hack:'黑客',auto:'托管'} as Record<string,string>)[g.cat]}</button>`).join('')+'</div>'+ groups
        .map((g) => {
          const items = CYBER_UPGRADES.filter((u) => u.category === g.cat);
          return `
            <div class="section-label" id="group-${g.cat}"><span>${g.title}</span></div>
            ${items
              .map(
                (u) => `
                  <div class="item-card cat-${u.category}" data-upg="${u.id}">
                    <div class="item-head">
                      <span class="item-name">${u.name}</span>
                      <span class="item-lvl" data-role="lvl"></span>
                    </div>
                    <div class="item-desc">${u.desc}</div>
                    <div class="item-foot">
                      <span class="item-eff" data-role="eff"></span>
                      <button class="price-btn" data-action="buy-upg" data-id="${u.id}"></button>
                    </div>
                    <div class="item-prog"><div class="item-prog-fill" data-role="prog"></div></div>
                  </div>
                `,
              )
              .join('')}
          `;
        })
        .join('');
    }

    for (const u of CYBER_UPGRADES) {
      const card = this.elDockBody.querySelector(`[data-upg="${u.id}"]`) as HTMLElement | null;
      if (!card) continue;
      const lvl = this.engine.getUpgradeLevel(u.id);
      const cost = this.engine.getUpgradeCost(u.id);
      const maxed = lvl >= u.maxLevel;
      const afford = !maxed && s.credits >= cost;

      card.classList.toggle('affordable', afford);
      const counter=card.querySelector('[data-role="lvl"]')!;
      if(counter.textContent!==`Lv.${lvl}/${u.maxLevel}`) counter.textContent=`Lv.${lvl}/${u.maxLevel}`;
      const eff = card.querySelector('[data-role="eff"]')!;
      const effect = u.effectText(lvl)+(maxed?'':' → '+u.effectText(lvl+1));
      if(eff.textContent!==effect)eff.textContent=effect;
      (card.querySelector('[data-role="prog"]') as HTMLElement).style.width = `${(lvl / u.maxLevel) * 100}%`;
      const btn = card.querySelector('button') as HTMLButtonElement;
      const price=maxed ? '已满级' : `${formatNum(cost)} CR`;
      if(btn.textContent!==price)btn.textContent=price;
      btn.title = maxed ? '' : '升级后 ' + u.effectText(lvl+1);
      btn.disabled = !afford;
    }
  }

  private renderGhostsTab(forceAll: boolean): void {
    const s = this.engine.state;
    const totalCps = this.engine.getTotalGhostCps();

    if (forceAll || this.lastTabKey !== 'ghosts') {
      this.lastTabKey = 'ghosts';
      this.elDockBody.innerHTML = `
        <div class="section-label">
          <span>并行幽灵分桌集群</span>
          <span style="color:var(--jade)" id="ghost-total-cps"></span>
        </div>
        <div class="item-desc" style="margin-bottom:2px">
          在线时从当前牌库抽取三张不同的实体牌。离线按平均收益估算，只产出筹码与碎片。
        </div>
        ${GHOST_TABLES.map(
          (g) => `
            <div class="ghost-blade" data-ghost="${g.index}">
              <div class="ghost-blade-top">
                <span class="item-name"><span class="ghost-led"></span>${g.codename} · ${g.name}</span>
                <span class="item-eff" style="color:var(--jade)" data-role="cps"></span>
              </div>
              <div class="ghost-monitor">
                <span data-role="cards">--</span>
                <span data-role="hand" style="color:var(--text-soft)">待机</span>
              </div>
              <div class="item-foot">
                <span class="item-lvl" data-role="meta"></span>
                <button class="price-btn jade" data-action="ghost-buy" data-index="${g.index}"></button>
              </div>
            </div>
          `,
        ).join('')}
      `;
    }

    const totEl = this.elDockBody.querySelector('#ghost-total-cps');
    if (totEl) totEl.textContent = `+${formatNum(totalCps)} CR/s`;

    GHOST_TABLES.forEach((g, idx) => {
      const blade = this.elDockBody.querySelector(`[data-ghost="${idx}"]`) as HTMLElement | null;
      if (!blade) return;
      const gt = s.ghostTables[idx];
      const venueUnlocked = s.highestUnlockedVenue >= g.unlockVenue;
      blade.classList.toggle('online', gt.unlocked);
      blade.style.opacity = venueUnlocked ? '1' : '0.42';

      const cpsEl = blade.querySelector('[data-role="cps"]')!;
      const cardsEl = blade.querySelector('[data-role="cards"]')!;
      const handEl = blade.querySelector('[data-role="hand"]')!;
      const metaEl = blade.querySelector('[data-role="meta"]')!;
      const btn = blade.querySelector('button') as HTMLButtonElement;

      if (!venueUnlocked) {
        cpsEl.textContent = '未解锁';
        cardsEl.textContent = `需解锁 ${VENUES[g.unlockVenue].name}`;
        handEl.textContent = 'LOCKED';
        metaEl.textContent = `基础 ${g.baseHandsPerSec} 手/秒`;
        btn.textContent = '锁定';
        btn.disabled = true;
      } else if (gt.unlocked) {
        const cost = this.engine.getGhostUpgradeCost(idx);
        cpsEl.textContent = `+${formatNum(gt.recentCps)}/s`;
        cardsEl.textContent = gt.lastCards;
        handEl.textContent = gt.lastWon ? `${gt.lastHandLabel} +${formatNum(gt.lastPayout)}` : gt.lastHandLabel;
        metaEl.textContent = `Lv.${gt.level} · 累计 ${formatInt(gt.handsPlayed)} 手`;
        btn.textContent = `强化 ${formatNum(cost)} CR`;
        btn.disabled = s.credits < cost;
      } else {
        const cost = this.engine.getGhostUnlockCost(idx);
        cpsEl.textContent = '离线';
        cardsEl.textContent = '等待接入暗网牌桌...';
        handEl.textContent = `${g.baseHandsPerSec} 手/秒`;
        metaEl.textContent = '实时沿用改造牌库';
        btn.textContent = `上线 ${formatNum(cost)} CR`;
        btn.disabled = s.credits < cost;
      }
    });
  }

  private renderDeckTab(forceAll: boolean): void {
    const s = this.engine.state;
    const deckSig =
      `${this.targetSuit}|${s.round.phase}|${this.selectedCardUid ?? ''}|${s.dataShards}|${s.venuesCleared[2]}|` +
      s.deck.map((c) => `${c.uid}${c.rank}${c.suit}${c.mod}`).join(',');

    if (!forceAll && this.lastTabKey === 'deck' && this.lastDeckSig === deckSig) return;
    this.lastTabKey = 'deck';
    this.lastDeckSig = deckSig;

    if (!this.engine.isDeckSurgeryUnlocked()) {
      this.elDockBody.innerHTML = `
        <div class="item-card cat-core">
          <div class="item-name">牌库手术室尚未开放</div>
          <div class="item-desc" style="margin-top:4px;line-height:1.6">
            击败首位庄家「断指老K」，或持有 5 枚数据碎片(DS)即可解锁。<br/><br/>
            解锁后你可以自由删减低价值废牌、将核心牌镀金(+40%)、改色冲金花顺金、克隆黑桃A，甚至锻造万能【量子赖子】！
          </div>
        </div>
      `;
      return;
    }

    const odds = computeDeckOdds(s.deck);
    const sorted = s.deck.slice().sort((a, b) => {
      const suitOrder = { S: 0, H: 1, C: 2, D: 3 };
      if (suitOrder[a.suit] !== suitOrder[b.suit]) return suitOrder[a.suit] - suitOrder[b.suit];
      return b.rank - a.rank;
    });

    if (!this.selectedCardUid || !s.deck.some((c) => c.uid === this.selectedCardUid)) {
      this.selectedCardUid = sorted[0]?.uid ?? null;
    }
    const sel = s.deck.find((c) => c.uid === this.selectedCardUid) ?? null;

    const cPurge = this.engine.getSurgeryCost('purge');
    const suit = this.targetSuit;
    const cSuit = this.engine.getSurgeryCost('suit',suit);
    const cGold = this.engine.getSurgeryCost('gold');
    const cClone = this.engine.getSurgeryCost('clone');
    const cQuantum = this.engine.getSurgeryCost('quantum');
    const quantumUnlocked = s.venuesCleared[2] || s.stats.ascensions > 0;

    this.elDockBody.innerHTML = `
      ${s.round.phase === 'betting' ? '<p class="notice">本手结束后，可以继续改造牌库。</p>' : ''}
      <div class="section-label">
        <span>精确起手概率 (${s.deck.length}张)</span>
        <span style="color:var(--jade)">碎片 ${formatInt(s.dataShards)} DS</span>
      </div>
      <div class="odds-grid">
        <div class="odds-box"><span>豹子</span><strong style="color:var(--crimson)">${formatPercent(odds.leopard)}</strong></div>
        <div class="odds-box"><span>顺金</span><strong style="color:var(--gold)">${formatPercent(odds.straightFlush)}</strong></div>
        <div class="odds-box"><span>金花</span><strong style="color:var(--magenta)">${formatPercent(odds.flush)}</strong></div>
        <div class="odds-box"><span>顺子</span><strong style="color:var(--jade)">${formatPercent(odds.straight)}</strong></div>
        <div class="odds-box"><span>对子</span><strong style="color:var(--cyan)">${formatPercent(odds.pair)}</strong></div>
        <div class="odds-box"><span>235杀手</span><strong style="color:#a3e635">${formatPercent(odds.killer235)}</strong></div>
      </div>

      <div style="display:flex;gap:6px">
        <button class="price-btn jade" style="flex:1" data-action="quick-purge" ${s.dataShards >= cPurge && s.deck.length > 12 ? '' : 'disabled'}>
          削去一张低牌 (${cPurge} DS)
        </button>
        <button class="ghost-btn" data-action="reset-deck">重置52张</button>
      </div>

      ${
        sel
          ? `
        <div class="item-card cat-hack">
          <div class="item-head">
            <span class="item-name">目标：${rankLabel(sel.rank)}${suitSymbol(sel.suit)} ${sel.mod === 'gold' ? '[24K镀金]' : sel.mod === 'quantum' ? '[量子赖子]' : ''}</span>
            <span class="item-lvl">点击下方牌面选择</span>
          </div>
          <div class="suits">改色目标 ${DECK_SUITS.map(st=>`<button data-action="set-suit" data-id="${st}" class="ghost-btn ${suit===st?'on':''}">${suitSymbol(st)}</button>`).join('')}</div>
          <div class="surgery-grid" style="margin-top:4px">
            <button class="price-btn" data-action="surg-purge" data-uid="${sel.uid}" ${s.dataShards >= cPurge && s.deck.length > 12 ? '' : 'disabled'}>删除 (${cPurge} DS)</button>
            <button class="price-btn" data-action="surg-suit" data-uid="${sel.uid}" ${s.dataShards >= cSuit && sel.suit !== suit ? '' : 'disabled'}>改色${suitSymbol(suit)} (${cSuit} DS)</button>
            <button class="price-btn" data-action="surg-gold" data-uid="${sel.uid}" ${s.dataShards >= cGold && sel.mod === 'none' ? '' : 'disabled'}>镀金+40% (${cGold} DS)</button>
            <button class="price-btn" data-action="surg-clone" data-uid="${sel.uid}" ${s.dataShards >= cClone && s.deck.length < 72 ? '' : 'disabled'}>${sel.mod==='quantum'?'克隆金牌':'克隆一张'} (${cClone} DS)</button>
            <button class="price-btn violet" style="grid-column:1 / -1" data-action="surg-quantum" data-uid="${sel.uid}" ${quantumUnlocked && s.dataShards >= cQuantum && sel.mod !== 'quantum' ? '' : 'disabled'}>
              ${quantumUnlocked ? `锻造万能量子赖子 (${cQuantum} DS)` : '通关【义体黑市暗房】解锁量子赖子'}
            </button>
          </div>
        </div>
      `
          : ''
      }

      <div class="section-label"><span>实体牌库矩阵</span><span>最少保留 12 张</span></div>
      <div class="deck-matrix">
        ${sorted
          .map((c) => {
            const red = isRedSuit(c.suit) ? 'red' : '';
            const mod = c.mod === 'gold' ? 'mod-gold' : c.mod === 'quantum' ? 'mod-quantum' : '';
            const active = c.uid === this.selectedCardUid ? 'selected' : '';
            const txt = c.mod === 'quantum' ? 'Ω✦' : `${rankLabel(c.rank)}${suitSymbol(c.suit)}`;
            return `<button class="mini-card ${red} ${mod} ${active}" data-action="select-card" data-uid="${c.uid}">${txt}</button>`;
          })
          .join('')}
      </div>
    `;
    if (s.round.phase === 'betting') this.elDockBody.querySelectorAll<HTMLButtonElement>('[data-action^="surg-"],[data-action="quick-purge"],[data-action="reset-deck"]').forEach(el=>el.disabled=true);
  }

  private renderVenuesTab(): void {
    const s = this.engine.state;
    this.lastTabKey = 'venues';
    this.elDockBody.innerHTML = `
      <div class="section-label"><span>暗网地下场馆</span><span>已踢馆 ${s.venuesCleared.filter(Boolean).length}/${VENUES.length}</span></div>
      <button class="mastery-entry" data-action="training">${ICONS.swords} 破甲 Lv.${masteryLevel(s.mastery)}　·　熟练度 ${s.mastery}　查看突破方法 ›</button>
      ${VENUES.map((v) => {
        const unlocked = v.index <= s.highestUnlockedVenue;
        const active = v.index === s.currentVenue;
        const cleared = s.venuesCleared[v.index];
        const g=gateAt(s,v.index);
        return `
          <div class="venue-tile ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}">
            <img class="venue-thumb" src="${getBossPortraitUrl(v.index)}" alt="${v.bossName}" />
            <div style="display:flex;flex-direction:column;gap:4px;min-width:0">
              <div class="item-head">
                <span class="item-name" style="color:${v.accentColor}">${v.name}</span>
                <span class="item-lvl">${cleared ? '已击穿' : unlocked ? '开放' : '锁定'}</span>
              </div>
              <div class="item-desc">
                Boss：${v.bossName} · 底注 ${formatNum(v.ante)} CR · ×${v.payoutMult}<br/>
                ${v.modifierLabel}：${v.modifierDesc}
              </div>
              <div class="item-desc">${v.trophyDesc}</div>
              ${g?`<div class="item-eff">${g.title} · ${s.mastery>=LEVELS[g.level]?'可击破，伤害翻倍':'需 Lv.'+g.level+'，还差 '+(LEVELS[g.level]-s.mastery)+' 点熟练度'}</div>`:''}
              <div class="item-foot">
                <span class="item-eff">${v.trophyName}</span>
                <button class="price-btn" data-action="select-venue" data-index="${v.index}" ${!unlocked || active || s.round.phase==='betting' ? 'disabled' : ''}>
                  ${active ? '当前' : unlocked ? s.round.phase==='betting' ? '局后可去' : '前往' : '未解锁'}
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    `;
  }

  private renderAscensionTab(): void {
    const s = this.engine.state;
    this.lastTabKey = 'ascension';
    const pending = this.engine.getPendingBlackIce();

    this.elDockBody.innerHTML = `
      <div class="ascend-vault">
        <div class="item-name" style="color:#e9d5ff;font-size:14px">意识上传 · 黑冰算力飞升</div>
        <div class="item-desc" style="color:#cbd5e1">
          将本轮信用点与场馆战果熔炼为永久货币 <strong>黑冰核心 (BIC)</strong>。未花费的核心为你提供 <strong>×${(1 + Math.log2(1 + s.blackIce)*.08).toFixed(2)} 收益</strong>。<br/>
          本轮累计赢取　<strong id="run-earned" style="color:var(--gold)">${formatNum(s.stats.runCreditsEarned)} CR</strong>
        </div>
        <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:12px">
          <span>当前：<strong style="color:var(--violet)">${formatInt(s.blackIce)} BIC</strong></span>
          <span>本次可获：<strong style="color:var(--jade)">+${formatInt(pending)} BIC</strong></span>
        </div>
        <button class="ascend-trigger" data-action="ascend" ${pending >= 1 && s.round.phase!=='betting' ? '' : 'disabled'}>
          ${s.round.phase==='betting' ? '请先完成本手' : pending >= 1 ? `立即上传意识 (+${formatInt(pending)} BIC)` : '本轮累计赢取满 30K CR 解锁飞升'}
        </button>
      </div>

      <div class="section-label"><span>黑冰永久科技树</span></div>
      ${ASCENSION_UPGRADES.map((u) => {
        const lvl = this.engine.getAscensionLevel(u.id);
        const cost = this.engine.getAscensionCost(u.id);
        const maxed = lvl >= u.maxLevel;
        const afford = !maxed && s.blackIce >= cost;
        return `
          <div class="item-card cat-asc ${afford ? 'affordable' : ''}">
            <div class="item-head">
              <span class="item-name">${u.name}</span>
              <span class="item-lvl">Lv.${lvl}/${u.maxLevel}</span>
            </div>
            <div class="item-desc">${u.desc}</div>
            <div class="item-foot">
              <span class="item-eff" style="color:#d8b4fe">${u.effectText(lvl)}</span>
              <button class="price-btn violet" data-action="buy-asc" data-id="${u.id}" ${afford ? '' : 'disabled'}>
                ${maxed ? '已满级' : `${formatInt(cost)} BIC`}
              </button>
            </div>
          </div>
        `;
      }).join('')}
    `;
  }

  private renderArchivesTab(): void {
    const s = this.engine.state;
    this.lastTabKey = 'archives';
    const st = s.stats;
    const next=BACKS.find(b=>b.need>s.album.length);
    this.elDockBody.innerHTML = `
      <div class="section-label"><span>夜航牌谱　${s.album.length} / ${PAGES.length}</span><span>${next?'再收录 '+(next.need-s.album.length)+' 页解锁「'+next.name+'」':'已集齐牌背'}</span></div>
      <div class="back-shelf">${BACKS.map((b,i)=>`<button data-action="card-back" data-index="${i}" aria-pressed="${s.cardBack===i}" ${dis(s.album.length<b.need)}>
        <i class="sample skin-${i}"></i><b>${b.name}</b><small>${i===s.cardBack?'使用中':s.album.length>=b.need?'换上':'收集 '+b.need+' 页'}</small></button>`).join('')}</div>
      <p class="album-note">手动打完一手，留下第一次达成目标时的牌面。输牌也能收录，弃牌与托管不计。</p>
      <div class="page-grid">${PAGES.map((p,i)=>{
        const a=s.album.find(a=>a.id===p.id);
        return `<div class="page-tile ${a?'collected':''}"><b>0${i+1}　${p.name}</b><small>${p.goal}</small>${a?`<strong>${esc(a.cards)}</strong><em>${names[a.venue]}</em>`:''}</div>`;
      }).join('')}</div>
      <div class="section-label"><span>生涯战绩</span><span>永久加成 ×${this.engine.getAchievementBonus().toFixed(2)}</span></div>
      <div class="odds-grid" style="grid-template-columns:1fr 1fr">
        <div class="odds-box"><span>总手数</span><strong>${formatInt(st.totalHands)}</strong></div>
        <div class="odds-box"><span>胜局/闷胜</span><strong>${formatInt(st.totalWins)}/${formatInt(st.blindWins)}</strong></div>
        <div class="odds-box"><span>最高连胜</span><strong style="color:var(--jade)">${st.maxStreak}</strong></div>
        <div class="odds-box"><span>最高净赢</span><strong style="color:var(--gold)">${formatNum(st.bestSingleWin)}</strong></div>
        <div class="odds-box"><span>豹子/顺金</span><strong style="color:var(--crimson)">${st.leopardsHit}/${st.straightFlushesHit}</strong></div>
        <div class="odds-box"><span>235/飞升</span><strong style="color:var(--violet)">${st.killer235Wins}/${st.ascensions}</strong></div>
      </div>

      <div class="section-label"><span>成就勋章</span><span>${s.achievements.length}/${ACHIEVEMENTS.length}</span></div>
      ${ACHIEVEMENTS.map((a) => {
        const done = s.achievements.includes(a.id);
        return `
          <div class="ach-tile ${done ? 'done' : ''}">
            <div class="item-head">
              <span class="item-name">${a.name}</span>
              <span class="item-eff">${a.bonusText}</span>
            </div>
            <div class="item-desc">${a.desc}</div>
          </div>
        `;
      }).join('')}
    `;
  }


}
