import type { GameState, HandEval } from '../types';

// Cumulative thresholds. There is no second currency to spend or lose on ascension.
// Early mastery is intentionally a longer runway. The player still receives
// feedback every hand, while the first three venue gates take a real session
// of play instead of collapsing into a single lucky streak.
export const LEVELS = [0, 12, 32, 86, 110, 142, 224] as const;
const previousLevels = [0, 10, 26, 76, 105, 138, 224];
export function migrateMastery(xp:number){
  const i=previousLevels.findIndex(level=>level>xp);
  if(i<1)return xp;
  const f=(xp-previousLevels[i-1])/(previousLevels[i]-previousLevels[i-1]);
  return Math.max(xp,LEVELS[i-1]+Math.floor(f*(LEVELS[i]-LEVELS[i-1])));
}
export const GATES = [
  { index: 2, slot: 0, level: 3, floor: 60, title: '铬金护甲', count: 2,
    goal: '看牌后，用对子或更高牌型比赢', tip: '按 1 看牌，有对子就比牌。解锁换牌后可以换掉一张散牌。' },
  { index: 5, slot: 1, level: 6, floor: 105, title: '奇点护甲', count: 3,
    goal: '第 3 轮起，用顺子或更高牌型比赢', tip: '连续跟注两轮，第三轮再比牌。可以在牌库改色凑金花，或用覆写补牌。' }
] as const;

export type Gate = typeof GATES[number];
export const maxMastery = LEVELS[LEVELS.length-1];

export function masteryLevel(xp:number) {
  let level=0;
  while(level+1<LEVELS.length && xp>=LEVELS[level+1]) level++;
  return level;
}

export function gateAt(s:GameState, index=s.currentVenue) {
  if (s.trial || s.venuesCleared[index]) return;
  return GATES.find(g => g.index===index);
}

export function trainingAt(s:GameState) {
  const target = gateAt(s,s.currentVenue+1);
  if(target && s.venuesCleared[s.currentVenue] && s.mastery < LEVELS[target.level]) return target;
}

export function armorLimit(s:GameState) {
  const g=gateAt(s);
  return g && s.mastery < LEVELS[g.level] ? g.floor : 0;
}

// Called exactly once on a non-fold settlement, before damage, so the qualifying
// hand itself can shatter the armor. A loss still advances normal training.
export function practice(s:GameState, tactic:boolean, showdown?:HandEval) {
  const r=s.round;
  if (s.trial || !r.manual || s.mastery >= maxMastery) return;
  const before=s.mastery;
  const gate=gateAt(s);
  const training=trainingAt(s);
  const cap=s.venuesCleared[2] || s.highestUnlockedVenue>2 ? maxMastery : LEVELS[3];
  s.mastery=Math.max(before,Math.min(cap,before + 1 + Number(tactic) + Number(!!training)));
  let skill=false;
  if(gate && before < LEVELS[gate.level]) {
    const target=gate.index===2
      ? r.playerPeeked && (showdown?.tierPower ?? 0)>=1
      : r.roundNum>=3 && (showdown?.tierPower ?? 0)>=2;
    if(target && s.technique[gate.slot]<gate.count) {
      s.technique[gate.slot]++;
      skill=true;
    }
  }
  // Previously earned technique marks also count if the last level was earned
  // at the cheaper training table.
  const pending=GATES.find(g=>!s.venuesCleared[g.index] && s.technique[g.slot]>=g.count &&
    s.mastery>=LEVELS[g.level-1] && s.mastery<LEVELS[g.level]);
  if(pending) s.mastery=LEVELS[pending.level];
  if(s.mastery===before && !skill) return;
  return {xp:s.mastery-before, skill, shortcut:!!pending};
}

export function damageAfterArmor(s:GameState, raw:number) {
  const hp=s.bossRemaining[s.currentVenue];
  if (s.trial) return Math.min(hp,raw);
  const locked=armorLimit(s);
  const shattered=gateAt(s) && !locked;
  const bonus=masteryLevel(s.mastery)*2*(s.boostHands>0?2:1);
  // Old saves below the floor keep their exact remaining HP.
  return Math.min(Math.max(0,hp-locked),(raw+bonus)*(shattered?2:1));
}
