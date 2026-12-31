// Windows only. Run after building the offline page and staging desktop assets.
// node games/overdrive/test-host.mjs [--exe=<unpacked .exe>] [--seconds=8]
// node games/overdrive/test-host.mjs --legacy [--exe=<unpacked .exe>] [--seconds=90]
// Keep the test window in the foreground for Chromium pointer lock. Run serially.
// --legacy retires a synthetic v1 save, then uses a current fixture to fight long enough to resume segment 2.
// Only images and numeric diagnostics remain in ignored proof/arena-qa/.
// --range uses repeatable DOM mouse deltas to aim at the two calibrated plates.
// No hooks replace game logic, clock or pointer lock.
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {_electron} from 'playwright-core'

assert.equal(process.platform,'win32','This probe expects Windows profile isolation')
const arg=k=>process.argv.slice(2).find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3)
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),desktop=join(root,'apps/desktop')
const exe=arg('exe')?resolve(arg('exe')):null,base=exe?dirname(exe):desktop
const executablePath=exe||createRequire(join(desktop,'package.json'))('electron')
const legacy=process.argv.includes('--legacy')
const finalLeg=process.argv.includes('--final-leg')
const seconds=Number(arg('seconds')??(legacy?65:8))
assert.ok(Number.isFinite(seconds)&&seconds>=(legacy?60:1)&&seconds<=3600,'Use at least 60 seconds for the legacy checkpoint trial')
assert.ok(existsSync(executablePath))
const offline=join(exe?join(base,'resources/app'):base,'vendor/pier/overdrive.html')
assert.ok(existsSync(offline),'Stage the desktop assets before running')
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const offlineSHA256=sha(offline)
assert.equal(offlineSHA256,sha(join(root,'assets/atlas/pier/overdrive.html')),'The desktop is loading a stale offline page')
for(const flag of ['data','portable.flag','black-shores.install'])assert.ok(!existsSync(join(base,flag)),'Refusing to use a portable or installed profile')
const evidence=join(root,'proof/arena-qa')
mkdirSync(evidence,{recursive:true})
const run=mkdtempSync(join(evidence,exe?'package-':'desktop-')),isolated=join(run,'isolated')
const LOG={run,executablePath,offlineSHA256,seconds,legacy,errors:[],snapshots:[],samples:[]}
const storageKey='black-shores.pier.overdrive.1',slot='overdrive.arena.profile.1'
const env={...process.env,LOCALAPPDATA:join(isolated,'local'),APPDATA:join(isolated,'roaming'),TEMP:join(isolated,'temp'),TMP:join(isolated,'temp')}
for(const k of ['LOCALAPPDATA','APPDATA','TEMP'])mkdirSync(env[k],{recursive:true})
delete env.ELECTRON_RUN_AS_NODE
let app,page,game,session
async function shot(name){
  const path=join(run,name+'.png')
  await page.screenshot({path,timeout:10000})
  LOG.snapshots.push(name)
  console.log('  '+name)
}
async function start(){
  app=await _electron.launch({executablePath,args:[...(exe?[]:[desktop]),'--autostart','--mute-audio','--enable-precise-memory-info'],cwd:base,env,timeout:25000})
  const info=await app.evaluate(({app})=>({profile:app.getPath('userData'),session:app.getPath('sessionData'),version:app.getVersion(),packaged:app.isPackaged}))
  const target=join(env.LOCALAPPDATA,'BlackShoresTerminal/Desktop-Accounts-v1')
  assert.equal(info.profile,target);assert.equal(info.session,target);assert.equal(info.packaged,!!exe)
  LOG.version=info.version
  const pet=await app.firstWindow()
  await pet.waitForFunction(()=>window.petAPI?.openSettings!==undefined,null,{timeout:12000})
  const opening=app.waitForEvent('window',{predicate:p=>p.url().includes('settings.html'),timeout:15000})
  await pet.evaluate(()=>window.petAPI.openSettings('games'))
  page=await opening
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>LOG.errors.push(e.message.slice(0,350)))
  await page.bringToFront()
  await (await app.browserWindow(page)).evaluate(win=>{win.show();win.focus()})
  await page.locator('[data-game="overdrive"] .gl-open').waitFor({timeout:18000})
  session=await page.context().newCDPSession(page)
}
async function enter(){
  await page.locator('[data-game="overdrive"] .gl-open').click({timeout:18000})
  await page.locator('#v38aBtnPierPause:enabled').waitFor({timeout:18000})
  game=await page.locator('#v38aPierFrame').elementHandle().then(p=>p.contentFrame())
  assert.ok(game.url().includes('overdrive.html'),game.url().slice(0,150))
  await game.locator('#start').waitFor()
  await game.evaluate(()=>document.fonts.ready.then(()=>true))
  LOG.viewport=await game.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio])
}
const profile=()=>page.evaluate(([key,slot])=>JSON.parse(JSON.parse(localStorage.getItem(key)??'null')?.slots?.[slot]??'null'),[storageKey,slot])
async function exit(){
  await page.locator('#v38aBtnBack').click()
  await page.locator('html:not(.v38-arcade-open) [data-game="overdrive"] .gl-open').waitFor()
  const p=await profile()
  assert.ok(p&&p.version===2,'Missing or invalid host save')
  return p
}
async function leavePaused(){
  await page.keyboard.press('p')
  await game.locator('#shore-hold[open] [data-return]').click()
  await page.locator('html:not(.v38-arcade-open) [data-game="overdrive"] .gl-open').waitFor()
  return profile()
}
async function locked(){
  await game.waitForFunction(()=>document.pointerLockElement||!document.querySelector('#capture').hidden,null,{timeout:5500})
  for(let retry=0;retry<3&&await game.locator('#recapture').isVisible();retry++){
    await (await app.browserWindow(page)).evaluate(win=>{win.show();win.focus()})
    await delay(275)
    await game.locator('#recapture').click()
    await game.waitForFunction(()=>document.pointerLockElement||!document.querySelector('#capture').hidden,null,{timeout:3000})
    LOG.recaptureClicks=(LOG.recaptureClicks||0)+1
  }
  await game.waitForFunction(()=>document.pointerLockElement?.id==='game',null,{timeout:5000})
}
async function deploy(mode){
  await game.locator('[data-mode="'+mode+'"]').click()
  await game.locator('#start').click()
  await locked()
  await game.locator('#hud[data-mode="'+mode+'"]:not(.hidden)').waitFor()
}
async function sample(){
  const {usedSize}=await session.send('Runtime.getHeapUsage')
  const d=await game.evaluate(()=>Object.fromEntries(['timer','fps','ammo','hp','match-state'].map(k=>[k,document.getElementById(k).textContent])))
  const gameHeap=await game.evaluate(()=>performance.memory?.usedJSHeapSize)
  LOG.samples.push({...d,hostHeapMiB:Math.round(usedSize/1048576*10)/10,gameHeapMiB:gameHeap?Math.round(gameHeap/1048576*10)/10:null})
}
async function play(){
  await start()
  assert.equal(await profile(),null)
  await shot('00-library')
  await enter()
  await game.locator('#campaign-board').waitFor()
  assert.equal(await game.locator('[data-mode]').count(),8)
  assert.equal(await game.locator('.campaign-zones button').count(),10)
  assert.equal(await game.locator('.campaign-orders button').count(),6)
  await shot('01-campaign')
  await game.locator('#open-briefing').click()
  await game.locator('#briefing [data-leg="1"]').click()
  await game.locator('#briefing [data-site="1"]').click()
  assert.match(await game.locator('#plan-objective').textContent(),/驻守 B 点 12 秒/)
  assert.match(await game.locator('#plan-range').textContent(),/约 \d+ m/)
  await shot('01a-briefing')
  await game.locator('#briefing [data-close]').click()
  assert.equal(await game.locator('#start-label').textContent(),'开始远征')
  await game.locator('#open-armory').click()
  await game.locator('[data-tab="boost"]').click()
  assert.equal(await game.locator('[data-perk-card]').count(),22)
  await game.locator('[data-pin="lock"]').click()
  await game.locator('#toast.show').waitFor({state:'hidden'})
  await shot('02-boost')
  await game.locator('[data-tab="gun"]').click()
  assert.equal(await game.locator('[data-gun]').count(),8)
  await game.locator('[data-gun="rail"]').click()
  await game.locator('#gun-preview canvas').waitFor()
  await shot('03-weapons')
  await game.locator('#close-shop').click()
  await game.locator('#open-options').click()
  await game.locator('#aim-keys-tab').click()
  const bind=id=>game.locator('[data-bind="'+id+'"]')
  await bind('AimHead').click()
  await page.keyboard.press('ControlLeft')
  assert.match(await bind('AimHead').textContent(),/Ctrl/)
  await bind('AimTrack').click()
  const target=await bind('AimTrack').boundingBox()
  for(const type of ['mousePressed','mouseReleased'])
    await session.send('Input.dispatchMouseEvent',{type,x:target.x+10,y:target.y+10,button:'back',buttons:type==='mousePressed'?8:0,clickCount:1})
  assert.match(await bind('AimTrack').textContent(),/侧键 4/)
  await bind('KeyV').click();await page.keyboard.press('ControlLeft')
  assert.match(await game.locator('.bind-help').textContent(),/已用于/)
  await page.keyboard.press('Escape')
  await shot('03b-bindings')
  await game.locator('#aim-controls-tab').click()
  await game.locator('[data-opt="fps"]').check()
  await game.locator('#done-settings').click()
  await deploy('campaign')
  await game.waitForFunction(()=>/^\d+/.test(document.querySelector('#ammo').textContent))
  await page.keyboard.down('Tab')
  const scores=game.locator('#field-ranking'),mapPanel=game.locator('#field-map-panel')
  await scores.locator('.score-sheet').waitFor()
  assert.equal(await scores.locator('.field-map').count(),0)
  assert.equal(await scores.locator('.phase-track span').count(),5)
  assert.equal(await scores.locator('.phase-track .active').count(),1)
  await shot('03c-scoreboard')
  await page.keyboard.up('Tab')
  await scores.waitFor({state:'hidden'})
  await page.keyboard.press('m')
  await mapPanel.locator('.field-map .live-track').waitFor({state:'attached'})
  assert.ok(await scores.isHidden())
  await shot('03d-map')
  await page.keyboard.down('Tab')
  await scores.waitFor()
  assert.ok(await mapPanel.isHidden())
  await page.keyboard.up('Tab')
  await mapPanel.waitFor()
  await page.keyboard.press('m')
  await mapPanel.waitFor({state:'hidden'})
  const ammo=()=>game.locator('#ammo').textContent()
  const before=await ammo()
  await page.keyboard.down('w')
  await page.mouse.down()
  await delay(510)
  await page.mouse.up()
  await page.keyboard.up('w')
  const after=await ammo()
  assert.ok(parseInt(after)<parseInt(before),'Fire must consume ammunition ('+before+' -> '+after+')')
  LOG.firing={before,after}
  await shot('04-campaign-combat')
  await page.keyboard.press('m')
  await mapPanel.waitFor()
  await page.keyboard.press('p')
  await game.locator('#shore-hold[open]').waitFor()
  assert.equal(await game.evaluate(()=>document.pointerLockElement),null)
  assert.equal(await page.locator('#v38aBtnPierPause').textContent(),'继续')
  const frozen=await game.locator('#timer').textContent()
  await shot('05-pause')
  await delay(1200)
  assert.equal(await game.locator('#timer').textContent(),frozen)
  await game.locator('#shore-hold button').first().click()
  await locked()
  await game.waitForFunction(t=>document.querySelector('#timer').textContent!==t,frozen)
  assert.ok(await mapPanel.isHidden())
  await page.keyboard.press('b')
  await game.locator('#close-shop').waitFor()
  assert.equal(await game.evaluate(()=>document.pointerLockElement),null)
  await game.locator('#close-shop').click()
  await locked()
  await sample()
  const until=Date.now()+seconds*1000
  while(Date.now()<until){
    await page.mouse.down()
    await delay(Math.min(1500,Math.max(1,until-Date.now())))
    await page.mouse.up()
    await sample()
    if(!await game.evaluate(()=>document.pointerLockElement?.id==='game'))break
  }
  assert.equal(await game.evaluate(()=>document.pointerLockElement?.id),'game')
  await shot('06-field')
  await page.keyboard.press('Escape')
  await game.waitForFunction(()=>!document.querySelector('#capture').hidden||!document.querySelector('#lobby').classList.contains('hidden'))
  if(await game.locator('#to-menu').isVisible())await game.locator('#to-menu').click()
  await game.locator('#start').waitFor()
  const abandoned=await profile()
  assert.ok(abandoned.campaign.seconds>0)
  assert.ok(!abandoned.ops.records.campaign?.plays)
  assert.equal(abandoned.campaign.cleared,0)
  await game.locator('[data-mode="duel"]').click()
  await shot('07-maps')
  await deploy('duel')
  await page.keyboard.down('Tab')
  await scores.locator('.score-grid').waitFor()
  assert.equal(await scores.locator('.score-line:not(.labels)').count(),2)
  assert.equal(await scores.locator('.score-line.mine').count(),1)
  await page.keyboard.up('Tab')
  await scores.waitFor({state:'hidden'})
  await page.mouse.down()
  try{await game.locator('#report').waitFor({timeout:55000})}finally{await page.mouse.up()}
  await shot('08-report')
  await game.locator('#report-back').click()
  await game.locator('#open-profile').click()
  await shot('09-profile')
  await game.locator('#profile-panel [data-dismiss]').click()
  await game.locator('[data-mode="campaign"]').click()
  const saved=await exit()
  assert.equal(saved.ops.records.duel.plays,1)
  assert.equal(saved.opts.fps,true);assert.equal(saved.goal,'lock')
  assert.equal(saved.campaign.seconds,abandoned.campaign.seconds)
  assert.equal(saved.bindings.AimHead,'ControlLeft')
  assert.equal(saved.bindings.AimTrack,'Mouse3')
  LOG.keys=saved.bindings
  LOG.saved={campaign:saved.campaign,duel:saved.ops.records.duel,earned:saved.earned,levelTarget:saved.goal}
  await app.close();app=page=null
  await start()
  assert.deepEqual(await profile(),saved,'Host profile changed across restart')
  await enter()
  assert.ok((await game.locator('#next-upgrade').textContent()).includes('自瞄'))
  await deploy('campaign')
  await delay(1400)
  const resumed=await leavePaused()
  assert.ok(resumed.campaign.seconds>saved.campaign.seconds)
  assert.deepEqual(resumed.ops.records.duel,saved.ops.records.duel)
  LOG.resumedSeconds=resumed.campaign.seconds
  await shot('10-returned')
  assert.deepEqual(LOG.errors,[])
}
// Exercise both pre-release storage layouts and the current profile in an isolated session.
async function legacyTrial(){
  await start()
  assert.equal(await profile(),null)
  const old={
    version:1,economy:2,owned:['pistol','smg'],gun:'pistol',unlocked:['port','neon'],map:'neon',
    levels:{scan:5,lock:6,head:5,trigger:5,magnet:4,stable:4,breach:5,power:5,clip:4,armor:5,vamp:4,rate:5},
    tuning:{magnet:2},money:1000000,earned:100739200,accent:2,skill:1,
    history:{neon:{kills:41,deaths:3,headshots:15,best:8,seconds:152,earned:6200}},
    weaponKills:{smg:41},opts:{sensitivity:.85,fov:78,fps:true,weather:false},
    ops:{mode:'duel',skins:[1,5],paint:1,records:{duel:{plays:2,wins:1,best:6,bestPay:1170}}}
  }
  await page.evaluate(([key,k,p])=>{
    const json=JSON.stringify(p)
    localStorage.setItem(k,json);localStorage.setItem(k+'.bak',json)
    localStorage.setItem(key,JSON.stringify({game:'overdrive',v:1,slots:{[k]:json,[k+'.bak']:json}}))
  },[storageKey,slot,old])
  await enter()
  const reset=await exit()
  assert.equal(reset.money,0);assert.equal(reset.earned,0);assert.equal(reset.ops.mode,'campaign')
  assert.deepEqual(reset.levels,{});assert.deepEqual(reset.owned,['pistol']);assert.deepEqual(reset.history,{})
  const remains=await page.evaluate(([key,k])=>[localStorage.getItem(k),localStorage.getItem(k+'.bak'),
    JSON.parse(JSON.parse(localStorage.getItem(key)).slots[k+'.bak']||'null')?.version??null],[storageKey,slot])
  assert.ok(remains[0]===null&&remains[1]===null&&[null,2].includes(remains[2]))
  LOG.reset={version:reset.version,owned:reset.owned,remaining:remains}
  const {default:g}=await import('./tools/rules.mjs')
  const lab=g.fresh()
  lab.ops.mode='campaign';lab.opts.fps=true;lab.money=1e6
  lab.levels=Object.fromEntries(Object.entries(old.levels).map(([k,v])=>[k,v*10]))
  lab.earned=lab.money+g.spent(lab)
  await page.evaluate(([key,k,p])=>localStorage.setItem(key,JSON.stringify({game:'overdrive',v:1,slots:{[k]:JSON.stringify(p)}})),[storageKey,slot,lab])
  await enter()
  await game.locator('#open-armory').click()
  await game.locator('[data-tab="boost"]').click()
  await game.locator('[data-perk="fast"]').click()
  await page.waitForFunction(([k,s])=>JSON.parse(JSON.parse(localStorage.getItem(k)).slots[s]).levels.fast===1,[storageKey,slot])
  const bought=await profile()
  assert.equal(bought.earned,lab.earned);assert.ok(bought.money<lab.money)
  LOG.purchase=lab.money-bought.money
  await game.locator('[data-tab="loadout"]').click()
  await game.locator('[data-preset="manual"]').click()
  for(const id of ['head','trigger','lock','magnet'])assert.equal(await game.locator('[data-level="'+id+'"]').inputValue(),'0')
  await game.locator('[data-preset="on"]').click()
  await game.locator('[data-load="lock"] [data-adjust="-1"]').click()
  assert.equal(await game.locator('[data-level="lock"]').inputValue(),'59')
  await game.locator('[data-load="lock"] [data-adjust="1"]').click()
  assert.equal(await game.locator('[data-level="lock"]').inputValue(),'60')
  await game.locator('#toast.show').waitFor({state:'hidden'})
  await shot('11-legacy-loadout')
  const scan=game.locator('[data-level="scan"]')
  for(let i=0;i<21;i++)await scan.press('ArrowLeft')
  assert.equal(await scan.inputValue(),'29')
  await game.locator('#close-shop').click()
  await deploy('campaign')
  const beforeScan=await game.locator('#reward').textContent()
  await delay(2400)
  assert.match(await game.locator('#hint').textContent(),/需透视 Lv.30/)
  assert.equal(await game.locator('#scan-layer path[d]').count(),0)
  assert.equal(await game.locator('#reward').textContent(),beforeScan)
  await shot('11b-no-bones')
  await page.keyboard.press('b')
  await game.locator('[data-tab="loadout"]').click()
  await scan.press('End');assert.equal(await scan.inputValue(),'50')
  await game.locator('#close-shop').click();await locked()
  await game.locator('#scan-layer path[data-contact]').first().waitFor({state:'attached'})
  LOG.scanGate={below:29,active:50,noEarlyPayout:true}
  let until=Date.now()+seconds*1000
  while(Date.now()<until){
    await delay(2000)
    if(await game.locator('#recapture').isVisible()){
      const frozen=await game.locator('#timer').textContent()
      await delay(400)
      assert.equal(await game.locator('#timer').textContent(),frozen)
      LOG.focusPauses=(LOG.focusPauses??0)+1
      assert.ok(LOG.focusPauses<=2,'Repeated pointer loss during the foreground trial')
      await locked();until+=2400
    }
    assert.equal(await game.evaluate(()=>document.pointerLockElement?.id),'game')
    await sample()
    if(LOG.samples.length===2)await shot('12-legacy-combat')
  }
  await shot('13-legacy-checkpoint')
  const saved=await leavePaused()
  assert.equal(saved.campaign.checkpoint,1,'Expected the first combat objective to complete')
  assert.equal(saved.campaign.cleared,0)
  assert.ok(saved.history.port.kills>=5)
  assert.equal(saved.earned-saved.money,lab.earned-lab.money+LOG.purchase)
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),slot),null)
  LOG.saved={campaign:saved.campaign,history:saved.history.port,earned:saved.earned,money:saved.money}
  await app.close();app=page=null
  await start()
  assert.deepEqual(await profile(),saved,'Current host profile changed across restart')
  await enter()
  await shot('14-legacy-continue')
  await deploy('campaign')
  await game.waitForFunction(()=>/第\s*2\s*[/／]\s*5/.test(document.getElementById('match-state').textContent),null,{timeout:6000})
  const resumed=await leavePaused()
  assert.equal(resumed.campaign.checkpoint,1)
  assert.equal(resumed.levels.fast,1)
  assert.equal(resumed.earned-resumed.money,saved.earned-saved.money)
  LOG.resumedSeconds=resumed.campaign.seconds
  assert.deepEqual(LOG.errors,[])
}
// A separate, explicitly synthetic save starts at the second draft. No
// simulated clock, kill injection or purchase hook is used during play.
async function finalLegTrial(){
  await start()
  const {default:g}=await import('./tools/rules.mjs')
  const p=g.fresh()
  p.ops.mode='campaign';p.opts.fps=true
  p.campaign=g.campaignState({cleared:0,selected:0,checkpoint:4,picks:['rapid'],seconds:290},g.drafts)
  p.levels=Object.fromEntries(g.perks.map(d=>[d.id,d.cost.length]))
  p.bindings.AimHead='Mouse3';p.bindings.AimTrack='KeyY';p.bindings.AutoTrigger='KeyX'
  p.earned=g.spent(p)
  assert.equal(g.decode(JSON.stringify(p)).earned,p.earned)
  await page.evaluate(([k,p])=>localStorage.setItem(k,JSON.stringify(p)),[slot,p])
  await enter()
  await game.locator('#start').click()
  const cards=game.locator('#draft [data-draft]')
  await cards.first().waitFor({timeout:12000})
  assert.equal(await cards.count(),3)
  await shot('15-draft')
  await page.keyboard.press('1');await locked()
  // A bound tracking key disables passive body tracking in this fixture.
  // Only a held side button should acquire heads under pointer lock.
  const side=down=>session.send('Input.dispatchMouseEvent',{type:down?'mousePressed':'mouseReleased',
    x:428,y:325,button:'back',buttons:down?8:0,clickCount:1})
  const tracked=game.locator('#scan-layer path[data-contact="body"][data-stage="locked"]')
  await game.locator('#scan-layer path[data-stage="ready"]').first().waitFor({state:'attached'})
  assert.equal(await tracked.count(),0)
  await shot('15a-skeleton')
  await side(true)
  await tracked.first().waitFor({state:'attached'})
  LOG.skeleton=await tracked.first().evaluate(path=>({id:path.id,length:path.getTotalLength(),
    parts:path.getAttribute('d').split('M').length-1,stroke:getComputedStyle(path).stroke}))
  assert.ok(LOG.skeleton.length>12&&LOG.skeleton.parts>=6)
  await shot('15b-lock')
  await side(false)
  await tracked.first().waitFor({state:'detached'})
  assert.equal(await game.evaluate(()=>document.pointerLockElement?.id),'game')
  await side(true);await page.keyboard.down('x')
  const deadline=Date.now()+120000
  while(Date.now()<deadline&&!await game.locator('#report').isVisible()){
    await delay(2000);await sample()
    if(LOG.samples.length===9)await shot('16-support')
  }
  await game.locator('#report').waitFor()
  await page.keyboard.up('x');await side(false)
  await shot('17-campaign-report')
  const result=await profile()
  assert.equal(result.campaign.cleared,1);assert.equal(result.campaign.checkpoint,0)
  assert.equal(result.ops.records.campaign.wins,1)
  assert.equal(result.money,result.ops.records.campaign.bestPay)
  assert.ok(result.money>g.mission(0).unit*1.5+g.dividend(p))
  assert.ok(result.history.port.headshots>=5,'Side button should acquire and track heads')
  LOG.sideButton={headshots:result.history.port.headshots,kills:result.history.port.kills}
  LOG.dividend=g.dividend(p)
  assert.match(await game.locator('.report-pay').textContent(),/收益强化分红/)
  assert.equal(result.money+g.spent(result),result.earned)
  assert.match(await game.locator('#retry').textContent(),/下一关/)
  await game.locator('#retry').click();await locked()
  await game.waitForFunction(()=>document.querySelector('#match-state').textContent.includes('01-2'))
  const next=await leavePaused()
  assert.equal(next.campaign.cleared,1);assert.equal(next.campaign.selected,1)
  assert.deepEqual(LOG.errors,[])
  LOG.synthetic=true;LOG.completed=result.campaign;LOG.income=result.money
}
async function rangeTrial(){
  await start()
  const {default:g}=await import('./tools/rules.mjs')
  const p=g.fresh()
  p.ops.field.paid=['range'];p.ops.mode='range';p.levels.breach=50
  // Simulate a save written by the build with active cores.
  p.levels.scan=10;p.levels.magnet=1;p.core='pulse';p.mastery={pulse:3}
  p.bindings.KeyX='KeyX';p.livery='pulse'
  p.kits[0]={gun:'pistol',core:'pulse',tuning:{magnet:0}}
  p.earned=g.spent(p)
  await page.evaluate(([k,p])=>localStorage.setItem(k,JSON.stringify(p)),[slot,p])
  await enter()
  await game.locator('#open-armory').click()
  assert.equal(await game.locator('[data-tab="links"]').count(),0)
  assert.equal(await game.locator('[data-perk-card]').count(),22)
  await game.locator('[data-tab="loadout"]').click()
  assert.equal(await game.locator('[data-store]').count(),3)
  await game.locator('[data-apply="0"]').click()
  assert.equal(await game.locator('[data-enable="magnet"]').getAttribute('aria-checked'),'false')
  await game.locator('[data-store="1"]').click()
  await game.locator('#toast.show').waitFor({state:'hidden'})
  await shot('17a-loadout')
  await game.locator('[data-tab="gun"]').click()
  assert.equal(await game.locator('[data-livery="pulse"]').getAttribute('aria-pressed'),'true')
  await game.locator('[data-livery="redline"]').click()
  await game.locator('#close-shop').click()
  await deploy('range')
  await page.keyboard.press('x')
  assert.equal(await game.locator('#link-capsule').count(),0)
  const hint=()=>game.locator('#hint').textContent()
  const aim=async sign=>{
    await page.keyboard.press('t')
    await delay(380)
    await game.evaluate(x=>document.dispatchEvent(new MouseEvent('mousemove',{movementX:x,movementY:27,bubbles:true})),sign*280)
    await delay(80)
  }
  const fire=async()=>{
    await page.mouse.down();await page.mouse.up()
    await delay(42)
    return game.locator('#impact').evaluate(e=>e.hidden?'':e.textContent)
  }
  LOG.range={}
  assert.match(await hint(),/Lv\.0/)
  await page.keyboard.press('m')
  assert.ok(await game.locator('#field-map-panel').isHidden())
  await delay(680);await shot('18-range')
  await fire()
  await page.keyboard.press('b')
  assert.match(await hint(),/当前配装.*2 项.*Lv\.50/)
  await fire()
  await page.keyboard.down('Tab')
  await game.waitForFunction(()=>document.querySelectorAll('.sample-data svg .new').length===2)
  assert.equal(await game.locator('.samples .selected.fitted').count(),1)
  await shot('18c-compare')
  const paused=await game.locator('#match-state').textContent()
  await fire();await delay(150)
  assert.equal(await game.locator('#match-state').textContent(),paused)
  await page.keyboard.up('Tab')
  await page.keyboard.press('0')
  assert.match(await hint(),/抢断练习.*Lv\.0/)
  await game.waitForFunction(()=>document.querySelector('#defend-label').textContent.includes('紫标 01'))
  await fire()
  await game.waitForFunction(()=>document.querySelector('#chain-readout').textContent.includes('成功 1'))
  LOG.range.intercept=await game.locator('#chain-readout').textContent()
  await page.keyboard.press('t')
  await game.waitForFunction(()=>document.querySelector('#defend-meter').hidden&&!document.querySelector('#match-state').textContent.includes('抢断'))
  assert.match(await game.locator('#chain-readout').textContent(),/击破 0.*直击伤害 0/)
  await aim(-1);assert.equal(await fire(),'')
  await page.keyboard.press('9')
  assert.match(await hint(),/Lv\.1 · 0\.07 m/)
  await aim(-1)
  LOG.range.thin=await fire()
  assert.match(LOG.range.thin,/命中 0\.[78].*穿墙 3%/)
  await shot('18a-thin')
  await game.waitForFunction(()=>document.querySelector('#hud').textContent.includes('直击伤害 0.8'))
  await page.keyboard.press('9')
  assert.match(await hint(),/Lv\.10 · 0\.14 m/)
  await aim(1);assert.equal(await fire(),'')
  for(let i=0;i<4;i++)await page.keyboard.press('9')
  assert.match(await hint(),/Lv\.50 · 0\.9 m/)
  await aim(1);LOG.range.thick=await fire()
  assert.match(LOG.range.thick,/命中 10.*穿墙 39%/)
  await page.keyboard.press('6');await delay(480)
  assert.match(await hint(),/Lv\.50 · 12 m/)
  await aim(1);await page.mouse.down({button:'right'});await delay(280)
  await game.locator('#rail-optic').waitFor()
  assert.match(await game.locator('#rail-optic b').textContent(),/6\.\d m/)
  LOG.range.rail=await fire()
  assert.match(LOG.range.rail,/击破 100.*穿墙 100%/)
  await page.mouse.up({button:'right'})
  await page.keyboard.press('3');await page.keyboard.press('8');await delay(620)
  assert.match(await hint(),/Lv\.50 · 9 m/)
  await shot('18b-marksman')
  await page.keyboard.press('t')
  const turn=()=>game.evaluate(()=>{
    for(let i=0;i<5;i++)document.dispatchEvent(new MouseEvent('mousemove',{movementX:393,movementY:0,bubbles:true}))
  })
  await delay(220);await turn()
  await game.locator('#paper-status').waitFor()
  assert.match(await game.locator('#paper-status').textContent(),/4\.0 m/)
  await fire()
  await game.waitForFunction(()=>document.querySelector('#match-state').textContent.includes('近 1 发'))
  await page.keyboard.down('Tab')
  await game.locator('#field-ranking .sample-key').waitFor()
  assert.match(await game.locator('#field-ranking').textContent(),/B 靶实测/)
  await page.keyboard.up('Tab')
  await turn()
  await game.waitForFunction(()=>document.querySelector('#paper-status').hidden)
  assert.match(await game.locator('#match-state').textContent(),/命中 0 \/ 0/)
  const after=await leavePaused()
  assert.equal(after.money,0);assert.equal(after.earned,p.earned);assert.equal(after.gun,'pistol')
  assert.deepEqual(after.levels,p.levels);assert.deepEqual(after.history,{})
  assert.equal(after.livery,'redline');assert.equal(after.tuning.magnet,0)
  assert.deepEqual(after.kits[0],{gun:'pistol',tuning:{magnet:0}})
  assert.deepEqual(after.kits[0],after.kits[1])
  assert.ok(!('core'in after)&&!('mastery'in after)&&!('KeyX'in after.bindings))
  assert.deepEqual(LOG.errors,[])
}
console.log('Evidence '+run)
try{
  if(process.argv.includes('--range'))await rangeTrial()
  else if(finalLeg)await finalLegTrial()
  else if(legacy)await legacyTrial()
  else await play()
  LOG.ok=true
  const summarize=list=>list.length?{samples:list.length,min:Math.min(...list),max:Math.max(...list),average:+(list.reduce((a,b)=>a+b,0)/list.length).toFixed(1)}:null
  LOG.stats={hudFPS:summarize(LOG.samples.map(s=>parseInt(s.fps)).filter(Number.isFinite)),gameHeapMiB:summarize(LOG.samples.map(s=>s.gameHeapMiB).filter(Number.isFinite))}
  const {samples,...summary}=LOG
  console.log(JSON.stringify(summary))
}catch(e){
  LOG.ok=false;LOG.failure=e.message
  if(page&&!page.isClosed())await shot('failure').catch(()=>{})
  console.error(LOG.errors)
  throw e
}finally{
  await app?.close().catch(()=>{})
  writeFileSync(join(run,'result.json'),JSON.stringify(LOG,null,2))
  rmSync(isolated,{recursive:true,force:true,maxRetries:5,retryDelay:250})
}
