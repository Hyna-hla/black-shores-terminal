import { pier, storage } from '../../pier';
import '@fontsource/jetbrains-mono/latin-700.css';
import './styles.css';
import { CyberSynth } from './audio/synth';
import { GameEngine, createInitialState } from './engine/game';
import { HACKS } from './data/content';
import { FxCanvas } from './ui/fxCanvas';
import { GameUI } from './ui/render';
import type { FeedbackEvent, GameState, HackDef, Suit } from './types';

const params=new URLSearchParams(location.search);
const seed=params.get('seed');
const demo=params.has('new') || seed!==null;
const initial=GameEngine.loadFromStorage(seed && /^\d+$/.test(seed) ? Number(seed) : undefined,params.has('new'));
let free=initial.engine;
let engine=free;
const prior = GameEngine.loadFromStorage(undefined,false,true).engine;
let trial:GameEngine|null=prior.state.trial?prior:null;
const root=document.getElementById('app-root')!;
const synth=new CyberSynth();
const ui=new GameUI(root,engine);
const fx=new FxCanvas(document.getElementById('fx-canvas') as HTMLCanvasElement,root.querySelector('main'));
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const bestKey='cyber_zjh_high_v2';
const resumeKey='cyber_zjh_mode_v2';
let lastAction=0;
let lastWall=performance.now();
let lastRender=0;
let lastBest=0;
try { ui.best=lastBest=Number(storage().getItem(bestKey))||0 } catch { /* volatile */ }

function settings(){
  const p=engine.state.settings;
  synth.muted=p.muted || pier?.soundOn===false || !!pier?.paused;
  synth.volume=p.volume;
  fx.shakeStrength=motion.matches||pier?.juiceOn===false||p.reduceMotion ? 0 : p.shakeStrength;
  fx.reduceFlash=pier?.juiceOn===false || p.reduceFlash || p.reduceMotion || motion.matches;
}
motion.addEventListener('change',settings);
function feedback(ev:FeedbackEvent){
  synth.play(ev);
  if(engine.state.settings.reduceMotion||motion.matches)return;
  if(ev.type==='deal'){fx.trigger(ev);return}
  if(ev.type==='peek'||ev.type==='click')return;
  const box=root.querySelector(ev.type==='buy'?'#money':'#center')!.getBoundingClientRect();
  const result=ev.type.startsWith('win_') || ev.type==='loss';
  fx.trigger({...ev,originX:ev.originX??(box.x+box.width*.5),originY:ev.originY??(box.y+box.height*(result ? .1 : .82)),
    amountText:result?undefined:ev.amountText});
}
let detach=engine.onFeedback(feedback);
function highScore(){
  const t=engine.state.trial;
  if(!t || t.score<=ui.best)return;
  ui.best=t.score;
  if(!demo && ui.best>lastBest){
    try {storage().setItem(bestKey,String(ui.best));lastBest=ui.best} catch { /* volatile */ }
  }
}
function switchTo(next:GameEngine,carry=true){
  const p=engine.state.settings;
  if(next!==engine && (next.state.trial || !engine.state.trial)) engine.saveToStorage();
  detach();
  engine=next;
  if(carry) Object.assign(engine.state.settings,{muted:p.muted,volume:p.volume,shakeStrength:p.shakeStrength,reduceMotion:p.reduceMotion,reduceFlash:p.reduceFlash});
  engine.sandbox ||= demo;
  if(!engine.sandbox) {
    try { storage().setItem(resumeKey,engine.state.trial?'trial':'free') } catch { /* volatile */ }
  }
  detach=engine.onFeedback(feedback);
  settings();
  ui.hasTrial=!!trial;
  engine.autoPaused=false;
  lastWall=performance.now();
  ui.switchEngine(engine);
  if(engine.state.trial?.status==='draft')ui.open('draft');
  if(engine.state.trial && ['lost','won'].includes(engine.state.trial.status))ui.open('result');
}
function daySeed(){
  const d=new Date();
  return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
}

// Browser confirm() is suppressed inside a sandboxed game. Keep the decision
// in the same document, including Escape to cancel and keyboard focus restore.
let confirming=false;
async function ask(message:string):Promise<boolean>{
  if(!pier)return window.confirm(message);
  if(confirming)return false;
  confirming=true;
  const box=document.createElement('dialog');
  box.id='shore-confirm';
  box.setAttribute('aria-labelledby','shore-question');
  box.setAttribute('aria-describedby','shore-prompt');
  box.innerHTML='<h2 id="shore-question">确认操作</h2><p id="shore-prompt"></p><div><button type="button" autofocus>取消</button><button type="button">确认</button></div>';
  box.querySelector('p')!.textContent=message;
  const [cancel,yes]=box.querySelectorAll('button');
  document.body.append(box);
  try {
    return await new Promise<boolean>(resolve=>{
      cancel.onclick=()=>box.close('no');
      yes.onclick=()=>box.close('yes');
      box.onclose=()=>resolve(box.returnValue==='yes');
      box.showModal();
    });
  } finally {
    box.remove();
    confirming=false;
    lastWall=performance.now();
  }
}

async function dispatch(action:string, data:DOMStringMap={}, el?:HTMLElement){
  if(confirming || pier?.paused)return;
  const e=engine,s=e.state,r=s.round,t=s.trial,p=s.settings;
  const index=Number(data.index),id=data.id!,uid=data.uid!;
  const control=['main','peek','call','raise2','raise5','allin','fold','showdown','hack','pick-hand'].includes(action);
  if(control && (p.autoDeal || p.autoPlayMode!=='off'))e.stopAuto();
  switch(action){
    case 'main':
      if(t && t.status!=='playing')return ui.open(t.status==='draft'?'draft':'result');
      if(r.phase!=='betting' && s.credits<e.getVenue().ante){e.takeCyberDebt();break}
      e.mainAction();
      break;
    case 'pick-hand': ui.selectedHand=ui.selectedHand===index?-1:index;break;
    case 'peek':e.peekCards();break;
    case 'call':e.playerCall();break;
    case 'raise2':e.playerRaise(2);break;
    case 'raise5':e.playerRaise(5);break;
    case 'allin':e.playerAllIn();break;
    case 'showdown':e.playerShowdown();break;
    case 'fold':e.playerFold();break;
    case 'overclock':{
      const box=document.querySelector('.clock')!.getBoundingClientRect();
      e.clickOverclock(box.x+box.width*.5,box.y);break;
    }
    case 'hack':
      if(e.useHack(id as HackDef['id'],ui.selectedHand)){
        if(['swap','inject235'].includes(id)) ui.selectedHand=-1;
      }
      break;
    case 'jump':document.getElementById('group-'+id)?.scrollIntoView({block:'start'});return;
    case 'tab':return ui.open('menu',data.tab as GameState['activeTab']);
    case 'card-back':
      if(e.chooseCardBack(index)){
        ui.render();
        root.querySelector<HTMLButtonElement>(`[data-action="card-back"][data-index="${index}"]`)?.focus({preventScroll:true});
        ui.toast('牌背已更换');
      }
      return;
    case 'training':case 'tactics':case 'settings':case 'result':case 'history':case 'rules':case 'reward':
    case 'relics':case 'auto':case 'modes':return ui.open(action);
    case 'close':return ui.close();
    case 'tactic':e.chooseTactic(index);return ui.close();
    case 'pick-start':if(e.startLockpick())ui.refreshReward();return;
    case 'pick-tap':if(e.tapLockpick())ui.refreshReward();return;
    case 'claim':e.claimStamps(index);return ui.close();
    case 'relic':e.pickRelic(id);return ui.close();
    case 'free':{
      if(!t)return ui.close();
      e.saveToStorage();
      const report=free.applyOfflineProgress(Date.now());
      switchTo(free);
      if(report&&report.seconds>=60){ui.offlineReport=report;ui.open('offline')}
      return;
    }
    case 'resume':if(trial)switchTo(trial);return;
    case 'challenge':case 'daily':case 'retry':case 'seed-trial':{
      const custom = (document.getElementById('trial-seed') as HTMLInputElement|null);
      if(action==='seed-trial' && (!custom || !custom.value || !custom.reportValidity())){custom?.focus();return}
      if(trial && ['playing','draft'].includes(trial.state.trial!.status) && !await ask('重新开始会替换当前试炼，自由牌局进度保留。继续吗？'))return;
      const next=GameEngine.challenge(action==='seed-trial'?Number(custom!.value):action==='retry'?s.seed:action==='daily'?daySeed():createInitialState().seed,
        action==='daily'||(action==='retry'&&!!t?.daily));
      trial=next;
      switchTo(next);
      engine.saveToStorage();
      return;
    }
    case 'buy-upg':
      if(e.buyUpgrade(id) && id==='auto_dealer')ui.toast('已解锁托管，在牌桌菜单中开启');
      break;
    case 'ghost-buy':e.buyOrUpgradeGhost(index);break;
    case 'select-card':ui.selectedCardUid=uid;break;
    case 'set-suit':ui.targetSuit=id as Suit;break;
    case 'surg-suit':e.surgerySuitShift(uid,ui.targetSuit);break;
    case 'surg-purge':e.surgeryPurgeCard(uid);break;
    case 'surg-gold':e.surgeryGoldCard(uid);break;
    case 'surg-quantum':e.surgeryQuantumCard(uid);break;
    case 'surg-clone':e.surgeryCloneCard(uid);break;
    case 'quick-purge':if(!e.surgeryQuickPurgeLow())ui.toast('没有可削减的普通低牌');break;
    case 'reset-deck':if(await ask('恢复标准 52 张牌？已消耗的碎片不会返还。'))e.resetDeckToStandard();break;
    case 'select-venue':if(e.selectVenue(index))ui.close();break;
    case 'ascend':
      if(await ask('获得 '+e.getPendingBlackIce()+' 枚黑冰核心。重置本轮场馆、牌库、印记、分桌、义体与筹码。保留破甲训练、永久科技、成就和生涯记录。继续吗？')&&e.ascend())ui.close();
      break;
    case 'buy-asc':e.buyAscensionUpgrade(id);break;
    case 'auto-mode':
      p.autoDeal=index===1;
      p.autoPlayMode=(['off','off','blind_rush','safe','shark'] as const)[index];
      e.saveToStorage();return ui.close();
    case 'stop-auto':e.stopAuto();break;
    case 'toggle-mute':case 'toggle-motion':case 'toggle-flash':{
      const key=action==='toggle-mute'?'muted':action==='toggle-flash'?'reduceFlash':'reduceMotion';
      p[key]=!p[key];
      settings();
      if(el && ui.activeModal==='settings') el.textContent=key==='muted'?p.muted?'已静音':'已开启':p[key]?'开启':'关闭';
      if(!p.muted)synth.play({type:'click'});
      e.saveToStorage();break;
    }
    case 'export-save':case 'import-save':{
      const box=document.getElementById('save-box') as HTMLTextAreaElement;
      const msg=document.getElementById('save-message')!;
      if(action==='export-save'){
        box.value=e.exportSaveString();box.select();
        msg.textContent='已选中存档码，可按 Ctrl+C 复制。';
        void navigator.clipboard?.writeText(box.value).then(()=>{msg.textContent='已复制存档码。'}).catch(()=>{});
      }else if(box.value.trim() && await ask('确认使用粘贴的存档替换当前模式的进度？')){
        if(e.importSaveString(box.value)){
          e.sandbox=demo;e.saveToStorage();switchTo(e,false);ui.toast('存档已载入');
        }else msg.textContent='存档不完整或模式不符，原进度已保留。';
      }
      return;
    }
    case 'hard-reset':
      if(!t&&await ask('清除自由牌局的所有进度、永久科技和成就？')){
        free=new GameEngine();switchTo(free,false);engine.saveToStorage();
      }
      return;
    default:return;
  }
  highScore();ui.render();
}

root.addEventListener('click',ev=>{
  const el=(ev.target as Element)?.closest<HTMLElement>('[data-action]');
  if(!el || el.matches(':disabled'))return;
  dispatch(el.dataset.action!,el.dataset,el);
});
root.addEventListener('input',ev=>{
  const el=ev.target as HTMLInputElement;
  if(!el.dataset.range)return;
  const key=el.dataset.range as 'shakeStrength'|'volume';
  engine.state.settings[key]=Number(el.value)/100;
  settings();
  engine.saveToStorage();
});
let usingTab=false;
window.addEventListener('pointerdown',()=>{usingTab=false;synth.unlock()});
window.addEventListener('keydown',ev=>{
  if(pier?.paused||confirming)return;
  if(ev.key==='Tab') usingTab=true;
  if(ev.key==='Enter' && ev.target instanceof HTMLInputElement && ev.target.id==='trial-seed'){ev.preventDefault();dispatch('seed-trial');return}
  if(ev.ctrlKey || ev.altKey || ev.metaKey || ev.isComposing)return;
  if(ui.activeModal==='reward' && ev.code==='Space' && engine.state.lockpick) {
    ev.preventDefault();
    if(!ev.repeat)dispatch('pick-tap');
    return;
  }
  if(ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement || ui.activeModal)return;
  const key=ev.key.toLowerCase();
  const target=ev.target as HTMLElement;
  if(usingTab && target.closest?.('[data-action]') && ['enter',' '].includes(key)){
    if(target.getAttribute('role')==='button'){ev.preventDefault();target.click()}
    return;
  }
  const act:Record<string,string>={enter:'main',' ':'overclock','1':'peek','2':'call','3':'raise2','4':'raise5','5':'showdown','6':'allin','f':'fold'};
  const idx='qwert'.indexOf(key);
  if(!act[key]&&idx<0)return;
  ev.preventDefault();
  if(ev.repeat || performance.now()-lastAction<42)return;
  lastAction=performance.now();
  synth.unlock();
  if(idx>=0) dispatch('hack',{id:HACKS[idx].id});
  else dispatch(act[key]);
});
let hidden=false;
function pause(){
  if(!hidden){engine.saveToStorage();hidden=true}
}
function resume(){
  if(!hidden)return;
  hidden=false;
  const report=engine.applyOfflineProgress(Date.now());
  if(report&&report.seconds>=60&&!ui.activeModal){ui.offlineReport=report;ui.open('offline')}
  lastWall=performance.now();ui.render();
}
document.addEventListener('visibilitychange',()=>document.hidden?pause():resume());
window.addEventListener('pagehide',pause);
window.addEventListener('pageshow',resume);
ui.hasTrial=!!trial;
let returnToTrial=false;
try {returnToTrial=!demo && storage().getItem(resumeKey)==='trial'} catch { /* volatile */ }
if(returnToTrial && trial) switchTo(trial,false);
else if(initial.offlineReport && initial.offlineReport.seconds>=60){ui.offlineReport=initial.offlineReport;ui.open('offline')}
settings();
ui.render();
function frame(now:number){
  if(!hidden&&!pier?.paused&&!confirming){
    const dt=Math.max(0,(now-lastWall)/1000);
    lastWall=now;
    if(dt>5){
      engine.state.lastSavedAt=Date.now()-Math.floor(dt*1000);
      engine.applyOfflineProgress(Date.now());
    }
    else engine.tick(dt);
    fx.feverActive=engine.state.feverTimeLeft>0;
    fx.updateAndDraw(dt);
    ui.updateFastVisuals();
    ui.updateLock(dt);
    if(now-lastRender>135){lastRender=now;ui.render()}
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
Object.assign(window,{__CYBER_ZJH__:{get engine(){return engine},ui,fx}});

pier?.connect({
  save(){ highScore();engine.saveToStorage(); },
  stop(){lastWall=performance.now();settings()},
  options:settings
});
