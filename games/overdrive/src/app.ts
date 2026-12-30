import {WebGLRenderer} from 'three'
import {configureRenderer} from './art/world'
import {LocalSave,stats,upgradeGoal,type History} from './profile'
import {pier} from '../../pier'
import {Battle,type Controls} from './battle'
import {createLobby,$,say} from './ui/lobby'
import {showReport} from './ui/match'
import {licensed} from './expedition'
import {actionFor} from './bindings'
import type {Core} from './links'

const save=new LocalSave()
let profile=save.load()
const input:Controls={keys:new Set(),left:false,right:false}
const canvas=$<HTMLCanvasElement>('game'),renderer=new WebGLRenderer({canvas,antialias:true})
const hold=$<HTMLDialogElement>('shore-hold'),confirm=$<HTMLDialogElement>('confirm')
const capture=$('capture'),report=$('report')
const modal=()=>!!document.querySelector('dialog[open]')
let battle:Battle|undefined,shopping=false,paused=false,waiting=false,requesting=false
let trial:Core|undefined
let previous=0,frameId=0,lockRevision=0,frames=0,sampleAt=0
let opening:History|undefined,lastRun:History|undefined
configureRenderer(renderer)
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
function resize(){
  renderer.setSize(innerWidth,innerHeight,false)
  if(battle){
    battle.resize()
    renderer.render(battle.scene,battle.camera)
  }
}
addEventListener('resize',resize)
resize()
function persist(force=false){
  const ok=save.write(profile,force)
  if(!ok)say(save.status)
  return ok
}
const lobby=createLobby({
  lastRun:()=>lastRun,openGun:()=>openShop('gun'),
  tryCore:id=>{
    if(battle||!shopping||!licensed(profile,'range'))return
    closeShop();trial=id;start()
  },
  read:()=>profile,change:force=>{persist(force)},close:closeShop,playing:()=>!!battle,
  replace:p=>{
    const previous=profile
    profile=p
    if(persist(true)){lastRun=undefined;say('已导入存档')}
    else profile=previous
  }
})
function active(){
  return !!battle&&!shopping&&!paused&&!waiting&&!requesting&&!document.hidden&&document.pointerLockElement===canvas
}
function suspend(){
  ++lockRevision
  requesting=false
  battle?.clear()
  if(frameId)cancelAnimationFrame(frameId)
  frameId=0
  if(document.pointerLockElement===canvas)document.exitPointerLock()
  pier?.expand(false)
}
function lostAim(){
  if(!battle||battle.choosing||shopping||paused)return
  waiting=true;suspend()
  capture.hidden=false
  $('recapture').focus({preventScroll:true})
  persist()
}
function locked(){
  if(!battle||shopping||paused||document.hidden){suspend();return}
  if(document.pointerLockElement!==canvas)return
  requesting=waiting=false;capture.hidden=true
  canvas.focus({preventScroll:true})
  pier?.expand(true)
  previous=sampleAt=performance.now();frames=0
  $('fps').hidden=!profile.opts.fps;$('fps').textContent=''
  if(!frameId)frameId=requestAnimationFrame(frame)
}
function aim(){
  if(!battle||shopping||paused||requesting)return
  if(document.pointerLockElement===canvas){locked();return}
  requesting=true;waiting=false;capture.hidden=true
  canvas.focus({preventScroll:true})
  const rev=++lockRevision
  function failed(){
    if(rev!==lockRevision||!requesting)return
    lostAim()
    say('点击「继续瞄准」重新捕获鼠标')
  }
  try{
    // The browser API returns void in the current DOM lib. Chromium may still
    // expose a promise on some builds, so handle that optional extension at
    // runtime without making the type checker depend on it.
    const result=canvas.requestPointerLock() as unknown as Promise<unknown>|undefined
    result?.then(()=>{if(rev===lockRevision&&requesting)locked()}).catch(failed)
    setTimeout(failed,1600)
  }catch{failed()}
}
function start(){
  if(battle||paused||shopping||modal())return
  if(!licensed(profile,profile.ops.mode)||!profile.unlocked.includes(profile.map)){say('请先在大厅用赏金解锁所选玩法和战区');return}
  report.hidden=true
  $('lobby').classList.add('hidden')
  $('toast').classList.remove('show')
  try{
    opening=stats(profile)
    const launch=trial?{...profile,ops:{...profile.ops,mode:'range' as const}}:profile
    battle=new Battle(launch,input,()=>persist())
    if(trial)battle.cycleTrial(trial)
    battle.unlockAudio()
    renderer.render(battle.scene,battle.camera)
    pier?.entered()
    aim()
  }catch(error){
    console.error(error)
    end()
    say('战区加载失败，请检查显卡状态后重试')
  }
}
function end(complete=false){
  const result=complete?battle?.op.result:undefined
  suspend()
  if(battle&&opening&&!battle.isRange){
    const now=stats(profile)
    lastRun={...now,kills:now.kills-opening.kills,deaths:now.deaths-opening.deaths,best:battle.op.top,headshots:now.headshots-opening.headshots,earned:now.earned-opening.earned,seconds:now.seconds-opening.seconds}
  }
  opening=undefined
  battle?.dispose();battle=undefined
  renderer.renderLists.dispose()
  shopping=waiting=false
  capture.hidden=true
  lobby.hideArmory()
  $('hud').classList.add('hidden')
  $('lobby').classList.remove('hidden')
  $('toast').classList.remove('show')
  lobby.menu();persist()
  if(result){
    showReport(result,profile.money,upgradeGoal(profile))
    const track=$('report-goal')
    if(track)track.onclick=()=>openShop('boost')
    const cases=$('report-case')
    if(cases)cases.onclick=()=>{
      if(!profile.ops.cases){cases.textContent='本次补给已领取';return}
      lobby.openCases()
      $('cases').addEventListener('close',()=>{
        cases.textContent=profile.ops.cases?'剩余 '+profile.ops.cases+' 箱　打开 →':'本次补给已领取'
        if(!profile.ops.cases)$<HTMLButtonElement>('report-case').disabled=true
      },{once:true})
    }
  }else if(trial){
    trial=undefined;openShop('links')
  }else toLobby()
}
function toLobby(){
  report.hidden=true
  $('start').focus({preventScroll:true})
}
function openShop(tab?:'gun'|'boost'|'links'){
  if(shopping||paused||modal())return
  if(battle?.isRange){
    if(battle.op.drill)say('按 T 退出抢断练习，再按 B 试用联动')
    else if(active())battle.cycleTrial()
    return
  }
  if(battle?.op.mode==='relay'){say('接力使用本局配枪，完赛后可进入强化中心');return}
  if(battle?.inBreak||battle?.finished)return
  shopping=true
  toLobby()
  suspend();capture.hidden=true
  if(battle)persist()
  lobby.armory(tab)
}
function closeShop(){
  if(!shopping||paused)return
  shopping=false;lobby.hideArmory()
  if(battle){battle.syncEquipment();aim()}
  else{lobby.menu();$('open-armory').focus({preventScroll:true})}
}
function pause(value:boolean){
  paused=value
  if(value){
    suspend()
    capture.hidden=true
  }else if(battle&&!shopping&&!battle.choosing){
    if(document.hasFocus()&&navigator.userActivation.isActive)aim()
    else lostAim()
  }
}
function togglePause(){
  if(pier){pier.pause();return}
  if(!paused){pause(true);persist();hold.showModal()}
  else{hold.close();pause(false)}
}
function frame(t:number){
  frameId=0
  if(!active()||!battle)return
  let dt=Math.min(.25,Math.max(0,(t-previous)/1000))
  if(profile.opts.fps)frames++
  if(profile.opts.fps&&t-sampleAt>=600){
    $('fps').textContent=Math.round(1000*frames/(t-sampleAt))+' FPS'
    frames=0;sampleAt=t
  }
  previous=t
  // Keep collision and fire cadence stable on slower GPUs without slowing
  // the match clock to the render rate. Paused time is discarded by locked().
  do{
    const step=Math.min(1/45,dt)
    battle.tick(step,pier?.juiceOn??true,pier?.soundOn??true)
    dt-=step
    if(battle.finished){end(true);return}
    if(battle.choosing){
      suspend()
      $('draft').querySelector<HTMLButtonElement>('[data-draft]')?.focus({preventScroll:true})
      return
    }
  }while(dt>.00001)
  renderer.render(battle.scene,battle.camera)
  battle.presentScan()
  // A completed drill has no live clock or moving scenery. Keep input
  // and pointer lock, but send no new frames until the next round.
  if(battle.op.drill?.done){battle.hideTable();$('fps').hidden=true;return}
  frameId=requestAnimationFrame(frame)
}
document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===canvas){locked();return}
  if(!requesting&&battle&&!waiting&&!paused&&!shopping)lostAim()
})
document.addEventListener('pointerlockerror',()=>{if(requesting)lostAim()})
function resumeDraft(index:number){
  if(!battle?.choosing||paused||modal())return
  battle.key('Digit'+(index+1))
  if(!battle.choosing)aim()
}
$('draft').onclick=e=>{
  const button=(e.target as Element).closest<HTMLButtonElement>('[data-draft]')
  if(button)resumeDraft(Number(button.dataset.draft))
}
document.addEventListener('keydown',event=>{
  const code=event.code
  if(modal()||paused||event.isComposing)return
  if(event.repeat&&['KeyB','KeyP','Escape','KeyR','Space'].includes(code))return
  if(!report.hidden){
    if(['Space','Escape','KeyB'].includes(code)){
      event.preventDefault()
      if(code==='Space')start()
      else if(code==='KeyB')openShop()
      else toLobby()
    }
    return
  }
  if(code==='Escape'){
    event.preventDefault()
    if(shopping)closeShop()
    else if(battle)end()
    else pier?.back()
    return
  }
  if(battle?.choosing){
    if(!event.repeat&&/^Digit[1-3]$/.test(code)){event.preventDefault();resumeDraft(Number(code.slice(-1))-1)}
    return
  }
  if(code==='KeyB'){event.preventDefault();shopping?closeShop():openShop();return}
  if(!battle&&!shopping&&code==='Space'&&(event.target===document.body||event.target===$('start')||(event.target as HTMLElement)?.matches('[data-mode],[data-map]'))){
    event.preventDefault();start();return
  }
  if(code==='KeyP'&&battle){togglePause();return}
  if(!active())return
  if(actionFor(profile.bindings,code))event.preventDefault()
  if(!event.repeat)press(code)
})
function press(code:string){
  const action=actionFor(profile.bindings,code)
  if(!action||!battle)return
  if(action==='Fire'){input.left=true;battle.pressFire();return}
  if(action==='Aim'){battle.aim(profile.opts.toggleAim?!input.right:true);return}
  if(action==='Enter')battle.pressFire()
  const reviewing=battle.op.drill?.done
  input.keys.add(action);battle.key(action)
  if(reviewing&&!battle.op.drill?.done)locked()
}
function release(code:string){
  const action=actionFor(profile.bindings,code)
  if(!action)return
  input.keys.delete(action)
  if(action==='Fire')input.left=false
  if(action==='Aim'&&!profile.opts.toggleAim)battle?.aim(false)
  if(action==='Tab')battle?.hideTable()
  if(action==='KeyG'&&active())battle?.releaseThrow()
}
document.addEventListener('keyup',e=>release(e.code))
document.addEventListener('mousedown',e=>{
  if(!active())return
  e.preventDefault();press('Mouse'+e.button)
})
document.addEventListener('mouseup',e=>{
  if(active())e.preventDefault()
  release('Mouse'+e.button)
})
document.addEventListener('auxclick',e=>{if(battle||modal())e.preventDefault()})
document.addEventListener('wheel',e=>{
  if(!active()||!e.deltaY)return
  e.preventDefault();battle!.switchWeapon(Math.sign(e.deltaY),true)
},{passive:false})
document.addEventListener('mousemove',e=>{if(active())battle!.look(e.movementX,e.movementY)})
document.addEventListener('contextmenu',e=>{if(battle)e.preventDefault()})
addEventListener('blur',()=>{if(active()||requesting)lostAim()})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(battle&&!shopping&&!paused)lostAim();persist()}
})
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  if(battle)end()
  say('显卡连接中断，已保存进度。请重新进入游戏。')
})
$('start').onclick=start
$('open-armory').onclick=()=>openShop()
$('report-back').onclick=toLobby
$('report-shop').onclick=()=>openShop()
$('retry').onclick=start
$('recapture').onclick=aim
$('to-menu').onclick=()=>end()
lobby.menu()
if(pier){
  pier.connect({save:()=>{persist()},stop:pause,options:()=>{}})
}else{
  hold.querySelector('button')!.onclick=togglePause
  hold.oncancel=e=>{e.preventDefault();togglePause()}
  hold.querySelector<HTMLButtonElement>('[data-return]')!.onclick=()=>{hold.close();paused=false;end()}
  addEventListener('pagehide',()=>persist())
}
if(save.status!=='本地存档')say(save.status)
