import type {GameState} from '../types';

// Cosmetic discoveries never touch the payout, draw order or trial state.
export const PAGES=[
  {id:'entry',name:'初入巷口',goal:'手动打完一手'},
  {id:'read',name:'看破',goal:'看牌后比牌'},
  {id:'blind',name:'暗潮',goal:'不看牌比赢'},
  {id:'pair',name:'双生',goal:'用对子比牌'},
  {id:'reply',name:'回敬',goal:'手动比输后下一次手动完局获胜'},
  {id:'wait',name:'静候',goal:'第 3 轮或更晚比牌'},
  {id:'pressure',name:'逼退',goal:'让对手先弃牌'},
  {id:'color',name:'流光',goal:'以顺子或更高牌型比牌'},
  {id:'plan',name:'破局',goal:'按本手战术击败场馆首领'},
] as const;
export const BACKS=[
  {name:'墨金',need:0},{name:'翡翠潮',need:2},{name:'朱雀纹',need:5},{name:'星夜莲',need:8},
] as const;
export function addPages(s:GameState,cards:string){
  const r=s.round,o=r.outcome;
  if(s.trial||!r.manual||!o||o.winner==='fold_player')return;
  const win=o.winner==='player'||o.winner==='fold_ai',show=o.winner!=='fold_ai';
  const earned:Record<typeof PAGES[number]['id'],boolean>={
    entry:true,read:r.playerPeeked&&show,blind:!r.playerPeeked&&o.winner==='player',
    pair:show&&o.playerEval.tier==='pair',reply:win&&s.lastManualLoss,wait:show&&r.roundNum>=3,
    pressure:o.winner==='fold_ai',color:show&&o.playerEval.tierPower>=2,plan:o.bossCleared&&!!o.bounty,
  };
  s.lastManualLoss=o.winner==='ai';
  const found=PAGES.filter(p=>earned[p.id]&&!s.album.some(a=>a.id===p.id));
  if(!found.length)return;
  const old=s.album.length;
  for(const page of found)s.album.push({id:page.id,cards,venue:s.currentVenue});
  o.discoveries=found.map(p=>p.id);
  o.breakdown.push({label:'牌谱收录',valueText:found.map(p=>p.name).join(' · '),accent:'gold'});
  for(const b of BACKS)if(old<b.need&&s.album.length>=b.need)o.breakdown.push({label:'解锁牌背',valueText:b.name,accent:'cyan'});
}
