import { pier } from '../../pier';
import { TrialPanel } from './ui/trial';
import './ui/styles.css';
import { CyberAudioSynth } from './audio/synth';
import { TowerCamera } from './render/camera';
import { TowerRenderer } from './render/renderer';
import { paintSkyline } from './render/skyline';
import { VfxManager } from './render/vfx';
import { CURSOR_MAX_HEAT, FLOOR_HEIGHT, SHAFT_WIDTH } from './sim/constants';
import { GameEngine } from './sim/engine';
import { TRAILS } from './sim/trails';
import { clearStorage, deserializeSave, loadFromStorage, saveToStorage } from './sim/save';
import type { CameraMode, SimEvent } from './sim/types';
import { ElevatorUI, floorName } from './ui/elevator';
import { formatEventTicker, formatNumber } from './ui/format';
import { SidebarUI } from './ui/sidebar';
import { icon, loadIcons } from './ui/icons';

const el = (id: string) => document.getElementById(id)!;
const button = (id: string) => el(id) as HTMLButtonElement;
const text = (id:string, value:string) => {
  if(el(id).textContent!==value) el(id).textContent=value;
};
const saved=loadFromStorage();
let engine = new GameEngine(saved ?? undefined);
let vfx = new VfxManager();
const audio = new CyberAudioSynth();
let camera = new TowerCamera();
const canvas = el('game-canvas') as HTMLCanvasElement;
const stage = el('stage-canvas-wrap');
const renderer = new TowerRenderer(canvas);
const guide = el('guide') as HTMLDialogElement;
const drop = button('btn-manual-drop');
const nudge = button('btn-nudge');
const skill = button('btn-skill');
const fever = button('fever-trigger');
const app = el('app');
const mobile = matchMedia('(max-width:950px)');
const modes:CameraMode[]=['focus','panorama','deepest','chosen'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
if(!saved && reduced.matches) {
  engine.settings.reduceFlash = true;
  engine.settings.reduceShake = true;
}
let selected = 1;
let paused = false;
let dropPointer:number|null=null;
let cursorPointer:number|null=null;
let cursorPosition:{x:number;y:number}|null=null;
let dropKey=false;
let holdTimer=0;
let lastTime=performance.now();
let hudElapsed=0;
let storageIssue=false;
let width=0, height=0;
let dirty=true;
loadIcons();

function closePanels() {
  app.classList.remove('show-floors','show-console');
}
function showConsole() {
  closePanels();
  if(mobile.matches) app.classList.add('show-console');
}
function setMode(mode: CameraMode) {
  camera.setMode(mode);
  engine.settings.cameraMode=mode;
  syncCameraButtons(mode);
  if(mode==='focus') camera.jumpToFloor(selected);
  if (paused && width) camera.update(engine,width,height,0);
  dirty=true;
}
function syncCameraButtons(mode:CameraMode) {
  for(const btn of document.querySelectorAll<HTMLButtonElement>('[data-cam]')) {
    const on=btn.dataset.cam===mode;
    btn.classList.toggle('active',on);
    btn.setAttribute('aria-pressed',String(on));
  }
}
function jump(f:number) {
  selected=Math.min(engine.run.maxUnlockedFloor,Math.max(1,f));
  camera.jumpToFloor(selected);
  if (paused) camera.update(engine,width,height,0);
  dirty=true;
}
const elevator=new ElevatorUI(el('elevator-list'),f=>{
  jump(f); closePanels();
},block=>{
  if(engine.toggleWarpBlock(block)){
    const on=engine.run.enabledWarpBlocks.includes(block);
    sidebar.showToast(on?'跃迁光纤已开启':'跃迁光纤已关闭',`${floorName(block*5+1)} – ${floorName(block*5+5)} · ${on?'快速穿过并自动结算':'恢复逐层下落'}`);
  }
});
const sidebar=new SidebarUI({
  onSelectFloor:jump,
  onReplaceSave:(raw)=>{
    engine=new GameEngine(deserializeSave(raw));
    restart();
  },
  onHardReset:()=>{
    clearStorage();
    engine=new GameEngine();
    restart();
    sidebar.showToast('主局已清除','已回到初始深井，保留试炼纪录','warn');
  },
  onSettingsChanged:syncTools,
  onPurchase:()=>audio.click(),
  onRestart:restart,
});

// A trial never replaces the campaign's save, RNG, active marbles or pending effects.
let campaign:{engine:GameEngine;vfx:VfxManager;camera:TowerCamera;selected:number;paused:boolean}|null=null;
const trials=new TrialPanel(floor=>{
  if(!campaign){
    save();
    stopInput();
    campaign={engine,vfx,camera,selected,paused};
    camera=new TowerCamera();
  }
  const settings=engine.settings;
  engine=GameEngine.forTrial(floor);
  Object.assign(engine.settings,{volume:settings.volume, muted:settings.muted, illustrated:settings.illustrated,
    reduceFlash:settings.reduceFlash,reduceShake:settings.reduceShake});
  selected=floor;
  vfx=new VfxManager();
  enterSession(false);
},()=>{
  if(!campaign)return;
  const original=campaign;
  original.engine.settings.muted=engine.settings.muted;
  engine=original.engine;
  camera=original.camera;
  vfx=original.vfx;
  selected=original.selected;
  campaign=null;
  enterSession(original.paused,true);
  save();
});
function enterSession(pause:boolean,restore=false){
  stopInput();
  closePanels();
  el('toast-layer').replaceChildren();
  el('offline-banner').classList.add('hidden');
  trials.setEngine(engine);
  paused=!pause;
  togglePause();
  if(!restore) setMode(engine.settings.cameraMode);
  else syncCameraButtons(camera.mode);
  syncTools();
  if (!restore || stage.clientWidth!==width || stage.clientHeight!==height) resize();
  else dirty=true;
  lastTime=performance.now();
}

function restart() {
  stopInput();
  vfx=new VfxManager();
  el('toast-layer').replaceChildren();
  el('offline-banner').classList.add('hidden');
  sidebar.resetTicker();
  jump(1);
  setMode(engine.settings.cameraMode);
  syncTools();
  updateHud();
  save();
}

function syncTools() {
  dirty=true;
  app.classList.toggle('illustrated',engine.settings.illustrated!==false);
  const {muted,volume,autoSweep}=engine.settings;
  audio.setMuted(muted || pier?.soundOn===false || !!pier?.paused);
  audio.setVolume(volume);
  const mute=button('btn-mute');
  mute.innerHTML=icon(muted?'mute':'audio');
  mute.setAttribute('aria-label',mute.title=muted?'开启声音':'静音');
  mute.setAttribute('aria-pressed',String(muted));
  const sweep=button('btn-sweep');
  sweep.classList.toggle('active',autoSweep);
  sweep.setAttribute('aria-pressed',String(autoSweep));
  sweep.querySelector('span')!.textContent=autoSweep?'自动巡航':'手动瞄准';
}
function stopInput() {
  dropPointer=cursorPointer=cursorPosition=null;
  dropKey=false;
  drop.classList.remove('pressed');
  engine.setCursorField(engine.cursorX,engine.cursorY,false);
}
function suspended() {
  return paused || !!pier?.paused || guide.open || document.hidden || trials.blocksPlay || !!engine.trial?.done;
}
function togglePause() {
  paused=!paused;
  app.classList.toggle('paused',paused);
  stopInput();
  dirty=true;
  const btn=button('btn-pause');
  btn.classList.toggle('active',paused);
  btn.innerHTML=icon(paused?'play':'pause');
  btn.setAttribute('aria-label',paused?'继续':'暂停');
  btn.title=(paused?'继续':'暂停')+' · P';
  el('resume').classList.toggle('hidden',!paused);
  updateHud();
}
function fire(x?:number) {
  if (suspended()) return;
  if(engine.trial && (!engine.trial.remaining || engine.trial.cooldown>0))return;
  engine.manualDrop(x);
  pier?.progress('drop');
  audio.click(true);
  holdTimer=0.14;
  drop.classList.add('pressed');
}
function shake() {
  if (!suspended()) engine.triggerNudge(selected);
}
function cast() {
  if (!suspended()) engine.triggerSkill(selected);
}
function rage() {
  if (!suspended()) engine.triggerFever();
}
function resize() {
  const rect=stage.getBoundingClientRect();
  width=Math.max(1,Math.floor(rect.width));
  height=Math.max(1,Math.floor(rect.height));
  renderer.resize(width,height,devicePixelRatio);
  paintSkyline(el('skyline') as HTMLCanvasElement);
  if(camera.mode==='focus') camera.jumpToFloor(selected);
  camera.update(engine,width,height,0);
  dirty=true;
}
function save() {
  const success=saveToStorage((campaign?.engine??engine).exportSaveData(Date.now(),document.hidden));
  if (!success && !storageIssue) sidebar.showToast('无法自动保存','请在档案中复制存档，以便稍后恢复','warn');
  storageIssue=!success;
}
function offline() {
  const off=engine.applyOfflineReturn(Date.now());
  if(off.credits>0) {
    sidebar.showOfflineBanner(off.elapsedSec,off.credits);
    save();
  }
}
function updateHud() {
  const active=engine.feverTimer>0;
  const pct=active ? engine.feverTimer/engine.getFeverDuration()*100 : engine.tiltMeter;
  el('fever-fill').style.width=Math.min(100,pct)+'%';
  text('fever-pct',active?engine.feverTimer.toFixed(1)+'s':pct>=100?'引爆':Math.floor(pct)+'%');
  fever.classList.toggle('ready',!active&&pct>=100);
  fever.classList.toggle('active',active);
  fever.disabled=paused || active || pct<100;
  app.classList.toggle('fever',active);
  const heatPct=engine.cursorHeat/CURSOR_MAX_HEAT*100;
  el('heat-fill').style.width=heatPct+'%';
  el('heat-fill').classList.toggle('hot',engine.cursorOverheated||heatPct>75);
  text('heat-title',engine.cursorOverheated?'过热冷却':'引力热量');
  drop.disabled=paused || engine.trial?.remaining===0;
  const lock=engine.nudgeTiltLock;
  const cd=lock||engine.nudgeCooldown;
  text('nudge-status',cd>0?(lock?'锁 ':'')+cd.toFixed(1)+'s':'Space');
  nudge.disabled=paused || cd>0;
  const names={slowmo:'时空缓滞',singularity:'量子奇点',demolition:'拆迁火炮'};
  const charge=Math.min(100,Math.floor(engine.skillCharge/engine.getSkillChargeNeeded()*100));
  text('skill-label',names[engine.run.activeSkill]);
  text('skill-status',engine.skillTimer>0?engine.skillTimer.toFixed(1)+'s':charge>=100?'E':charge+'%');
  skill.style.setProperty('--charge',charge+'%');
  skill.disabled=paused || charge<100 || engine.skillTimer>0;
  skill.classList.toggle('ready',!skill.disabled);
  el('combo').classList.toggle('hidden',engine.combo<3);
  text('combo-count','×'+engine.combo);
  el('mobile-streak').classList.toggle('hidden',engine.combo<3);
  text('mobile-streak','×'+engine.combo);
  el('combo-time').style.width=engine.comboTimer/1.5*100+'%';
  if(engine.trial){trials.update(engine.trial);return;}
  elevator.update(engine,selected);
  sidebar.update(engine,selected);
}

function processEvents(events:SimEvent[],now:number) {
  vfx.ingestEvents(events,(pier?.juiceOn===false||Boolean(engine.settings.reduceFlash)),!!engine.trial);
  audio.handleEvents(events,engine.feverTimer>0,now);
  for(const ev of events) {
    const line=engine.trial?null:formatEventTicker(ev);
    if(line) sidebar.pushTicker(line);
    if(ev.type==='skill_cast')pier?.progress('skill');
    if(ev.type==='nudge_breach')pier?.progress('assist');
    if(ev.type==='trail_unlocked'){
      const t=TRAILS[ev.index];
      sidebar.showToast('尾迹解锁 · '+t.name,t.goal+' '+t.need+'　到弹夹下方换装');
      sidebar.pushTicker(t.name+' 尾迹已收录');
    } else if(ev.type==='first_breach'){
      sidebar.showToast(`首次抵达 ${floorName(ev.floor)}`,`+${formatNumber(ev.credits)} 数据币${ev.keys>0?' · +'+ev.keys+' 密钥':''}`);
    } else if(ev.type==='boss_kill' && !engine.trial) {
      sidebar.showToast(floorName(ev.floor)+' 防火墙已击破',`+${ev.keys} 密钥${ev.unlockedChip?' · 已解锁新芯片':''}`,'boss');
    } else if(ev.type==='directive_complete') {
      sidebar.showToast('挑战完成','已获得永久奖励','boss');
    } else if(ev.type==='tilt_lock' && !engine.trial) {
      sidebar.pushTicker('连续拍台过快，拍台已锁定 5 秒');
    } else if(ev.type==='lock_open' && !engine.trial) {
      sidebar.pushTicker(floorName(ev.floor)+' 闸门打开');
    } else if(ev.type==='nudge' && !engine.trial){
      sidebar.pushTicker(ev.dir<0?'向左拍台 · 4 秒后可再次拍台':'向右拍台 · 4 秒后可再次拍台');
    }
  }
}

const unlock=()=>audio.unlock();
window.addEventListener('pointerdown',unlock,{once:true});
window.addEventListener('keydown',unlock,{once:true});
el('camera-controls').addEventListener('click',e=>{
  const btn=(e.target as Element).closest<HTMLButtonElement>('[data-cam]');
  if (btn) setMode(btn.dataset.cam as CameraMode);
});
el('btn-sweep').onclick=()=>{
  engine.settings.autoSweep=!engine.settings.autoSweep;
  engine.setDropperTargetX(engine.dropperX);
  syncTools();
};
el('btn-mute').onclick=()=>{
  engine.settings.muted=!engine.settings.muted;
  syncTools();
};
el('btn-pause').onclick=togglePause;
el('resume').onclick=togglePause;
el('btn-trial').addEventListener('pointerdown',stopInput);
el('trial-brief').addEventListener('click',stopInput);
el('btn-help').onclick=()=>{stopInput();guide.showModal();};
guide.addEventListener('close',()=>{lastTime=performance.now();dirty=true;});
el('btn-hack').onclick=()=>{sidebar.openTab('hack');showConsole();};
el('btn-settings').onclick=()=>{sidebar.openTab('archive');showConsole();};
el('mobile-console').onclick=showConsole;
el('close-console').onclick=closePanels;
el('mobile-floor').onclick=()=>app.classList.add('show-floors');
document.querySelector<HTMLButtonElement>('.scrim')!.onclick=closePanels;
mobile.addEventListener('change',closePanels);
fever.onclick=rage;
nudge.onclick=shake;
skill.onclick=cast;

drop.addEventListener('pointerdown',e=>{
  if (suspended() || e.button!==0 || dropPointer!==null) return;
  dropPointer=e.pointerId;
  drop.setPointerCapture(e.pointerId);
  fire();
});
drop.addEventListener('click',e=>{
  if(e.detail===0 && !dropKey) fire();
});
drop.addEventListener('lostpointercapture',()=>{
  dropPointer=null;
  if(!dropKey) drop.classList.remove('pressed');
});

function point(e:PointerEvent) {
  const rect=canvas.getBoundingClientRect();
  return {x:e.clientX-rect.left,y:e.clientY-rect.top};
}
function updatePointer(p:{x:number;y:number},active:boolean) {
  const w=camera.screenToWorld(p.x,p.y);
  const inside=w.x>=0&&w.x<=SHAFT_WIDTH&&w.y>=0&&w.y<=engine.run.maxUnlockedFloor*FLOOR_HEIGHT;
  if(inside && !engine.settings.autoSweep) engine.setDropperTargetX(w.x);
  engine.setCursorField(w.x,w.y,inside && active);
  return inside?w:null;
}
canvas.addEventListener('pointerdown',e=>{
  if(suspended()) return;
  if(e.button===2) {shake();return;}
  if(e.button!==0 || cursorPointer!==null) return;
  const p=point(e);
  const world=updatePointer(p,true);
  if(!world) return;
  cursorPointer=e.pointerId;
  cursorPosition=p;
  canvas.setPointerCapture(e.pointerId);
  selected=engine.trial?.floor??Math.min(engine.run.maxUnlockedFloor,Math.floor(world.y/FLOOR_HEIGHT)+1);
  if(world.y-((engine.trial?.floor??1)-1)*FLOOR_HEIGHT<108){
    engine.setDropperTargetX(world.x);
    fire(world.x);
  }
});
canvas.addEventListener('pointermove',e=>{
  if(suspended()) return;
  if(cursorPointer===e.pointerId) {
    cursorPosition=point(e);
    updatePointer(cursorPosition,true);
  } else if(cursorPointer===null && !engine.settings.autoSweep) updatePointer(point(e),false);
});
canvas.addEventListener('lostpointercapture',e=>{
  if(e.pointerId===cursorPointer){
    cursorPointer=cursorPosition=null;
    engine.setCursorField(engine.cursorX,engine.cursorY,false);
  }
});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  if(suspended()||engine.trial)return;
  const units=e.deltaMode===1?18:e.deltaMode===2?height:1;
  camera.scrollBy(e.deltaY*units*0.95);
  selected=Math.min(engine.run.maxUnlockedFloor,Math.max(1,1+Math.floor(camera.targetWorldY/FLOOR_HEIGHT)));
},{passive:false});

window.addEventListener('blur',stopInput);
window.addEventListener('keyup',e=>{
  if(e.code==='KeyZ') {
    dropKey=false;
    if(dropPointer===null) drop.classList.remove('pressed');
  }
});
let keyboardFocus=false;
window.addEventListener('pointerdown',()=>keyboardFocus=false);
window.addEventListener('keydown',e=>{
  if(pier?.paused)return;
  if(e.code==='Tab') keyboardFocus=true;
  if(e.ctrlKey || e.metaKey || e.altKey || guide.open || trials.blocksPlay) return;
  if(e.code==='Escape') {closePanels();return;}
  if(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if(e.repeat && !['ArrowLeft','ArrowRight'].includes(e.code)) {
    if(e.code==='Space')e.preventDefault();
    return;
  }
  if(e.code==='KeyP') {togglePause();return;}
  if(suspended()) return;
  if(e.code==='Space'){
    if (keyboardFocus && e.target instanceof HTMLButtonElement && e.target!==nudge) return;
    e.preventDefault();
    shake();
  } else if(e.code==='KeyZ') {dropKey=true;fire();}
  else if(e.code==='KeyE') cast();
  else if(e.code==='KeyF') rage();
  else if(e.code==='ArrowDown'||e.code==='ArrowUp'){
    e.preventDefault();
    if(!engine.trial)jump(selected+(e.code==='ArrowDown'?1:-1));
  } else if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
    e.preventDefault();
    if(engine.settings.autoSweep) {
      engine.settings.autoSweep=false;
      engine.setDropperTargetX(engine.dropperX);
      syncTools();
    }
    engine.setDropperTargetX(engine.dropperTargetX+(e.code==='ArrowLeft'?-1:1)*16);
  } else if(!engine.trial && /^[1-4]$/.test(e.key)) setMode(modes[Number(e.key)-1]);
});
setInterval(()=>{if(!document.hidden&&!pier?.paused) save();},5000);
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{
  stopInput();
  if(document.hidden) {
    // Stamp the departure time once. Do not advance it while the tab sleeps.
    (campaign?.engine??engine).lastActiveAt=Date.now();
    save();
  } else {
    if(!paused&&!campaign&&!pier?.paused) offline();
    lastTime=performance.now();
    dirty=true;
  }
});

function frame(now:number) {
  if(pier?.paused){lastTime=now;requestAnimationFrame(frame);return}
  const dt=Math.min(0.1,Math.max(0,(now-lastTime)/1000));
  lastTime=now;
  if(!suspended()){
    const step=vfx.update(dt,engine.marbles,(pier?.juiceOn===false||Boolean(engine.settings.reduceShake)));
    camera.shakeOffsetX=step.shakeX;
    camera.shakeOffsetY=step.shakeY;
    if(!step.pausedByHitStop) {
      if(dropPointer!==null || dropKey) {
        holdTimer-=dt;
        if(holdTimer<=0) {
          const remainder=holdTimer;
          fire();
          holdTimer=Math.max(0,holdTimer+remainder);
        }
      } else drop.classList.remove('pressed');
      if(cursorPosition) updatePointer(cursorPosition,true);
      const events=engine.stepFrame(dt);
      if(engine.trial?.done) {stopInput();trials.update(engine.trial);}
      if(events.length) processEvents(events,now);
      audio.tickFeverMusic(engine.feverTimer>0,dt);
    }
    camera.update(engine,width,height,dt);
    if((camera.mode==='deepest'||camera.mode==='chosen') && cursorPointer===null){
      selected=camera.getVisibleFloorRange(engine.run.maxUnlockedFloor).centerFloor;
    }
    dirty=true;
  } else if(engine.trial?.done && !trials.blocksPlay && !paused && !document.hidden) {
    const step=vfx.update(dt,engine.marbles,(pier?.juiceOn===false||Boolean(engine.settings.reduceShake)));
    camera.shakeOffsetX=step.shakeX;
    camera.shakeOffsetY=step.shakeY;
    dirty=true;
  }
  if(dirty) {
    renderer.render(engine,camera,vfx,selected);
    dirty=false;
  }
  hudElapsed+=dt;
  if(hudElapsed>=0.1) {
    hudElapsed%=0.1;
    updateHud();
  }
  requestAnimationFrame(frame);
}

setMode(engine.settings.cameraMode);
syncTools();
if(saved) offline();
sidebar.openTab('army');
resize();
updateHud();
new ResizeObserver(resize).observe(stage);
window.addEventListener('resize',resize);
requestAnimationFrame(frame);

pier?.connect({
  save,
  stop(){stopInput();lastTime=performance.now();syncTools()},
  options:syncTools
});
