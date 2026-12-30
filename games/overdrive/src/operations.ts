import {contractAward,dividend,stats,type Profile,blankHistory} from './profile'
import {clamp} from './space'
import type {InterceptDrill} from './tactics'
import {cores,type Core} from './links'
import {CampaignRun,contractRate,contractIncome,fieldRate,deployment,grade,rankLabel,stageCount,mission} from './campaign'
import {zonePay,type WeaponId} from './catalog'
import {Expedition,drafts,weaponTech,commissions,fieldRecord,stamp,veteran,type FieldRecord} from './expedition'

// The mode, score and economy share one source of truth. The camera and menus
// consume the same clock as the match. No wall-clock timers resolve a round.
export const modes={
 campaign:{name:'战区远征',code:'CAMPAIGN',short:'60 关',seconds:0,count:6,rate:1,
   rule:'击杀续接 7 秒，接线与驻守也会传输。完成主目标后可支援，提速 20% 并修复 8 HP。每段前三次支援各加 6% 基础任务奖。'},
 duel:{name:'限时单挑',code:'DUEL',short:'1 对 1',seconds:20,count:1,rate:1,
   rule:'20 秒内比击杀。阵亡后重返战场，平局不发胜奖。'},
 guard:{name:'据点防守',code:'HOLD',short:'3 回合',seconds:40,count:5,rate:1.15,
   rule:'每轮守住一个信标。击倒写入者可打断，站进圈内可争夺。三轮守住两轮即胜。'},
 clash:{name:'八人死斗',code:'FREE FOR ALL',short:'8 人混战',seconds:45,count:7,rate:1.2,
   rule:'所有人互为敌手。45 秒内击杀最多者胜，同分时阵亡更少者优先。'},
 relay:{name:'枪械接力',code:'RELAY',short:'8 枪计时',seconds:80,count:5,rate:1.25,
   rule:'每把枪击杀 3 人后自动换枪并回 20 HP。80 秒内打完 8 段，阵亡不掉段。'},
 siege:{name:'破潮突围',code:'BREAKOUT',short:'5 波突围',seconds:0,count:11,rate:1.7,
   rule:'单命闯过 5 波。波间按 1–3 选择强化，末波进蓝圈破盾，离开预警区或躲到实墙后。'},
 endless:{name:'无尽猎场',code:'SURVIVAL',short:'一命到底',seconds:0,count:0,rate:1,
   rule:'沿用原有战区兵力。单命挑战最高连杀，击杀赏金即时入账。'},
 range:{name:'校准靶场',code:'RANGE',short:'校准训练',seconds:0,count:8,rate:0,
   rule:'按 B 轮换试用四种外挂联动，按 0 练习 12 靶抢断。每靶限时 2.6 秒，打头或击破得分。T 重置，不计赏金和战绩。'}
} as const
export type Mode=keyof typeof modes
export const modeIds=Object.keys(modes) as Mode[]
export type Ranked=Exclude<Mode,'range'>
export const isMode=(v:unknown):v is Mode=>typeof v==='string'&&Object.hasOwn(modes,v)
export type RecordLine={plays:number;wins:number;best:number;bestPay:number}
export const blankLine=():RecordLine=>({plays:0,wins:0,best:0,bestPay:0})
export type Career={field:FieldRecord;mode:Mode;records:Partial<Record<Ranked,RecordLine>>;cases:number;dry:number;first:boolean;skins:number[];paint:number;blade:number}
export const newCareer=():Career=>({field:fieldRecord(),mode:'duel',records:{},cases:0,dry:0,first:false,skins:[],paint:-1,blade:0})
export const skins=[
 {name:'碎冰',accent:0x98ffff,plate:0x228ac7,ink:0x123652},
 {name:'汽水',accent:0xfcff8c,plate:0x0ab389,ink:0x004f56},
 {name:'日落航线',accent:0xffedac,plate:0xf46036,ink:0x542e57},
 {name:'紫外光',accent:0xff77ce,plate:0x694ed4,ink:0x272452},
 {name:'珊瑚岛',accent:0x46ffcb,plate:0xff7f95,ink:0x4c2742},
 {name:'蓝图',accent:0xffffff,plate:0x3455c1,ink:0x132040},
 {name:'铜锈',accent:0x44fff0,plate:0xb67c46,ink:0x14302c},
 {name:'蜂群',accent:0xfff8bd,plate:0xffbc0a,ink:0x2b2b31},
 {name:'余烬',accent:0xff542b,plate:0x773349,ink:0x181823},
 {name:'极光',accent:0xeaff73,plate:0x14b6c7,ink:0x4a2b7a},
 {name:'白金棱镜',accent:0xffca63,plate:0xf8f3da,ink:0x4c453f},
 {name:'深海信号',accent:0xbaffec,plate:0x54618c,ink:0x0c2542}
]
export const caseLimit=14
export function decodeCareer(v:any,legacy:boolean){
 const c=newCareer()
 c.field=fieldRecord(v?.field)
 const safe=(n:unknown,max=1e12)=>typeof n==='number'&&Number.isFinite(n)?clamp(Math.floor(n),0,max):0
 if(isMode(v?.mode))c.mode=v.mode
 else if(legacy)c.mode='endless'
 c.first=v?.first===true;c.dry=safe(v?.dry,caseLimit-1);c.blade=safe(v?.blade)
 c.skins=skins.flatMap((_,i)=>Array.isArray(v?.skins)&&v.skins.includes(i)?[i]:[])
 c.cases=safe(v?.cases,skins.length-c.skins.length)
 c.paint=c.skins.includes(v?.paint)?v.paint:-1
 for(const id of modeIds){
   if(id==='range'||!v?.records?.[id])continue
   const row=v.records[id],plays=safe(row.plays)
   c.records[id]={plays,wins:safe(row.wins,plays),best:safe(row.best),bestPay:safe(row.bestPay)}
 }
 return c
}
export function grantCase(c:Career,first=false,roll=Math.random()){
 if(first&&c.first)return false
 if(first)c.first=true
 if(c.skins.length+c.cases>=skins.length)return false
 if(!first&&++c.dry<caseLimit&&roll>=.065)return false
 c.dry=0;c.cases++;return true
}
export function unseal(c:Career,roll=Math.random()){
 if(!c.cases)return
 const pool=skins.map((_,i)=>i).filter(i=>!c.skins.includes(i))
 if(!pool.length)return
 const id=pool[clamp(Math.floor(roll*pool.length),0,pool.length-1)]
 c.cases--;c.skins.push(id);return id
}
export const aliases=['你','渔火','逆流','雾鸦','白礁','零度','北辰','潜鲸','灰翼','砂砾','哨塔','长风','灯塔']
export type Row={id:number;name:string;kills:number;deaths:number;heads:number}
export const row=(id:number):Row=>({id,name:aliases[id]??'机兵 '+id,kills:0,deaths:0,heads:0})
export const order=(rows:Row[])=>[...rows].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths||a.id-b.id)
export const tied=(a:Row,b:Row)=>a.kills===b.kills&&a.deaths===b.deaths
export const place=(rows:Row[],subject=rows[0])=>1+rows.filter(r=>r.kills>subject.kills||r.kills===subject.kills&&r.deaths<subject.deaths).length
export const siteRadius=2.55
export const writeTime=3
export type Attack={gun:WeaponId;direct:boolean;ads:boolean;aimSeconds:number;air:boolean;last:boolean;distance:number;flick:number;spin?:boolean;through:boolean;collateral:boolean;blade?:'轻击'|'重击'|'背刺'}
export type Round={win:boolean;perfect:boolean;reason:string;cash:number;kills:number;point:number}
export type Payout={tags:string[];award:number;bonus:number;chain:number}
export type Result={
 campaign?:{title:string;rating:string;cleared:number;next:string;first:number;frontier:boolean;deaths:number;plan:string[];support:number;patrol:boolean;dividend:number}
 journey:ReturnType<Expedition['summary']>;medals:string[];newTime:boolean;boost:number;growth:number;
 mode:Ranked;map:string;rows:Row[];won:boolean;draw:boolean;reason:string;rank:number;time:number;shots:number;hits:number;top:number;
 bestHeads:number;multi:number;cash:number;style:number;objective:number;victory:number;drops:number;rounds:Round[];high:boolean;badges:[string,number][]
}
export class Operation {
 readonly run=new Expedition()
 readonly campaign?:CampaignRun
 drill?:InterceptDrill
 readonly mapKey:string
 readonly payScale:number
 private rebate=0
 private readonly previousMedals:Set<string>
 readonly rows:Row[]
 readonly rounds:Round[]=[]
 readonly mode:Mode
 readonly spec:typeof modes[Mode]
 readonly tags=new Map<string,number>()
 result?:Result
 remaining:number
 elapsed=0
 round=1
 roundKills=0
 damaged=false
 writer=0
 writing=0
 contested=false
 streak=0
 top=0
 headRun=0
 bestHeads=0
 lastKill=-99
 chain=0
 multi=0
 vendetta=0
 shots=0
 hits=0
 quickLoads=0
 links=new Map<Core,number>()
 linkMarks=0
 interceptions=0
 counters=0
 totalDamage=0
 tacticalUntil=0
 cash=0
 style=0
 objective=0
 victory=0
 drops=0
 constructor(readonly profile:Profile,count:number){
   this.previousMedals=new Set(commissions(profile).filter(v=>v.done).map(v=>v.name))
   this.mode=profile.ops.mode;this.spec=modes[this.mode]
   this.mapKey=deployment(profile)
   if(this.mode==='campaign'){
     this.campaign=new CampaignRun(profile.campaign)
     if(this.campaign.frontier){
       this.run.chosen=profile.campaign.picks.map(code=>drafts.find(d=>d.code===code)!)
       this.run.rescued=profile.campaign.rescued
     }
   }
   const c=this.campaign
   this.payScale=!c?fieldRate(profile.campaign.cleared):c.patrol?
     fieldRate(stageCount)*(1.3+Math.min(1.8,c.state.patrols*.04))/zonePay(this.mapKey):contractRate(c.spec.index)*(c.frontier?1:.55)
   this.remaining=this.spec.seconds
   this.rows=Array.from({length:count+1},(_,i)=>row(i))
 }
 get player(){return this.rows[0]}
 get wins(){return this.rounds.filter(r=>r.win).length}
 get timed(){return this.mode==='duel'||this.mode==='clash'}
 get returns(){return this.timed||this.mode==='relay'||!!this.campaign}
 get bossStage(){return this.run.finalWave||!!this.campaign?.command}
 get rank(){return place(this.rows)}
 get accuracy(){return this.shots?Math.round(100*this.hits/this.shots):0}
 get techniques():[string,number][]{
   const counts:[string,number][]=[['联动挑战',this.linkMarks],['抢断号令',this.interceptions],['反狙',this.counters],['精准换弹',this.quickLoads]]
   for(const [id,n] of this.links)counts.push([cores[id].name,n])
   return counts.filter(([,n])=>n>0)
 }
 step(dt:number){
   if(this.result)return
   this.elapsed+=dt
   if(this.spec.seconds)this.remaining=Math.max(0,this.remaining-dt)
 }
 // A hand-off never inherits another attacker's progress. A defender in
 // the ring contests it and rolls the meter back.
 occupy(inside:number[],defender:boolean,dt:number){
   if(this.mode!=='guard'||this.result)return false
   if(!inside.includes(this.writer)){this.writer=inside[0]??0;this.writing=0}
   this.contested=!!this.writer&&defender
   if(this.writer)this.writing=clamp(this.writing+(defender?-1.25:1)*dt,0,writeTime)
   return this.writing>=writeTime-1e-6
 }
 resetLife(){this.streak=this.headRun=this.chain=0;this.lastKill=-99}
 frag(killer:number,victim:number,head=false){
   if(this.result||killer===victim)return
   const a=this.rows[killer],b=this.rows[victim]
   a.kills++;b.deaths++;if(head)a.heads++
   if(!victim){this.vendetta=killer;this.resetLife();this.campaign?.die()}
   if(!killer){
     this.streak++;this.top=Math.max(this.top,this.streak)
     if(head){this.headRun++;this.bestHeads=Math.max(this.headRun,this.bestHeads)}
     this.chain=this.elapsed-this.lastKill<=2.5?this.chain+1:1
     this.lastKill=this.elapsed;this.multi=Math.max(this.multi,this.chain)
     this.campaign?.kill(victim,head,this.chain)
   }
 }
 payout(base:number,id:number,head:boolean,shot:Attack|undefined,roll?:number):Payout{
   const tags:string[]=[]
   if(this.mode==='range'||this.result)return {tags,award:0,bonus:0,chain:0}
   let extra=0
   const add=(name:string,value:number)=>{tags.push(name);extra+=value;this.tags.set(name,(this.tags.get(name)??0)+1)}
   if(head){
     add('爆头',0) // Already included by cashFor.
     if(this.headRun>1)add('单命爆头',Math.min(.45,.09*(this.headRun-1)))
   }
   if(this.chain>=2)add('快速连杀',Math.min(.24,.08*(this.chain-1)))
   if(this.vendetta===id){this.vendetta=0;add('复仇',.18)}
   if(this.elapsed<this.tacticalUntil){
     add('战术配合',.12)
     this.profile.ops.field.explosive++
   }
   if(shot?.blade){
     add(shot.blade,shot.blade==='背刺'?.45:.2)
   }else if(shot?.direct){
     if(shot.gun==='rail'){
       if(!shot.ads)add('盲狙',.35)
       else if(shot.aimSeconds<=.36)add('瞬镜',.24)
     }
     if(shot.air)add('跳射',.16)
     if(shot.last)add('最后一发',.22)
     if(shot.through)add('穿墙',.18)
     if(shot.collateral)add('一枪多杀',.3)
     if(shot.distance>=25)add('远射',.15)
     if(shot.spin)add('回旋射击',.42)
     else if(shot.flick>=Math.PI/4)add('甩枪',.16)
   }
   const tech=weaponTech(this.profile.ops.field.rank)
   const window=this.elapsed<this.tacticalUntil&&tech.reward>0
   if(window)add('协同赏金',0)
   // All combat modes use the same marginal returns. A tactical window
   // and a veteran's bonus add together before applying the style cap.
   const adjusted=contractIncome(base,this.payScale)
   const raw=adjusted*this.spec.rate*zonePay(this.mapKey)*(1+((window?tech.reward:0)+veteran(this.profile))/100),prior=stats(this.profile).kills
   const award=contractAward(raw*(1+Math.min(1,extra)),prior)
   const bonus=award-contractAward(raw,prior)
   this.cash+=award;this.style+=bonus
   if(grantCase(this.profile.ops,false,roll))this.drops++
   return {tags,award,bonus,chain:this.chain}
 }
 private deposit(amount:number){
   const p=this.profile,h=p.history[this.mapKey]??=blankHistory()
   p.money+=amount;p.earned+=amount;h.earned+=amount
 }
 completePhase(){
   if(!this.campaign||this.result)return 0
   const c=this.campaign
   let cash=c.advance()
   if(cash&&c.done&&(c.frontier||c.patrol)){
     this.rebate=dividend(this.profile)
     cash+=this.rebate;c.bonus+=this.rebate
   }
   if(cash){this.deposit(cash);this.objective+=cash}
   return cash
 }
 closeRound(win:boolean,reason:string){
   if(this.result||this.mode!=='guard'||this.rounds.length>=this.round)return
   const perfect=win&&!this.damaged,kills=this.player.kills-this.roundKills
   const cash=win?Math.round((200+50*this.round)*(perfect?1.5:1)*this.payScale):0
   if(cash)this.deposit(cash)
   this.objective+=cash
   const r={win,perfect,reason,cash,kills,point:this.round}
   if(perfect)this.profile.ops.field.perfect++
   this.rounds.push(r)
   return r
 }
 advanceRound(){
   if(this.mode!=='guard'||this.rounds.length!==this.round||this.round>=3)return false
   this.round++;this.remaining=this.spec.seconds;this.writer=this.writing=this.vendetta=0
   this.contested=this.damaged=false;this.roundKills=this.player.kills;this.resetLife()
   return true
 }
 finish(map:string){
   if(this.result)return this.result
   if(this.mode==='range'||(this.campaign&&!this.campaign.done)||(this.mode==='guard'&&this.rounds.length!==3))return
   const mode=this.mode,guard=mode==='guard',survival=mode==='endless'
   const all=order(this.rows),rank=this.rank,me=this.player
   const draw=this.timed&&rank===1&&this.rows.slice(1).some(r=>tied(r,me))
   const relay=mode==='relay',siege=mode==='siege',journey=this.run.summary()
   const c=this.campaign,s=this.profile.campaign
   const campaign=c?{title:c.spec.code+' '+c.spec.name,rating:rankLabel(grade(c.deaths)),cleared:s.cleared,
     next:c.patrol?'下场巡猎':c.frontier&&s.cleared<stageCount?'下一关 · '+mission(s.cleared).name:'再战本关',first:c.frontier?s.first:0,frontier:c.frontier,deaths:c.deaths,plan:c.spec.plan,support:c.totalSupport,patrol:c.patrol,dividend:this.rebate}:undefined
   const won=c?c.done:relay?this.run.complete:siege?this.run.cleared===5:guard?this.wins>=2:this.timed&&!draw&&rank===1&&me.kills>0
   const f=this.profile.ops.field,previousBoost=veteran(this.profile)
   let newTime=false
   if(relay)f.bestLeg=Math.max(f.bestLeg,this.run.splits.length)
   if(siege)f.bestWave=Math.max(f.bestWave,this.run.cleared)
   if(won&&(relay||siege)){
     const key=relay?'bestRelay':'bestSiege',ms=Math.max(1,Math.round(this.elapsed*1000))
     newTime=!f[key]||ms<f[key]
     if(newTime)f[key]=ms
     if(siege)f.cleared++
   }
   if(won&&!guard&&!c){
     this.victory=Math.max(100,Math.round(this.cash*(mode==='duel'?.2:siege?.75:relay?.45:.25)))
     this.deposit(this.victory)
   }
   if(me.kills&&grantCase(this.profile.ops,true))this.drops++
   const record=this.profile.ops.records[mode]??=blankLine()
   const high=me.kills>record.best
   record.plays++;if(won)record.wins++
   record.best=Math.max(record.best,me.kills)
   const cash=this.cash+this.objective+this.victory
   record.bestPay=Math.max(record.bestPay,cash)
   const medals=commissions(this.profile).filter(v=>v.done&&!this.previousMedals.has(v.name)).map(v=>v.name)
   const reason=campaign?campaign.title+'　·　'+campaign.rating+' 级':relay?(won?'八枪接力完成 · '+stamp(this.elapsed):'时间到 · 完成 '+journey.splits.length+' / 8 段'):
     siege?(won?'五波全破 · '+stamp(this.elapsed):'通过 '+journey.cleared+' / 5 波 · '+this.run.wave.name):guard?'守住 '+this.wins+' / 3 个信标':survival?'本次最高 '+this.top+' 连杀':
     mode==='duel'?me.kills+' － '+this.rows[1].kills+'　对手 '+this.rows[1].name:
     (draw?'并列':'')+'第 '+rank+' 名 · 共 8 人'
   const boost=veteran(this.profile)
   this.result={mode,map,campaign,medals,journey,newTime,boost,growth:boost-previousBoost,rows:all,won,draw,rank,reason,time:this.elapsed,shots:this.shots,hits:this.hits,top:this.top,bestHeads:this.bestHeads,
     multi:this.multi,cash,style:this.style,objective:this.objective,victory:this.victory,drops:this.drops,rounds:[...this.rounds],high,
     badges:[...this.techniques,...[...this.tags.entries()].sort((a,b)=>b[1]-a[1])].slice(0,6)}
   return this.result
 }
}
