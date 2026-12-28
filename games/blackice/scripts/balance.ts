import { GameEngine,createInitialState } from '../src/engine/game';
import { evaluateHand, handStrengthScore } from '../src/engine/poker';
const N=Number(process.argv[2] || 400);

function play(e:GameEngine,mode:string){
  const s=e.state;
  e.chooseTactic(mode==='施压'?1:mode==='潜伏'?2:mode==='手动'?3:0);
  if (!e.startHand()) throw Error('deal failed');
  const r=s.round;
  if(mode==='连打') {
    e.mainAction();
    if(r.phase==='betting') e.mainAction();
  } else if(mode==='施压') {
    e.playerRaise(2);
    if(r.phase==='betting') e.playerShowdown();
  } else if(mode==='全下') e.playerAllIn();
  else if (mode==='潜伏') {
    for(let i=0;i<2 && r.phase==='betting';i++) e.playerCall();
    if(r.phase==='betting') e.playerShowdown();
  } else {
    e.peekCards();
    if(handStrengthScore(evaluateHand(r.playerCards)) < .27) {
      if(!e.useHack('inject235')) e.useHack('swap');
    }
    const power=handStrengthScore(evaluateHand(r.playerCards));
    if(power<.26 || s.trial?.relics.includes('fog')) e.playerRaise(2);
    if (r.phase==='betting' && power>=.32) e.playerCall();
    if(r.phase==='betting') e.playerShowdown();
  }
  if(!s.round.outcome || s.credits<0) throw Error('bad settlement');
}
for(const mode of ['连打','施压','潜伏','全下','手动']){
  const clears=Array(6).fill(0);
  let hands=0,wins=0,score=0,first=0,bailouts=0;
  for(let seed=1;seed<=N;seed++){
    const e=GameEngine.challenge(seed), s=e.state,t=s.trial!;
    while(t.status==='playing'||t.status==='draft'){
      if(t.status==='draft'){
        const pick=[...(mode==='手动'?['prism','knife','relay','heart']:[]),'night','relay','prism','bounty','fog','cold','heart','knife','trap','swap','ace','mirror'].find(x=>t.choices.includes(x));
        e.pickRelic(pick!);
        continue;
      }
      play(e,mode);
      if(s.round.outcome!.bossCleared) clears[s.currentVenue]++;
      if(s.stats.totalHands>50) throw Error('trial hung');
    }
    hands+=s.stats.totalHands;wins+=s.stats.totalWins;score+=t.score;
    const normal=new GameEngine(createInitialState(seed));
    for(let i=0;i<100 && !normal.state.venuesCleared[0];i++) {
      if(normal.takeCyberDebt()) bailouts++;
      play(normal,mode);
    }
    first+=normal.state.stats.totalHands;
  }
  console.log(mode,{N,胜率:(wins/hands).toFixed(3),平均分:Math.round(score/N),各关通过数:clears,试炼总手数:hands,常规首关平均手数:(first/N).toFixed(2),救急次数:bailouts});
}

import {armorLimit, gateAt, GATES, LEVELS, trainingAt} from '../src/engine/mastery';

function progress(seed:number,policy:'连打'|'回练'|'技巧') {
  const game=new GameEngine(createInitialState(seed));
  const s=game.state;
  const hands=Array(6).fill(0);
  const practice=[0,0], skill=[0,0], seen=[0,0], locked=[0,0];
  while(!s.venuesCleared[5]) {
    if (s.stats.totalHands>500) throw Error('over 500 hands: '+seed);
    const next=s.highestUnlockedVenue;
    const checkpoint=gateAt(s,next);
    const gap=checkpoint && s.mastery<LEVELS[checkpoint.level] && s.bossRemaining[next]<=checkpoint.floor;
    let target=next;
    if (gap && checkpoint) {
      seen[checkpoint.slot]=1;
      locked[checkpoint.slot]++;
      if(policy==='回练'||(policy==='技巧'&&s.technique[checkpoint.slot]===checkpoint.count))target=next-1;
    }
    if(s.currentVenue!==target && !game.selectVenue(target)) throw Error('travel');
    if(target!==next && trainingAt(s))practice[checkpoint!.slot]++;
    game.takeCyberDebt();
    const before=s.mastery;
    if(policy==='技巧' && checkpoint && target===next && armorLimit(s)) {
      while((s.upgrades.hack_suite??0)<3 && s.credits>game.getUpgradeCost('hack_suite')+game.getVenue().ante*8)game.buyUpgrade('hack_suite');
      game.chooseTactic(target===2?3:2);
      game.startHand();
      game.peekCards();
      if(evaluateHand(s.round.playerCards).tierPower<(target===2?1:2)) {
        if(!game.useHack('inject235')) game.useHack('swap');
      }
      if(target===5) for(let i=0;i<2 && s.round.phase==='betting';i++)game.playerCall();
      if(s.round.phase==='betting')game.playerShowdown();
    } else play(game,'连打');
    if(s.round.outcome?.training?.shortcut)skill[checkpoint!.slot]++;
    hands[target]++;
    if(!s.round.outcome||s.mastery<before||s.credits<0)throw Error('invalid');
    for(const g of GATES)if(s.venuesCleared[g.index]&&s.mastery<LEVELS[g.level])throw Error('bypass');
  }
  return [...hands, ...seen, ...locked, ...practice,...skill,s.stats.totalHands];
}
for(const policy of ['连打','回练','技巧'] as const) {
  const stats=Array.from({length:N},(_,i)=>progress(i+1,policy));
  const avg=stats[0].map((_,i)=>+(stats.reduce((a,r)=>a+r[i],0)/N).toFixed(2));
  const sorted=stats.map(r=>r[r.length-1]).sort((a,b)=>a-b);
  console.log('常规 '+policy,{N,平均每关:avg.slice(0,6),遇到护甲占比:avg.slice(6,8),受阻后突破手数:avg.slice(8,10),回练手数:avg.slice(10,12),技巧突破占比:avg.slice(12,14),总手数:avg[14],中位数:sorted[Math.floor(N/2)]});
}
