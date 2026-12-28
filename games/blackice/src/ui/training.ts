import type { GameState } from '../types';
import { GATES, LEVELS, armorLimit, gateAt, masteryLevel, trainingAt, type Gate } from '../engine/mastery';
import { VENUES } from '../data/content';
import { ICONS } from './visuals';

const camps = ['霓虹夜市','轨道贵宾厅'];

export function nearGate(s:GameState) {
  return gateAt(s) ?? (s.venuesCleared[s.currentVenue] ? gateAt(s,s.currentVenue+1) : undefined);
}

export function trainingLine(s:GameState, g:Gate) {
  const target=LEVELS[g.level];
  const locked=armorLimit(s)>0 && s.bossRemaining[g.index]<=g.floor;
  const label=s.mastery>=target?'已破甲 · 伤害翻倍':locked?'护甲锁定':trainingAt(s)?'加速练级':'破甲进度';
  return `<button data-action="training" class="training-line ${locked?'barrier':''}">
    <b>${label}</b><span>${s.mastery>=target?'Lv.'+g.level:s.mastery+' / '+target}　›</span>
    <i style="width:${Math.min(100,s.mastery/target*100)}%"></i></button>`;
}

export function trainingPanel(s:GameState) {
  const g=nearGate(s) ?? GATES.find(x=>!s.venuesCleared[x.index]) ?? GATES[1];
  const level=masteryLevel(s.mastery), req=LEVELS[g.level], need=Math.max(0,req-s.mastery);
  const atGate=s.currentVenue===g.index, inCamp=s.currentVenue===g.index-1;
  const active=s.round.phase==='betting', canTrain=s.venuesCleared[g.index-1] && need>0;
  const travel=(index:number,text:string)=>`<button class="ghost-btn" data-action="select-venue" data-index="${index}" ${active?'disabled':''}>${active?'本手结束后可换桌':text}</button>`;
  const missing=Math.max(0,LEVELS[g.level-1]-s.mastery);
  const toTrain=s.technique[g.slot]===g.count?missing:need;
  return `<div class="mastery-rank">
    <div class="mastery-seal">${ICONS.swords}</div>
    <div><small>第 ${g.index+1} 关　/　${VENUES[g.index].bossName}</small>
    <h3>${g.title}　·　${s.venuesCleared[g.index]?'已通关':need?'需要 Lv.'+g.level:'已击破'}</h3>
    <div class="mastery-steps">${LEVELS.slice(1).map((v,i)=>`<i class="${v<=s.mastery?'complete':''} ${i+1===g.level?'required':''}"><b>${v}</b></i>`).join('')}</div></div>
    </div>
    <div class="ledger"><b class="gold">破甲 Lv.${level}　伤害 +${level*2}</b><span>熟练度 ${s.mastery}${need?' / '+req:''}</span></div>
    ${!need?`<p>${s.venuesCleared[g.index]?'你已突破两道护甲。':'已满足破甲条件。本关首次通关前，所有伤害翻倍。'}</p>
      ${!atGate && s.highestUnlockedVenue>=g.index?travel(g.index,'前往挑战 →'):''}`:
    `<p>耐力降到 ${Math.min(g.floor,s.bossRemaining[g.index])} 时，护甲会挡住后续伤害。换桌保留进度，以下两条路任选其一。</p>
    <div class="training-path">
      <h3>稳步升级 <em>还差 ${toTrain} 点</em></h3>
      <p>手动打完一手 +1，完成战术再 +1。通关${camps[g.slot]}后，在那里每手再 +1。弃牌和托管不计。</p>
      ${canTrain?`<b>在${camps[g.slot]}约需 ${Math.ceil(toTrain/3)}–${Math.ceil(toTrain/2)} 手</b> ${inCamp?'<button class="ghost-btn" data-action="close">继续练级</button>':travel(g.index-1,'去练级 →')}`:''}
    </div>
    <div class="training-path skill-path">
      <h3>技巧突破 <em>${s.technique[g.slot]} / ${g.count} 次</em></h3>
      <p>在第 ${g.index+1} 关，${g.goal} ${g.count} 次。达到 Lv.${g.level-1} 后可直接升至 Lv.${g.level}，次数能提前积累。</p>
      <p>${g.tip}</p>
      ${missing?'距 Lv.'+(g.level-1)+' 还差 '+missing+' 点。':''}
      ${atGate?'<button class="ghost-btn" data-action="close">留在本桌挑战</button>':s.highestUnlockedVenue>=g.index?travel(g.index,'前往挑战 →'):''}
    </div>`}
    <p class="training-note">每升一级，胜局伤害永久 +2。破甲等级、熟练度和技巧次数在飞升后保留。</p>`;
}
