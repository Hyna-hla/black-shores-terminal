import { ACHIEVEMENTS, CYBER_UPGRADES, ASCENSION_UPGRADES, VENUES } from '../data/content';
import type { DeckCard, GameState } from '../types';
import { RELICS } from './trial';
import { GATES, LEVELS, maxMastery, migrateMastery } from './mastery';
import { BACKS, PAGES } from './album';

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('存档结构不完整');
}
const amount = (n:number) => Number.isFinite(n) && n >= 0 && n <= 1e120;
const count = (n:number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const str = (s:string) => typeof s === 'string' && s.length <= 500;
const card = (c:DeckCard) => c && /^c[0-9]{1,16}$|^hack_[0-9]+_[123]$/.test(c.uid) && typeof c.uid === 'string' &&
  count(c.rank,14) && c.rank >= 2 && ['S','H','C','D'].includes(c.suit) && ['none','gold','quantum'].includes(c.mod);

const OLD_HP = [2400,48000,1400000,55000000,3000000000,180000000000];

// Validate the detached payload before installing it. Keep v1 balances and relative venue damage.
export function hydrate(raw: unknown, defaults: GameState): GameState {
  const s = raw as GameState;
  check(s && [1,2].includes(s.version));
  const previous=s.version===2 && s.album===undefined;
  const r = s.round, p = s.settings;
  check(Array.isArray(s.deck) && s.deck.length >= 12 && s.deck.length <= 72 && s.deck.every(card));
  check(new Set(s.deck.map(c => c.uid)).size === s.deck.length && count(s.nextCardUid));
  check(s.deck.every(c => /^c\d+$/.test(c.uid) && Number(c.uid.slice(1)) < s.nextCardUid));
  check(count(s.currentVenue,5) && count(s.highestUnlockedVenue,5) && s.currentVenue <= s.highestUnlockedVenue);
  check(Array.isArray(s.bossRemaining) && s.bossRemaining.length === 6 && s.bossRemaining.every(amount));
  check(Array.isArray(s.venuesCleared) && s.venuesCleared.length === 6 && s.venuesCleared.every(v => typeof v === 'boolean'));
  check(['idle','betting','settled'].includes(r.phase));
  if (s.version === 1) {
    s.version = 2;
    s.history = [];
    s.contractChoice = 0;
    s.trial = null;
    s.workshopOpen = s.venuesCleared[0] || s.dataShards >= 5 || s.deck.length !== 52;
    s.winsByVenue = s.venuesCleared.map(v => v ? 1 : 0);
    s.bossRemaining = s.bossRemaining.map((n,i) => {
      const oldMax = OLD_HP[i]*(s.venuesCleared[i] ? n > OLD_HP[i]*4 ? 8 : 4 : 1);
      return Math.max(1,Math.round(VENUES[i].bossBankroll * (1 + s.winsByVenue[i]*.35) * Math.min(1,n/oldMax)));
    });
    p.reduceMotion = false;
    p.volume = .55;
    r.discarded = [];
    r.hacks = 0;
    r.precision = false;
    r.manual = true;
    s.lockpick = null;
    s.stamps = s.boostHands = 0;
    r.raised = r.countered = false;
  }
  if(s.album===undefined){
    s.album=[];s.cardBack=0;s.lastManualLoss=false;
    if(previous&&!s.trial&&count(s.mastery,maxMastery))s.mastery=migrateMastery(s.mastery);
  }
  check(Array.isArray(s.album)&&s.album.length<=PAGES.length&&s.album.every(a=>a&&PAGES.some(p=>p.id===a.id)&&str(a.cards)&&a.cards.length<=36&&count(a.venue,5)));
  check(new Set(s.album.map(a=>a.id)).size===s.album.length&&typeof s.lastManualLoss==='boolean');
  check(count(s.cardBack,BACKS.length-1)&&BACKS[s.cardBack].need<=s.album.length);
  if (s.mastery === undefined && s.technique === undefined) {
    // Do not send existing players back to re-clear a completed checkpoint.
    s.mastery=s.trial?0:s.venuesCleared[5]?maxMastery:s.venuesCleared[2]||s.highestUnlockedVenue>2
      ? (s.highestUnlockedVenue>=5?LEVELS[5]:LEVELS[3]):s.highestUnlockedVenue>=2?LEVELS[2]:0;
    s.technique=[0,0];
  }
  check(count(s.mastery,maxMastery) && Array.isArray(s.technique) && s.technique.length===2 && GATES.every(g=>count(s.technique[g.slot],g.count)));
  for (const k of Object.keys(defaults) as (keyof GameState)[]) {
    if (typeof defaults[k] === 'number') check(amount(s[k] as number));
  }
  check(s.feverLevel <= 5 && s.reactorPhase <= 2 && count(s.contractChoice,3) && typeof s.workshopOpen === 'boolean');
  check(Array.isArray(s.winsByVenue) && s.winsByVenue.length === 6 && s.winsByVenue.every(n=>count(n)));
  if(previous&&!s.trial){
    // Only move untouched venues. Keep the exact HP of an ongoing fight.
    const old=[100,135,170,210,255,300];
    s.bossRemaining=s.bossRemaining.map((hp,i)=>hp===Math.round(old[i]*(1+.35*s.winsByVenue[i]))
      ?Math.round(VENUES[i].bossBankroll*(1+.35*s.winsByVenue[i])):hp);
  }
  check(['cyberware','ghosts','deck','venues','ascension','archives'].includes(s.activeTab));
  for (const [map,defs] of [[s.upgrades,CYBER_UPGRADES],[s.ascensionUpgrades,ASCENSION_UPGRADES]] as const) {
    check(map && typeof map === 'object' && !Array.isArray(map));
    for (const [id,val] of Object.entries(map)) check(defs.some(u => u.id === id && count(val,u.maxLevel)));
  }
  check(Object.keys(defaults.stats).every(k => amount(s.stats[k as keyof typeof s.stats])));
  check(Array.isArray(s.achievements) && s.achievements.every(id=>ACHIEVEMENTS.some(a=>a.id===id)));
  s.achievements = [...new Set(s.achievements)];
  check(Array.isArray(s.ghostTables) && s.ghostTables.length===6 && s.ghostTables.every(g=>typeof g.unlocked==='boolean' && count(g.level,1000) &&
    str(g.lastCards) && str(g.lastHandLabel) && [g.recentCps,g.accumulator,g.handsPlayed,g.lastPayout].every(amount)));
  check([p.volume,p.shakeStrength].every(x=>amount(x) && x<=1) && [p.muted,p.reduceFlash,p.reduceMotion,p.autoDeal].every(x=>typeof x==='boolean'));
  check(['off','safe','blind_rush','shark'].includes(p.autoPlayMode));
  const level = s.upgrades.auto_dealer || 0;
  if (!level) p.autoDeal = false;
  if (level < (p.autoPlayMode === 'shark' ? 3 : 2)) p.autoPlayMode = 'off';
  check(Array.isArray(s.history) && s.history.length<=30 && s.history.every(h=>count(h.venue,5) && str(h.own) && str(h.opponent) && str(h.reason) && count(h.rounds,6) && Number.isFinite(h.delta)));
  check(Array.isArray(s.logs) && s.logs.length<=90 && s.logs.every(l=>str(l.text) && str(l.time) && count(l.id) && ['win','big','loss','hack','boss','system'].includes(l.kind)));
  check([r.aiCards,r.playerCards].every(a=>Array.isArray(a) && a.length===(r.phase==='idle'?0:3) && a.every(card)));
  check([r.currentStake,r.pot,r.playerInvested,r.aiInvested,r.tell.bpm,r.tell.stress].every(amount) && r.currentStake>0);
  check(r.phase !== 'betting' || (r.pot >= r.playerInvested+r.aiInvested && r.roundNum >= 1));
  check(count(r.roundNum,5) && count(r.hacks,12) && count(r.swapUsedCount,2) && str(r.tell.signalText) && str(r.aiLastAction));
  check(['calm','spike','bluff_tell','predator'].includes(r.tell.intentHint));
  check(Array.isArray(r.discarded) && r.discarded.every(str) && Array.isArray(r.revealedAiIndices) && r.revealedAiIndices.every(i=>count(i,2)));
  if (r.phase==='settled') {
    const o = r.outcome;
    if(o?.discoveries!==undefined)check(Array.isArray(o.discoveries)&&o.discoveries.length<=PAGES.length&&o.discoveries.every(id=>s.album.some(a=>a.id===id)));
    check(o && Number.isFinite(o.netDelta) && str(o.headline) && str(o.playerEval.label) && str(o.aiEval.label) && (!o.bounty || str(o.bounty)));
    if(o.training!==undefined) check(o.training && count(o.training.xp,s.mastery) && typeof o.training.skill==='boolean' && typeof o.training.shortcut==='boolean');
    check([o.shardsEarned,o.grossPayout,o.bossDamage].every(amount) && Array.isArray(o.breakdown) && o.breakdown.every(b=>str(b.label)&&str(b.valueText)));
  } else check(!r.outcome);
  if (s.lockpick) {
    const lock=s.lockpick;
    check(count(lock.taps,3) && count(lock.hits,lock.taps) && amount(lock.center) && lock.center<=1 && amount(lock.phase) && lock.phase<=2 && s.stamps>=5);
  }
  const t = s.trial;
  if (t !== null) {
    check(t && ['playing','draft','lost','won'].includes(t.status) && count(t.stageHands,9) && count(t.score));
    check(Array.isArray(t.choices) && Array.isArray(t.relics) && [...t.choices,...t.relics].every(id=>RELICS.some(x=>x.id===id)));
    check(t.status !== 'draft' || (s.currentVenue < 5 && t.choices.length === 3));
  }
  return s;
}
