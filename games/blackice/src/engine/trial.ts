import type { GameState, RoundState, HandEval } from '../types';
import { VENUES } from '../data/content';
import { SeededRng } from './rng';

export const TACTICS = [
  { name: '暗袭', goal: '闷牌获胜', bonus: 6, mark: '♠' },
  { name: '施压', goal: '加注逼退', bonus: 10, mark: '♦' },
  { name: '潜伏', goal: '第 3 轮起获胜', bonus: 8, mark: '♣' },
  { name: '明察', goal: '看牌后比赢', bonus: 9, mark: '♥' },
] as const;
export function tacticHit(r: RoundState, choice: number, folded: boolean) {
  return [!r.playerPeeked, r.raised && folded, r.roundNum >= 3, r.playerPeeked && !folded][choice] ?? false;
}

export const RELICS = [
  {id:'knife',name:'袖里刀',text:'看牌后比牌获胜，额外造成 9 点伤害。',icon:'swords'},
  {id:'night',name:'夜行者',text:'闷牌获胜额外造成 12 点伤害。',icon:'eye'},
  {id:'relay',name:'回流线圈',text:'每手额外恢复 12 点带宽。',icon:'bolt'},
  {id:'mirror',name:'反光镜',text:'开局免费揭示对手一张牌。',icon:'scan'},
  {id:'fog',name:'烟幕',text:'逼退对手后，恢复 20 带宽，额外造成 10 点伤害。',icon:'jam'},
  {id:'ace',name:'高塔',text:'牌库删除全部 4、6、7、8、9，保留三色 235。',icon:'cards'},
  {id:'prism',name:'棱镜',text:'将牌库中所有 2 改为万能赖子。',icon:'prism'},
  {id:'swap',name:'第二次机会',text:'换牌基础消耗减至 12 带宽，每手允许换两次。',icon:'swap'},
  {id:'heart',name:'双生契约',text:'对子及以上牌型获胜时额外造成 10 点伤害。',icon:'chip'},
  {id:'bounty',name:'悬赏令',text:'完成所选战术时，额外造成 10 点伤害。',icon:'crown'},
  {id:'cold',name:'冷启动',text:'未使用协议获胜时，额外造成 9 点伤害。',icon:'server'},
  {id:'trap',name:'陷阱',text:'对手反加后获胜，额外造成 18 点伤害。平局归你。',icon:'wave'},
] as const;
export const TRIAL_HP = [65, 90, 114, 135, 158, 190];
export function has(s: GameState, id: string) {return s.trial?.relics.includes(id) ?? false}
export function handLimit(s: GameState) {return s.currentVenue === 5 ? 9 : 8}

export function newTrial(s: GameState, daily: boolean) {
  s.trial = {status:'playing', stageHands:0, score:0, relics:[], choices:[], daily};
  s.bossRemaining = TRIAL_HP.slice();
  s.credits = VENUES[0].ante * 24;
  s.bandwidth = 50;
  s.upgrades = {hack_suite: 3};
  s.logs = [];
  return s;
}
export function finishTrialHand(s: GameState, rng: SeededRng) {
  const t = s.trial;
  const o = s.round.outcome;
  if (!t || t.status !== 'playing' || !o) return;
  t.stageHands++;
  const v = VENUES[s.currentVenue];
  t.score += o.bossDamage * 10;
  s.bandwidth = Math.min(s.maxBandwidth, s.bandwidth + 12 + (has(s,'relay') ? 12 : 0) + (o.winner === 'fold_ai' && has(s,'fog') ? 20 : 0));
  if (o.bossCleared) {
    t.score += 100 * (handLimit(s) - t.stageHands) + 1000;
    if (s.currentVenue === VENUES.length - 1) t.status = 'won';
    else {
      t.status = 'draft';
      t.choices = rng.shuffle(RELICS.filter(r => !t.relics.includes(r.id))).slice(0, 3).map(r => r.id);
    }
  } else if (t.stageHands >= handLimit(s) || s.credits < v.ante) t.status = 'lost';
}

export function impact(s: GameState, ev: HandEval, folded: boolean, killer: boolean) {
  const r = s.round;
  const hit = tacticHit(r,s.contractChoice,folded);
  const v = VENUES[s.currentVenue];
  const extra = hit ? TACTICS[s.contractChoice].bonus + (has(s,'bounty') ? 10 : 0) : 0;
  // Unmatched player chips cannot inflate damage.
  let base = folded ? 10 : 15 + ev.tierPower * 4;
  base += Math.min(11,Math.round(3*Math.log2(Math.max(1,r.aiInvested/v.ante))));
  if (killer) base += 42;
  if (r.playerPeeked && !folded) base += 3;
  if (has(s,'knife') && !folded && r.playerPeeked) base += 9;
  if (has(s,'night') && !r.playerPeeked) base += 12;
  if (has(s,'fog') && folded) base += 10;
  if (has(s,'heart') && ev.tierPower > 0) base += 10;
  if (has(s,'cold') && !r.hacks) base += 9;
  if (has(s,'trap') && r.countered) base += 18;
  const damage = (Math.round(base*(1 + (s.upgrades.tie_arbiter ?? 0)*0.05)) + extra + (r.precision ? 4 : 0)) * (s.boostHands > 0 ? 2 : 1);
  return {damage, hit, extra};
}
