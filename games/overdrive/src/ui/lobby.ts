import {arena} from '../maps'
import {campaignPanel,freePlayRate} from './campaign'
import {deployment,mission,stageCount,phase,patrolIndex} from '../campaign'
import {fieldPanel,authorize} from './front'
import {honors,licenses,licensed,stamp} from '../expedition'
import {guns,perks,sectors,money,capacity,zonePay} from '../catalog'
import {chooseMap,unlockMap,pendingGate,mapGate,decode,effective,finishes,openingRate,stats,upgradeGoal,type Profile,type History} from '../profile'
import {modeIds,modes,type Mode} from '../operations'
import {createArmory} from './armory'
import {activeCore,cores,type Core} from '../links'
import {chart,icon} from './icons'
import {options,cases,profilePanel,hex} from './panels'

export const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
let timeout=0
export function say(text:string){const toast=$('toast');clearTimeout(timeout);toast.textContent=text;toast.classList.add('show');timeout=window.setTimeout(()=>toast.classList.remove('show'),2100)}
export function confirmChange(title:string,text:string,label:string){
 const dialog=$<HTMLDialogElement>('confirm');$('confirm-title').textContent=title;$('confirm-text').textContent=text;$('confirm-ok').textContent=label;dialog.returnValue='cancel'
 $('confirm-cancel').onclick=()=>dialog.close('cancel');$('confirm-ok').onclick=()=>dialog.close('ok');dialog.showModal()
 return new Promise<boolean>(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='ok'),{once:true}))
}
type Actions={lastRun:()=>History|undefined;read:()=>Profile;change:(force?:boolean)=>void;replace:(profile:Profile)=>void;close:()=>void;playing:()=>boolean;openGun:()=>void;tryCore:(id:Core)=>void}
const labels:Record<Mode,string>={campaign:'10 区 · 60 关',duel:'1 对 1 · 20 秒',guard:'3 轮 · 每轮 40 秒',clash:'混战 · 45 秒',relay:'8 把枪 · 80 秒',siege:'5 波 · 首领战',endless:'单命 · 不限时',range:'8 把枪 · 试用'}
export function createLobby(actions:Actions){
 const input=$<HTMLInputElement>('import')
 const bench=createArmory(actions.read,()=>actions.change(),actions.close,actions.playing,actions.tryCore)
 $('finish-track').onclick=actions.openGun
 $('open-options').onclick=()=>options(actions.read(),()=>{actions.change();menu()})
 $('open-profile').onclick=()=>profilePanel(actions.read())
 const openCases=()=>cases(actions.read(),()=>{actions.change();menu()})
 $('open-cases').onclick=openCases
 $('open-field').onclick=()=>fieldPanel(actions.read(),()=>{actions.change();menu()})
 function menu(){
  const p=actions.read(),active=arena(deployment(p)),gun=guns[p.gun],h=stats(p)
  const mode=p.ops.mode,spec=modes[mode],range=mode==='range'
  const sector=sectors.find(s=>s.id===active.id)!
  const c=p.campaign,main=mode==='campaign',m=mission(c.selected),front=c.selected===c.cleared
  const leg=front?c.checkpoint:0,a=phase(c.selected,leg)
  const next=perks.filter(d=>!pendingGate(p,d.id)&&(p.levels[d.id]??0)<d.cost.length&&(!d.req||(p.levels[d.req[0]]??0)>=d.req[1])).sort((a,b)=>a.cost[p.levels[a.id]??0]-b.cost[p.levels[b.id]??0])[0]
  $('task-count').textContent=honors(p)+'/12'
  $('balance').textContent=money(p.money);$('current-map').textContent=range?'校准平台':active.name
  $('current-map-meta').textContent=(range?'固定靶 · 横移靶':mode==='siege'?'五波突围':(spec.count||sector.count)+' 名机兵')+(!range&&zonePay(p.map)>1?' · 赏金 ×'+zonePay(p.map):'')
  $('current-gun').textContent=mode==='relay'?'P-11 起步':gun.code+' · '+gun.name
  $('current-gun-meta').textContent=mode==='relay'?'每枪 3 杀 · 仅限本局':(effective(p,'clip')>=40&&!range?'无限':(range?gun.mag:capacity(p.gun,effective(p,'clip')/10))+' 发')+' · '+gun.type
  if(!range&&mode!=='relay'&&p.core)$('current-gun-meta').textContent=gun.type+' · '+cores[p.core].name+(activeCore(p)?'':' 暂停')
  $('next-upgrade').textContent=next?next.name+' · Lv.'+((p.levels[next.id]??0)+1):'强化完成'
  if(next){const cost=next.cost[p.levels[next.id]??0];$('next-upgrade-cost').textContent=p.money>=cost?'现在可购买':'还差 '+money(cost-p.money)}else $('next-upgrade-cost').textContent='MAX'
  const pin=upgradeGoal(p)
  $('goal-title').textContent=pin?(pin.locked?'追踪 · 含前置':'追踪强化'):'下一强化'
  if(pin){
    $('next-upgrade').textContent=pin.name
    $('next-upgrade-cost').textContent=pin.need?'需通过第 '+pin.need+' 关':pin.gap?'还差 '+money(pin.gap):'赏金已够 · 按 B'
  }
  const run=actions.lastRun(),paints=finishes(p,h),goal=paints.find(s=>!s.open),rate=Math.round(openingRate(h.kills)*100)
  const record='累计击杀 '+h.kills+'　·　爆头 '+h.headshots+'　·　最高连杀 '+h.best+'　·　总赏金 '+money(p.earned)
  $('menu-stats').textContent=run?'上次出击　'+run.kills+' 击杀 / '+run.headshots+' 爆头 / +'+money(run.earned)+'　·　总击杀 '+h.kills:record
  $('menu-stats').title=record
  const track=$('finish-track')
  track.style.setProperty('--accent',hex((goal??paints[p.accent]).value))
  track.innerHTML=`<i></i><b>${goal?goal.name+' · '+goal.label+' '+goal.count+'/'+goal.goal:'已集齐战绩涂装'}</b><span>${h.kills<35?'下次赏金 '+rate+'%':'全额赏金'}　→</span>`
  $('case-count').textContent=String(p.ops.cases);$('open-cases').classList.toggle('ready',p.ops.cases>0)
  $('mode-title').textContent=spec.name;$('mode-rule').textContent=spec.rule
  $('start-label').textContent=range?'进入靶场':'出击'
  $('mode-list').innerHTML=modeIds.map(id=>{
    const open=licensed(p,id),spec=licenses.find(v=>v.id===id)
    const sub=id==='campaign'?c.cleared+' / '+stageCount+' 关':open?labels[id]:'解锁 '+money(spec!.price)
    return `<button data-mode="${id}" title="${modes[id].rule}" class="${open?'':'permit'}" aria-pressed="${mode===id}">${icon(id)}<span><b>${modes[id].name}</b><small>${sub}</small></span></button>`
  }).join('')
  for(const b of $('mode-list').querySelectorAll<HTMLButtonElement>('button'))b.onclick=async()=>{
    const id=b.dataset.mode as Mode
    if(id===mode)return
    if(id!=='campaign'&&id!=='duel'&&!licensed(p,id)&&!await authorize(p,id))return
    p.ops.mode=id;actions.change();menu()
  }
  $('map-head').hidden=$('map-list').hidden=range||main
  $('range-brief').hidden=!range
  const route=$('campaign-board')
  route.hidden=!main
  if(main){
    $('current-map-meta').textContent='第 '+(leg+1)+' / 5 段 · '+a.title
    $('mode-title').textContent=m.code+'　'+m.name
    $('mode-rule').textContent=patrolIndex(c)===c.selected?'巡猎遭遇五人小队。完成后转至新战区，连续巡猎提高任务与击杀赏金。':front?'击杀续接 7 秒，爆头或快杀提速 20%。支援可回血，每段存档。':'重打从第一段开始，任务奖 25%，击杀赏金 55%。保留主线存档和最高评级。'
    $('start-label').textContent=patrolIndex(c)===c.selected?'开始巡猎':front?leg?'继续远征':'开始远征':'重打本关'
    campaignPanel(route,c,i=>{c.selected=i;actions.change();menu()})
    return
  }
  if(range){
    $('range-brief').innerHTML=`<div><b>01　/　试枪</b><p>借用 8 把枪，初始关闭强化。按 9 轮换已购穿墙等级，退出后恢复原配装。</p></div><div><b>02　/　校准</b><p>左右靶板厚 6 / 60 厘米。按 B 试用联动，Tab 查看命中率和联动次数。</p></div><div><b>03　/　抢断练习</b><p>按 0 挑战 12 个紫标靶。击破得 60 分，打头多 15 分，速度最多再加 25 分。按 T 重置。</p></div>`
    return
  }
  const rec=p.ops.records[mode]
  const recordTime=mode==='relay'?p.ops.field.bestRelay:mode==='siege'?p.ops.field.bestSiege:0
  $('map-tip').textContent=freePlayRate(c)+(recordTime?'最快通关　'+stamp(recordTime/1000)+'　·　'+active.tip:rec?'本模式最高 '+rec.best+' 击杀　·　最高收入 '+money(rec.bestPay):active.tip)
  $('map-count').textContent=p.unlocked.length+' / '+sectors.length
  const list=$('map-list');list.replaceChildren()
  const display=[...sectors].sort((a,b)=>a.price-b.price)
  for(const [i,m] of display.entries()){
    const map=arena(m.id),open=p.unlocked.includes(m.id),gate=!open&&mapGate(m.id)>c.cleared,selected=m.id===p.map,b=document.createElement('button')
    b.className='map-card '+(open?'open':'locked')+(selected?' selected':'')
    if(m.id==='spillway'||m.id==='zenith')b.classList.add('front-map')
    b.setAttribute('aria-pressed',String(selected));b.dataset.map=m.id;b.title=map.desc
    b.innerHTML=`${chart(map,mode)}<span class="map-meta">${String(i+1).padStart(2,'0')}　/　${map.en}</span><b>${map.name}${zonePay(m.id)>1?'<small class="zone-profit"> ×'+zonePay(m.id)+'</small>':''}</b><strong>${selected?'当前战区':open?'选择战区':gate?'通过第 '+mapGate(m.id)+' 关':money(m.price)+' 解锁'}${mode==='endless'&&open?' · '+m.count+' 人':''}</strong>`
    b.onclick=async()=>{
      if(selected)return
      if(!open){
        if(gate){say('通过远征第 '+mapGate(m.id)+' 关后，花费 '+money(m.price)+' 解锁自由挑战');return}
        if(p.money<m.price){say('还差 '+money(m.price-p.money)+' 即可解锁'+map.name);return}
        if(!await confirmChange('解锁 '+map.name,(zonePay(m.id)>1?'高危战区 · 击杀赏金 ×'+zonePay(m.id)+'，无尽同时部署 '+m.count+' 名机兵。':'')+'花费 '+money(m.price)+' 赏金，解锁后剩余 '+money(p.money-m.price),'解锁并选择'))return
        if(!unlockMap(p,m.id))return
      }
      chooseMap(p,m.id);actions.change();menu();say('已选择'+map.name)
    }
    list.append(b)
  }
 }
 $('export').onclick=()=>{const blob=new Blob([JSON.stringify(actions.read(),null,2)],{type:'application/json'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='overdrive-arena-save.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
 $('load-save').onclick=()=>input.click();input.onchange=async()=>{const file=input.files?.[0];input.value='';if(!file)return;try{if(file.size>256*1024)throw Error();const p=decode(await file.text());if(!await confirmChange('导入存档',`将用这份档案替换当前进度。新档案有 ${money(p.money)} 赏金、${stats(p).kills} 次击杀和 ${p.unlocked.length} 张地图。`,'导入存档'))return;actions.replace(p);$<HTMLDialogElement>('profile-panel').close();menu()}catch{$<HTMLDialogElement>('profile-panel').close();say('无法读取这份存档，请检查文件格式与收支记录')}}
 return {menu,armory:bench.show,hideArmory:bench.hide,openCases}
}
