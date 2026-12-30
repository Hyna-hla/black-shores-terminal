import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import g from './rules.mjs'

const dir=resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)||fileURLToPath(new URL('../../../proof/arena-balance/',import.meta.url)))
const data=JSON.parse(readFileSync(join(dir,'simulation.json'),'utf8'))
const {runs,costs,tiers,samples,minimum,graduate}=data
const all=runs.flatMap(v=>v.runs),both=x=>Math.max(x.first,x.allInitial)
const median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)]
const money=x=>'$'+x.toLocaleString('en-US')
const hours=seconds=>`${Math.floor(Math.round(seconds/60)/60)} 小时 ${String(Math.round(seconds/60)%60).padStart(2,'0')} 分`
const time=minutes=>minutes<60?minutes+' 分钟':minutes/60+' 小时'
const round=(x,n=2)=>+x.toFixed(n)
const pct=x=>round(x*100)+'%'
const sum=a=>a.reduce((n,x)=>n+x,0)
const nameMap=id=>g.arena(id).name
const license=id=>g.licenses.find(l=>l.id===id)?.name||id
const labels=ids=>ids.map(license).join('、')
const write=(file,content)=>writeFileSync(join(dir,file),content)
const csv=(file,headers,records)=>{
 for(const row of records)assert.equal(row.length,headers.length,file)
 const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"'
 write(file,'\ufeff'+[headers,...records].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n')
}
assert.equal(data.secondsFloor,g.travelFloor())
assert.equal(data.accessFloor,g.travelFloor(g.finalAccess))
assert.equal(all.length,6*samples)
assert.ok(all.every(r=>r.firstStages===300&&r.bosses===10&&r.graduated>=both(r)&&r.steps.length===7))
const snapshots=runs.flatMap(({typical:r})=>r.steps.map(s=>{
 assert.equal(s.killPay+s.phasePay,s.earned)
 assert.equal(sum(Object.values(s.levels)),s.ranks)
 return [r.name,r.seed,s.minutes,s.earned,s.wallet,s.killPay,s.phasePay,s.dividends,s.equipped,s.guns.join('、'),
   s.maps.map(nameMap).join('、'),labels(s.licenses),s.research,s.cleared,s.leg,s.patrols,s.kills,s.deaths,s.kpm,s.ranks,
   s.damage,s.rpm,s.body,s.mag,s.reload,s.cone,s.turn>=1e5?'瞬锁':s.turn,s.head,s.triggerMs??'未启用',s.passive?'是':'否',
   s.pierce,s.wallDamage,s.headMultiplier,s.ads,s.armor,s.income,...g.perks.map(d=>s.levels[d.id]||0)]
}))
csv('成长快照.csv',['路线','种子','游玩分钟','累计收入','余额','击杀收入','其他收入含分红','其中分红','装备','持有武器','自由地图','付费玩法与投掷物','研究等级','主线通关数','本关已存段数','完成巡猎','击杀','阵亡','累计每分钟击杀','总强化等级',
 '伤害倍率','射速倍率','基础单发伤害含强化','标称弹匣','换弹秒','自瞄半角°','转速°每秒','锁头概率%','扳机延时毫秒','扳机主动索敌','穿透米','当前枪械穿墙保留上限%','爆头倍率','开镜耗时倍率','减伤%','赏金与掉落乘积（递减前）',...g.perks.map(d=>d.name)],snapshots)
csv('各次模拟.csv',['路线','种子','主线秒','全部初步解锁秒','两者达成秒','毕业秒','首通收入','首通分红','首通总等级','购入自瞄分钟','首次自动扳机分钟','主动索敌分钟','主线相邻购买最长间隔分钟','首通阶段数','首领数'],
 all.map(r=>[r.name,r.seed,r.first,r.allInitial,both(r),r.graduated,r.mainEarned,r.mainDividends,r.mainRanks,r.unlocks.lock,r.unlocks.trigger,r.unlocks.auto,r.mainGap,r.firstStages,r.bosses]))
const ledger=[]
for(const d of g.perks){
 let total=0
 assert.equal(d.cost.length,d.effects.length)
 assert.equal(costs.find(c=>c.id===d.id).full,sum(d.cost))
 for(const [i,cost] of d.cost.entries()){
   const rank=i+1,req=d.req
   const previous=i?d.effects[i-1].split('　')[1]:'未购买',next=d.effects[i].split('　')[1]
   assert.ok(cost>0&&next&&previous!==next,d.id+' '+rank)
   ledger.push([d.name,rank,previous,next,cost,total+=cost,req?g.perk(req[0]).name:'',req?.[1]??0,
     g.requiredClear(d.id,rank),g.incomeMods.includes(d.id)?Math.round(total*g.dividendPct/100):0])
 }
}
assert.equal(ledger.length,tiers)
csv('逐级强化.csv',['强化','等级','升级前','升级后','本级价格','本项累计投入','前置强化','前置等级','所需通关数','本项全开时每次胜利分红（新档）'],ledger)
csv('枪械穿墙.csv',['枪械','实战等级','垂直穿深上限（米）','伤害保留上限%','6厘米后躯干伤害','60厘米后躯干伤害','12米后躯干伤害','9米直击','射程末端直击'],
 g.weapons.flatMap(id=>Array.from({length:51},(_,rank)=>{
   const l=rank/10,w=g.guns[id]
   return [w.code,rank,round(g.reachAt(l,id),4),round(g.retentionAt(l,id)*100),...[.06,.6,12].map(d=>round(w.damage*g.wallPower(l,d,id),3)),w.damage,round(w.damage*g.rangePower(id,w.range))]
 })))
const inventory=[
 ...g.weapons.map((id,i)=>['枪械',g.guns[id].code+' '+g.guns[id].name,g.guns[id].price,i?'购买 '+g.guns[g.weapons[i-1]].code:'开局持有',g.guns[id].type]),
 ...g.sectors.map(m=>['自由地图',nameMap(m.id),m.price,g.mapGate(m.id)?'通过 '+g.mapGate(m.id)+' 关':m.price?'无':'开局持有','击杀 ×'+g.zonePay(m.id)]),
 ...g.modeIds.map(id=>['玩法',g.modes[id].name,g.licenses.find(l=>l.id===id)?.price??0,'无','击杀 ×'+g.modes[id].rate]),
 ...g.ordnance.map(v=>['投掷物',v.name,v.price,'委托 '+v.need+' 项',v.hint]),
 ...g.research.map((price,i)=>['战术研究','Lv.'+(i+1),price,`持有投掷物、前序研究及 ${2*(i+1)} 项委托`,'协同赏金 +'+g.weaponTech(i+1).reward+'%'])]
csv('装备与地图.csv',['分类','名称','价格','条件','效果'],inventory)
csv('关卡推进.csv',['编号','战区','关卡','阶段','任务','目标值','同屏小队','基础信号量','理论最短秒（不含首领）','基础任务奖','战术','首领招式'],
 Array.from({length:g.stageCount},(_,i)=>Array.from({length:g.legs},(_,j)=>{
   const m=g.mission(i),a=g.phase(i,j),plan=g.tactic(m.zone)
   return [m.code,nameMap(m.map),m.name,j+1,a.title,a.quota,a.count,a.charge,round(a.charge/g.sprint,4),
     Math.round(m.unit*(j===g.legs-1?(m.boss?2:1.5):1)),plan.title,a.kind==='b'?plan.boss:'']
 })).flat())
// Freeze the encounter, other economic ranks, streak and kills/minute so
// marginal returns can be compared without crediting unrelated progression.
const p=g.fresh()
p.ops.mode='campaign';p.campaign=g.campaignState({cleared:g.stageCount,patrols:42})
p.campaign.selected=g.patrolIndex(p.campaign)
const tour=new g.Operation(p,6)
assert.ok(tour.campaign.patrol)
const zone=tour.campaign.spec.zone,scale=tour.payScale*tour.spec.rate*g.zonePay(tour.mapKey)
function value(id,rank){
 const l=k=>k===id?rank/10:2
 let expected=0
 for(const [q,prob] of g.qualityOdds(zone,l('rarity')).entries())for(let s=0;s<16;s++)for(const head of [false,true]){
   const base=g.cashFor('soldier',head,s,l('profit'),l('combo'),g.qualityGainAt(q),l('bounty'))
   expected+=g.contractAward(g.contractIncome(base,scale),99)*prob*(head?.25:.75)/16
 }
 return expected
}
const returns=[]
for(const id of g.incomeMods){
 const d=g.perk(id)
 let previous=value(id,0),paid=0
 for(const [i,cost] of d.cost.entries()){
   const next=value(id,i+1),gain=next-previous
   const rebate=Math.round((paid+cost)*g.dividendPct/100)-Math.round(paid*g.dividendPct/100)
   assert.ok(gain>0&&rebate>0)
   const each=gain*20*8+rebate
   returns.push([d.name,i+1,cost,round(previous),round(next),round(gain),rebate,round(each),Math.ceil(cost/each),Math.ceil(cost/each)*8])
   paid+=cost;previous=next
 }
}
csv('收益回本.csv',['强化','购入等级','本级价格','购前每杀期望','购后每杀期望','每杀增量','每胜分红增量','每轮增量','累计回本轮数','按整轮回本分钟'],returns)

const table=(head,rows)=>`<div class="scroll"><table><thead><tr>${head.map(s=>`<th>${s}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(s=>`<td>${s}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`
const metric=(title,text,sub)=>`<div class="metric"><small>${title}</small><b>${text}</b>${sub}</div>`
const clock=n=>`${Math.floor(n/3600)} 时 ${String(Math.floor(n/60%60)).padStart(2,'0')} 分 ${String(n%60).padStart(2,'0')} 秒`
const shortest=Math.min(...all.map(both))
const guideKeys=['scan','lock','head','trigger','breach','power','profit','combo','rarity','bounty']
const brief=s=>guideKeys.map(k=>s.levels[k]||0)
const panels=runs.map(({typical:r},i)=>`<section id="route${i}" class="route" ${i?'hidden':''}>
 <p>种子 ${r.seed}　·　首次自瞄 ${timeText(r.unlocks.lock)}　·　主动索敌 ${timeText(r.unlocks.auto)}　·　主线相邻两次购买最长间隔 ${r.mainGap} 分钟</p>
 ${table(['时间','累计收入','可用余额','武器 / 持有数','地图数','已通关 / 60','已存段数','总强化等级','伤害倍率','累计击杀/分'],
 r.steps.map(s=>[time(s.minutes),money(s.earned),money(s.wallet),s.equipped+' / '+s.guns.length,s.maps.length,s.cleared,s.cleared===60?'通关':s.leg+' / 5',s.ranks,'×'+s.damage,s.kpm]))}
 <h3>强化等级与实际能力</h3>
 ${table(['时间',...guideKeys.map(k=>g.perk(k).name),'索敌半角','锁头概率','扳机延迟'],r.steps.map(s=>[time(s.minutes),...brief(s),s.cone+'°',s.head+'%',s.triggerMs==null?'关闭':s.triggerMs+' ms']))}
 <p>首通时累计收入 ${money(r.mainEarned)}，其中分红占 ${pct(r.mainDividends/r.mainEarned)}。共购入 ${r.mainRanks} 级强化。完整档位、武器与地图名称见成长快照。</p></section>`).join('')
function timeText(minutes){return minutes===undefined?'未获得':minutes<60?Math.round(minutes)+' 分钟':hours(minutes*60)}
const files=['成长快照.csv','枪械穿墙.csv','逐级强化.csv','收益回本.csv','装备与地图.csv','关卡推进.csv','各次模拟.csv','simulation.json']
const lines=runs.map(r=>[r.name,hours(r.first),hours(r.minimum)+' — '+hours(r.maximum),hours(r.initial),'<strong>'+hours(median(r.runs.map(both)))+'</strong>',hours(r.graduated)])
const totals=data.configs.map(([name,search,hit,head,risk,favorite,budget])=>[name,search+' 秒',pct(hit),pct(head),pct(risk),g.guns[favorite].code,pct(budget)])
const depths=[0,6,7,8,14,30,60,90,100,180,350,450,700,900,1200,1201]
const comparison=g.weapons.map(id=>{
 const w=g.guns[id]
 return {title:w.code+' '+w.name,base:w.damage,edge:round(w.damage*g.rangePower(id,w.range)),range:w.range,pellets:w.pellets,
   rows:Array.from({length:51},(_,rank)=>{
     const l=rank/10
     return [round(g.reachAt(l,id)*100,2),round(g.retentionAt(l,id)*100,2),...depths.map(d=>round(g.wallPower(l,d/100,id),7))]
   })}
})
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>超频战场 · 成长与经济验证</title>
<style>
:root{color-scheme:dark;--f:#e9f4ff;--m:#a9bfd1;--l:#254056;--a:#d9ff41;--b:#58e2ce}
*{box-sizing:border-box}body{margin:0;background:#071421;color:var(--f);font:15px/1.7 "Microsoft YaHei UI","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1340px;margin:auto;padding:44px clamp(16px,4vw,62px) 64px}header{border-top:4px solid var(--a);padding-top:18px}small{color:var(--b);font-weight:700;letter-spacing:1.2px}h1{font-size:clamp(30px,4vw,50px);margin:6px 0 0;letter-spacing:1px}h2{font-size:23px;margin:38px 0 13px}h3{font-size:16px;margin:22px 0 10px}p{color:var(--m);max-width:86em;margin:10px 0 18px}strong{color:var(--a)}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:22px 0}.metric{padding:16px 20px;color:var(--m);font-size:13px;background:#10293d;border-left:3px solid var(--b)}.metric b{display:block;color:var(--f);font-size:23px;margin:2px 0}.metric:nth-child(3){border-color:var(--a)}.metric:nth-child(3) b{color:var(--a)}
.scroll{overflow:auto;border:1px solid var(--l)}table{width:100%;white-space:nowrap;font-size:14px;border-collapse:collapse;text-align:right;background:#0d2132}th,td{padding:10px 12px;border-bottom:1px solid #20384a}th{text-align:right;color:#b9cee0;background:#163145;font-size:13px}td:first-child,th:first-child{text-align:left;font-weight:bold;position:sticky;left:0;background:#112b40}tbody tr:hover{background:#163449}
nav,.files{display:flex;flex-wrap:wrap;gap:8px}button,a{font:inherit;padding:7px 14px;border:1px solid #3b576c;background:transparent;color:#bbd9ee;cursor:pointer;text-decoration:none}button:hover,a:hover{border-color:var(--a);color:var(--a)}button[aria-pressed="true"]{background:var(--a);color:#11202b;border-color:var(--a);font-weight:bold}
.compare{display:flex;flex-wrap:wrap;align-items:center;gap:12px 32px;margin:14px 0 18px}
.compare label{display:flex;align-items:center;gap:12px}select,input{accent-color:var(--a);font:inherit}
select{padding:6px 12px;background:#10293d;color:var(--f);border:1px solid #3b576c}output{font-weight:700;color:var(--a);min-width:58px}
#ammo td:last-child{background:linear-gradient(90deg,#246054 var(--value),transparent var(--value));font-weight:700}
details{border-top:1px solid var(--l);margin:18px 0;padding:15px 0}summary{font-size:17px;font-weight:bold;cursor:pointer}code{overflow-wrap:anywhere;color:var(--b)}footer{margin-top:30px;color:var(--m)}@media print{body{zoom:.72}nav{display:none}.route[hidden]{display:block}.scroll{overflow:visible}section,table{break-inside:avoid}}
</style><main><header><small>OVERDRIVE ARENA　 /　 3.19.0　 /　 平衡验证</small><h1>从港口手枪到全境巡猎</h1>
<p>10 个战区，60 关，300 个作战阶段。以下为新档模型，基于游戏规则运行 ${all.length} 次固定种子模拟。所有时间均为有效游玩估计，不含逛商店和离线时间。没有真人全程计时。</p></header>
<div class="metrics">${metric('首通理论下限',clock(data.secondsFloor),'各段信号量相加，再除以 1.2')}${metric('最后一批购买资格',clock(data.accessFloor),'完成第 56 关后仍需支付赏金')}${metric('模拟最快同时达成',hours(shortest),'通关并初步解锁全部功能')}${metric('普通路线毕业中位数',hours(runs[0].graduated),'所需项目齐全，强化达到 '+tiers+' 级')}</div>
<h2>六条路线的达成时间</h2>
${table(['路线','首通中位数','首通最短 — 最长','初步解锁全部功能','通关并解锁全部功能','全强化毕业'],lines)}
<p>每条路线跑 ${samples} 次，表中各里程碑分别取中位数，时间四舍五入到分钟。同时达成时间取每次首通和解锁全部功能的较晚者。不同路线独立购买，不强制按相同顺序解锁。</p>
<p>初步解锁全部功能包括 8 把枪、10 张自由地图、所有模式和投掷物、战术研究 1 级，以及 22 项外挂的首级与必要前置，最低总支出 ${money(minimum)}。毕业要求这些项目齐全并购买全部 ${tiers} 级强化，总支出 ${money(graduate)}。不含研究 2–5 级、全部涂装和成就。</p>
<h2>七个时间点的实战配置</h2>
<p>选择一条路线查看首通时间位于中位数的那次完整记录。已存段数属于当前主线关卡。自由地图数量只统计已购或开局持有的地图。</p>
<nav aria-label="路线">${runs.map((r,i)=>`<button aria-controls="route${i}" aria-pressed="${!i}">${r.name}</button>`).join('')}</nav>
${panels}
<p>自瞄需要购买并启用透视 30 级。先连续显示至少 140 毫秒的真实关节骨骼，再允许锁定或自动射击。边缘提示只提供转向，目标进入画面后重新确认。下调透视等级会同步限制索敌。</p>
<h2 id="penetration">同一道掩体，换枪能打多少伤害</h2>
<p>按垂直入射的实体厚度比较基础躯干伤害。没有额外增伤或距离衰减，霰弹按单颗计算。墙体越厚，保留的伤害越少。实战斜射或多层掩体按沿弹道的累计厚度结算。</p>
<div class="compare"><label>穿墙等级 <input id="rank" type="range" min="0" max="50" step="1" value="1"><output id="level" for="rank">Lv.1</output></label>
<label>实体厚度 <select id="material">${depths.map((d,i)=>`<option value="${i}" ${d===6?'selected':''}>${d?d+' 厘米':'直击'}</option>`).join('')}</select></label></div>
<div class="scroll"><table id="ammo"><thead><tr><th>枪械</th><th>近距直击</th><th>射程末端</th><th>穿深上限</th><th>保留上限</th><th>实际保留</th><th>命中伤害</th></tr></thead><tbody></tbody></table></div>
<p>在校准靶场按 9 切换已购等级。左板 6 厘米，右板 60 厘米。在出生位置朝侧靶开枪有一定夹角，实测数值会略低于垂直入射。</p>
<h2>收益强化多久回本</h2>
<p>击杀赏金先合并爆头、连杀、品质和两项收益倍率。基础值超过 2,000 后按对数递减。快速连杀、背刺、远射等技巧累计最多加 100%。每次新关首通或指定巡猎胜利，还可获得已启用收益等级实付金额的 ${g.dividendPct}% 分红。分红不再乘任何倍率。</p>
${table(['强化','Lv.1 回本轮数','Lv.10 回本轮数','Lv.20 回本轮数','Lv.30 回本轮数','最高级回本轮数'],g.incomeMods.map(id=>{
 const rows=returns.filter(v=>v[0]===g.perk(id).name)
 return [g.perk(id).name,...[1,10,20,30,rows.length].map(i=>rows[i-1][8]+' 轮')]
}))}
<p>这是对每个新增等级的独立估算。固定在第 43 次巡猎「${nameMap(tour.mapKey)}」的奖励水平，其他三项各 20 级。每轮 8 分钟、每分钟击杀 20 名突击兵、25% 爆头，击杀前连杀数均匀取 0–15，品质按战区概率加权。计入新增分红，排除技巧、研究和老兵奖励。该场景用于横向比较，不代表开局收益或实际巡猎顺序。</p>
<details><summary>玩家参数与误差来源</summary>
<p>时间步长 0.25 秒。模型复用实际任务、地图点位、装备、交易、赏金、强化、委托和巡猎规则。走位路程、搜索、精度、阵亡和交战时间用统计模型估算。12% 的接敌从该图胸高掩体中抽样，按短边的 1.1 倍估算路径。穿不透或保留伤害低于 30% 时用 0.6 秒探身，其余按实战穿墙系数计算。每次交火在枪械有效射程和 30 米两者较短的范围内采样距离，应用手枪衰减。战术装备只提供协同奖励。「枪械穿墙」按基础未增伤的单发或单颗弹丸计算，墙后数值仅比较墙体损耗，不叠加远距离衰减。每次首关结束插入一次 20 秒单挑补充委托。每 30 秒或阶段结束检查一次可购买项目，通关后继续巡猎至毕业。</p>
${table(['路线','基础索敌时间','基础命中','手动爆头','每次接敌基础阵亡率','偏好枪械','枪械预算占比'],totals)}
<p>同一组种子在六种配置中复用。模拟未逐帧运行渲染、鼠标或敌人 AI，结果不代表真人测试分布。理论下限按持续满速传输计算，不计离开目标、空档、首领额外时间和选卡。静止在无目标区域不能持续推进。普通重打不计首通和分红，击杀按同关 55%，任务按 25%。</p></details>
<h2>可复核数据</h2><div class="files">${files.map(f=>`<a href="${f}">${f}</a>`).join('')}</div>
<footer>在仓库根目录运行 <code>npm --prefix games/overdrive run simulate -- --seeds=${samples}</code>，再运行 <code>npm --prefix games/overdrive run report</code>。原始记录和报表位于 <code>proof/arena-balance</code>。</footer></main>
<script>const choices=document.querySelectorAll('nav button');for(const b of choices)b.addEventListener('click',()=>{for(const c of choices){c.setAttribute('aria-pressed',String(c===b));document.getElementById(c.getAttribute('aria-controls')).hidden=c!==b}})
const comparison=${JSON.stringify(comparison)}
const rank=document.querySelector('#rank'),material=document.querySelector('#material'),out=document.querySelector('#level')
function paint(){
 out.textContent='Lv.'+rank.value
 document.querySelector('#ammo tbody').innerHTML=comparison.map(g=>{
   const [reach,max,...parts]=g.rows[+rank.value],fraction=parts[+material.value]
   const amount=+(fraction*g.base).toFixed(2)
   const fields=[g.title+(g.pellets?' · 单颗':''),g.base,g.edge+' / '+g.range+' m',reach+' cm',max+'%',+(fraction*100).toFixed(2)+'%']
   return '<tr>'+fields.map(v=>'<td>'+v+'</td>').join('')+'<td style="--value:'+fraction*100+'%">'+(amount||'阻挡')+'</td></tr>'
 }).join('')
}
rank.addEventListener('input',paint)
material.addEventListener('change',paint)
paint()
</script></html>`
write('成长与经济验证.html',html)
console.log(`Checked ${all.length} runs, ${snapshots.length} snapshots, ${ledger.length} ranks, ${returns.length} income steps. Reports in ${dir}`)
