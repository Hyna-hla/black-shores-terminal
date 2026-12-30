import {describe,it,expect,vi,afterEach} from 'vitest';
import {GameEngine,createInitialState,SAVE_KEY,TRIAL_KEY} from '../game';
import {computeDeckOdds,createStandardDeck,evaluateHand} from '../poker';
import {TRIAL_HP} from '../trial';
import {VENUES} from '../../data/content';
import type {GameState} from '../../types';
import {hydrate} from '../save';

const make=(seed=87)=>new GameEngine(createInitialState(seed));
function table(seed=87) {
  const e=make(seed);
  e.startHand();
  return e;
}
function fakeStorage(){
  const store = new Map<string,string>();
  vi.stubGlobal('localStorage',{setItem:(k:string,v:string)=>store.set(k,v),getItem:(k:string)=>store.get(k)??null});
  return store;
}
afterEach(()=>vi.unstubAllGlobals());

describe('House accounting',()=>{
  it('charges neither a hidden all-in nor the wrong price when a raise cannot be funded',()=>{
    const e=table(),s=e.state;
    s.credits=15;
    expect(e.playerRaise(5)).toBe(false);
    expect(s.credits).toBe(15);
    expect(s.round.pot).toBe(20);
    s.round.currentStake=80;
    s.credits=500;
    expect(e.playerRaise(2)).toBe(false);
    expect(s.credits).toBe(500);
  });
  it('charges a caller exactly once and a folder nothing across different seeds',()=>{
    const seen=new Set<string>();
    for(let i=1;i<=140;i++){
      const e=table(i),s=e.state,r=s.round;
      const paid=e.getAllInCost();
      expect(e.playerAllIn()).toBe(true);
      expect(r.phase).toBe('settled');
      const folded=r.outcome!.winner==='fold_ai';
      seen.add(folded?'fold':'call');
      expect(r.aiInvested).toBe(10+(folded?0:paid));
      expect(r.playerInvested).toBe(10+paid);
      expect(r.pot).toBe(r.aiInvested+r.playerInvested);
      expect(s.credits-240).toBe(r.outcome!.netDelta);
      expect(e.playerShowdown()).toBe(false);
    }
    expect(seen.size).toBe(2);
  });
  it.each([0,5,10])('resolves short stacks with %i remaining and does not invent a house match',amount=>{
    const e=table(),s=e.state;
    s.credits=amount;
    expect(e.playerAllIn()).toBe(true);
    expect(s.round.phase).toBe('settled');
    expect(s.round.aiInvested).toBeLessThanOrEqual(10+amount);
  });
  it('never pays a multiplier on returned principal and separates credit from damage',()=>{
    const e=table(),s=e.state,r=s.round;
    r.playerCards=[s.deck[12],s.deck[25],s.deck[38]];
    r.aiCards=[s.deck[4],s.deck[18],s.deck[30]];
    e.playerShowdown();
    expect(r.outcome!.netDelta).toBe(Math.round(10*24*1.65*1.05));
    expect(r.outcome!.grossPayout).toBe(r.outcome!.netDelta+30);
    expect(r.outcome!.bossDamage).toBe(15+20+6);
    expect(s.stats.runCreditsEarned).toBe(r.outcome!.netDelta);
  });
  it('keeps snapshots of dealt hands and removes discarded cards from the draw pool',()=>{
    const e=table(),s=e.state,r=s.round;
    s.upgrades.hack_suite=6;s.upgrades.bw_capacitor=5;e.recomputeCaps();s.bandwidth=90;s.dataShards=300;
    expect(e.surgeryGoldCard(r.playerCards[0].uid)).toBe(false);
    expect(e.useHack('swap')).toBe(false);
    e.peekCards();
    const firstTwo=r.playerCards.slice(0,2);
    const discarded=r.playerCards[2];
    expect(e.useHack('swap',2)).toBe(true);
    expect(e.useHack('swap',2)).toBe(true);
    expect(e.useHack('swap',2)).toBe(false);
    expect(r.playerCards.slice(0,2)).toEqual(firstTwo);
    expect(r.playerCards[2].uid).not.toBe(discarded.uid);
    e.playerFold();
    e.surgeryGoldCard(firstTwo[0].uid);
    expect(firstTwo[0].mod).toBe('none');
  });
  it('does not allow switching venues or resetting an active deck during play',()=>{
    const e=table(),s=e.state;
    s.highestUnlockedVenue=1;s.dataShards=90;s.stats.runCreditsEarned=100000;
    expect(e.selectVenue(1)).toBe(false);
    expect(e.ascend()).toBe(false);
    expect(e.resetDeckToStandard()).toBe(false);
    expect(s.round.phase).toBe('betting');
  });
});

describe('Stamps and trial',()=>{
  it('keeps a first manual losing hand in the album without farming folds, autoplay or the trial',()=>{
    const e=make(),s=e.state;
    e.startHand();e.playerFold();e.startHand(false);e.playerShowdown();
    expect(s.album).toHaveLength(0);
    e.startHand();e.peekCards();
    s.round.playerCards=[s.deck[0],s.deck[3],s.deck[18]];
    s.round.aiCards=[s.deck[12],s.deck[25],s.deck[38]];
    e.playerShowdown();
    expect(s.round.outcome?.winner).toBe('ai');
    expect(s.album.map(p=>p.id)).toEqual(['entry','read']);
    expect(e.chooseCardBack(2)).toBe(false);
    expect(e.chooseCardBack(1)).toBe(true);
    const saved=hydrate(JSON.parse(JSON.stringify(s)),createInitialState(1));
    expect(saved.cardBack).toBe(1);
    expect(saved.album[0].cards).toEqual(s.history[0].own);
    const trial=GameEngine.challenge(35);
    trial.startHand();trial.playerShowdown();
    expect(trial.state.album).toHaveLength(0);
  });
  it('does not relock a mastered gate, heal damaged bosses, or re-migrate an existing album',()=>{
    const raw=JSON.parse(JSON.stringify(make().state));
    delete raw.album;delete raw.cardBack;delete raw.lastManualLoss;
    raw.mastery=76;raw.bossRemaining=[37,135,170,210,255,300];
    const current=hydrate(raw,createInitialState());
    expect(current.mastery).toBe(86);
    expect(current.bossRemaining.slice(0,3)).toEqual([37,VENUES[1].bossBankroll,VENUES[2].bossBankroll]);
    expect(hydrate(JSON.parse(JSON.stringify(current)),createInitialState()).mastery).toBe(86);
  });
  it('rewards manual play including a loss, excludes folds and autoplay',()=>{
    const e=make();
    for(let i=0;i<5;i++){e.startHand();e.playerShowdown()}
    expect(e.state.stamps).toBe(5);
    e.startHand();e.playerFold();
    e.startHand(false);e.playerShowdown();
    expect(e.state.stamps).toBe(5);
    expect(e.startLockpick()).toBe(true);
    for(let i=0;i<3;i++){
      const lock=e.state.lockpick!;
      lock.phase=i===1 ? 2-lock.center : lock.center;
      e.tapLockpick();
    }
    expect(e.tapLockpick()).toBe(false);
    expect(e.state.lockpick!.hits).toBe(3);
    expect(e.claimStamps(2)).toBe(true);
    expect(e.state.boostHands).toBe(6);
    expect(e.claimStamps(1)).toBe(false);
    expect(e.state.stamps).toBe(0);
  });
  it('retains base value when all three stops miss',()=>{
    const e=make();
    e.state.stamps=5;
    e.startLockpick();
    for(let i=0;i<3;i++)e.tapLockpick();
    e.claimStamps(1);
    expect(e.state.dataShards).toBe(5);
  });
  it('freezes real-time resources and disallows free-table upgrades, debt and automatic deals',()=>{
    const e=GameEngine.challenge(34);
    e.tick(30);e.applyOfflineProgress(Date.now()+81000);
    expect(e.state.bandwidth).toBe(50);
    expect(e.buyUpgrade('knuckles')).toBe(false);
    expect(e.buyOrUpgradeGhost(0)).toBe(false);
    e.state.credits=0;
    expect(e.takeCyberDebt()).toBe(false);
    expect(e.clickOverclock().crGain).toBe(0);
  });
  it('locks choices to the actual draft, reaches the end once and never rerolls the last boss',()=>{
    const e=GameEngine.challenge(712,true),s=e.state;
    for(let i=0;i<6;i++){
      expect(s.bossRemaining[i]).toBe(TRIAL_HP[i]);
      s.bossRemaining[i]=1;
      e.startHand();
      const r=s.round;
      const aces=s.deck.filter(c=>c.rank===14).slice(0,3);
      r.playerCards=aces;
      r.aiCards=s.deck.slice(7,10);
      e.playerShowdown();
      expect(r.outcome?.bossCleared).toBe(true);
      expect(e.startHand()).toBe(false);
      if(i<5) {
        expect(s.trial!.choices).toHaveLength(3);
        expect(e.pickRelic('missing')).toBe(false);
        expect(e.pickRelic(s.trial!.choices[0])).toBe(true);
      }
    }
    expect(s.trial?.status).toBe('won');
    expect(new Set(s.trial!.relics).size).toBe(5);
    expect(s.trial!.score).toBeGreaterThan(6000);
  });
  it('ends at the hand limit including voluntary folds',()=>{
    const e=GameEngine.challenge(81);
    for(let i=0;i<8;i++){e.startHand();e.playerFold()}
    expect(e.state.trial!.status).toBe('lost');
    expect(e.startHand()).toBe(false);
  });
  it('uses the real first-round defence and tracking rules',()=>{
    const e=GameEngine.challenge(32),s=e.state;
    e.startHand();e.playerCall();
    expect(s.round.aiPeeked).toBe(false);
    e.playerFold();
    s.currentVenue=3;
    expect(e.getHackCost('tell')).toBe(18);
    s.credits=10000;e.startHand();
    e.useHack('tell');
    expect(e.getHackCost('xray')).toBe(30);
  });
});

describe('Persistence and deck',()=>{
  it('keeps separate storage keys, reproduces the next draw and never overwrites a main save in preview mode',()=>{
    const store=fakeStorage(),a=table(81);
    a.peekCards();a.saveToStorage();
    const original=store.get(SAVE_KEY);
    const b=GameEngine.challenge(45);b.startHand();
    expect(store.has(TRIAL_KEY)).toBe(true);
    expect(store.get(SAVE_KEY)).toBe(original);
    const resumed=GameEngine.loadFromStorage().engine;
    expect(resumed.state.round.playerPeeked).toBe(true);
    const demo=GameEngine.loadFromStorage(9,true).engine;
    demo.tick(1);demo.saveToStorage();
    expect(store.get(SAVE_KEY)).toBe(original);
    for(const e of [a,resumed]){e.playerShowdown();e.startHand()}
    expect(a.state.round.playerCards).toEqual(resumed.state.round.playerCards);
    expect(resumed.importSaveString(b.exportSaveString())).toBe(false);
  });
  it('rejects malformed data without mutating the current run',()=>{
    const e=make(),before=e.state;
    const corrupt=make();
    corrupt.state.deck[1].uid=corrupt.state.deck[0].uid;
    expect(e.importSaveString(corrupt.exportSaveString())).toBe(false);
    expect(e.state).toBe(before);
    const store=fakeStorage();
    store.set(SAVE_KEY,'bad-data');
    const loaded=GameEngine.loadFromStorage().engine;
    loaded.tick(1);
    expect(store.get(SAVE_KEY)).toBe('bad-data');
  });
  it('converts legacy boss progress, preserves the deck and all balances',()=>{
    const s=table().state;s.version=1;s.bossRemaining[0]=1200;s.dataShards=14;
    const migrated=hydrate(JSON.parse(JSON.stringify(s)) as GameState,createInitialState());
    expect(migrated.bossRemaining[0]).toBe(VENUES[0].bossBankroll/2);
    expect(migrated.round.phase).toBe('betting');
    expect(migrated.dataShards).toBe(14);
    expect(migrated.deck).toEqual(s.deck);
    expect(migrated.credits).toBe(s.credits);
  });
  it('counts offline elapsed time once and expires fever even without ghosts',()=>{
    const e=make(),s=e.state;
    s.feverTimeLeft=16;s.feverLevel=1;
    const now=s.lastSavedAt+60000;
    e.applyOfflineProgress(now);
    expect(s.feverLevel).toBe(0);
    s.credits=1000;e.buyOrUpgradeGhost(0);
    const after=now+90000;
    expect(e.applyOfflineProgress(after)!.credits).toBeGreaterThan(0);
    expect(e.applyOfflineProgress(after)).toBeNull();
    expect(s.stats.ghostHandsTotal).toBe(s.ghostTables[0].handsPlayed);
  });
  it('calculates all 22100 standard hands and exact physical counts even with wilds and clones',()=>{
    const deck=createStandardDeck(1).deck;
    const counts=computeDeckOdds(deck);
    expect(counts.leopard).toBe(52/22100);
    expect(counts.straightFlush).toBe(48/22100);
    expect(counts.killer235).toBe(24/22100);
    const d=[...deck.slice(0,7),...deck.slice(11,15),...deck.slice(20,24),{...deck[0],uid:'c99'}];
    d[2].mod=d[7].mod=d[8].mod='quantum';
    const result=computeDeckOdds(d);
    const freq:Record<string,number>={};
    let total=0;
    for(let i=0;i<d.length;i++)for(let j=0;j<i;j++)for(let k=0;k<j;k++){
      const ev=evaluateHand([d[i],d[j],d[k]]);
      const key=ev.tier==='straight_flush'?'straightFlush':ev.tier;
      freq[key]=(freq[key]??0)+1;total++;
    }
    for(const [key,x] of Object.entries(result))if(key!=='killer235')expect(x).toBe((freq[key]??0)/total);
  });
});
