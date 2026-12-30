import type {WeaponId} from './art/actorGuns'
export type {WeaponId}
export type Kind='scout'|'soldier'|'heavy'|'sniper'
export type Gun={name:string;code:string;type:string;price:number;damage:number;rpm:number;mag:number;reload:number;spread:number;kick:number;zoom:number;range:number;description:string;pellets?:number;burst?:number;radius?:number}
export const guns:Record<WeaponId,Gun>={
 pistol:{name:'火花',code:'P-11',type:'速射手枪',price:0,damage:36,rpm:284,mag:12,reload:1.12,spread:.005,kick:.018,zoom:.76,range:27,description:'起手轻巧，首发精准。按住左键即可连续射击。'},
 smg:{name:'蜂针',code:'S-12',type:'冲锋枪',price:2500,damage:19,rpm:860,mag:32,reload:1.38,spread:.021,kick:.013,zoom:.78,range:16,description:'高射速、低后坐。贴近目标，用密集火力截断侧路。'},
 rifle:{name:'脉冲',code:'AR-21',type:'突击步枪',price:8000,damage:30,rpm:610,mag:30,reload:1.56,spread:.012,kick:.018,zoom:.68,range:34,description:'稳定的中远程火力。开镜点射，或压住准星连续扫射。'},
 shotgun:{name:'破城',code:'SG-4',type:'霰弹枪',price:15000,damage:19,rpm:91,mag:8,reload:1.78,spread:.081,kick:.079,zoom:.84,range:10,pellets:9,description:'一发喷出 9 枚弹丸。距离越近，单发爆发越高。'},
 burst:{name:'三角洲',code:'B-3',type:'三连发步枪',price:35000,damage:40,rpm:872,mag:24,reload:1.47,spread:.006,kick:.012,zoom:.61,range:41,burst:3,description:'每次扣动扳机精准连射三发。短暂间隔后自动续射。'},
 rail:{name:'长昼',code:'R-91',type:'磁轨狙击枪',price:120000,damage:128,rpm:60,mag:6,reload:2.04,spread:.019,kick:.075,zoom:.33,range:90,description:'精密高倍镜，开镜后无散布。单发贯穿直线上的敌人。'},
 lmg:{name:'重奏',code:'LM-6',type:'轻机枪',price:300000,damage:27,rpm:735,mag:90,reload:2.82,spread:.02,kick:.019,zoom:.72,range:32,description:'大容量弹箱。持续开火令枪管预热，射速提升至 130%。'},
 cannon:{name:'日冕',code:'C-8',type:'爆裂炮',price:1000000,damage:100,rpm:100,mag:7,reload:2.32,spread:.009,kick:.066,zoom:.74,range:42,radius:4.8,description:'命中后在 4.8 米内引爆。瞄准敌群脚下，溅射不伤自己。'}
}
export const weapons=Object.keys(guns) as WeaponId[]
export const colors=[
 {name:'竞速黄',value:0xdaff32},{name:'熔岩橙',value:0xff672e},{name:'冰河蓝',value:0x32d8ff},
 {name:'电光紫',value:0xbb83ff},{name:'樱花粉',value:0xff79ae},{name:'极地白',value:0xeceffa}
]
export const troops:Record<Kind,{name:string;cash:number;hp:number;speed:number;damage:number;interval:number;aim:number;range:number;windup:number}>={
  soldier:{name:'突击兵',cash:150,hp:100,speed:3.1,damage:11,interval:.48,aim:.62,range:12,windup:.28},
  scout:{name:'游骑兵',cash:130,hp:80,speed:4.65,damage:7,interval:.32,aim:.52,range:5.8,windup:.18},
  heavy:{name:'重装兵',cash:250,hp:175,speed:2.5,damage:13,interval:.41,aim:.72,range:9.5,windup:.42},
  sniper:{name:'狙击手',cash:200,hp:90,speed:2.85,damage:33,interval:2.6,aim:.92,range:23,windup:.92}
}
export const sectors=[
 {id:'port',count:1,price:0,pool:'ssscl'},
 {id:'neon',count:2,price:2500,pool:'cscsh'},
 {id:'summit',count:3,price:10000,pool:'slhcs'},
 {id:'sakura',count:4,price:35000,pool:'ccslh'},
 {id:'quarry',count:5,price:100000,pool:'hslshc'},
 {id:'abyss',count:6,price:250000,pool:'cshlch'},
 {id:'orbit',count:8,price:750000,pool:'slhcls'},
 {id:'forge',count:12,price:2000000,pool:'hslhcs'},
 {id:'spillway',count:14,price:75000000,pool:'sclshhcl'},
 {id:'zenith',count:16,price:680000000,pool:'hclshlhc'}
]
export const classes:Record<string,Kind>={s:'soldier',c:'scout',l:'sniper',h:'heavy'}
export type Mod='magnet'|'lock'|'head'|'trigger'|'scan'|'stable'|'breach'|'chain'|'blast'|'clip'|'fast'|'armor'|'vamp'|'stride'|'dash'|'clock'|'profit'|'rate'|'power'|'combo'|'rarity'|'bounty'
export const categories=['视觉与瞄准','弹道改造','火力与续航','机动与收益']
export interface Perk {id:Mod;name:string;cost:number[];effects:string[];hint:string;req?:[Mod,number];category?:number}
const descriptions:Pick<Perk,'id'|'name'|'hint'>[]=[
 {id:'scan',name:'透视',hint:'显示墙后的敌人。Lv.20 显示距离，Lv.30 骨架，Lv.40 生命，Lv.50 全图雷达。'},
 {id:'lock',name:'自瞄',hint:'按住右键吸向躯干。满级从全方位选敌。自动扳机达到 Lv.40 后，松开右键也能索敌。'},
 {id:'head',name:'锁头',hint:'自瞄选中敌人时决定瞄准部位。爆头造成双倍伤害，击杀多赚 25%。'},
 {id:'trigger',name:'自动扳机',hint:'瞄准敌人时自动开火。Lv.30 起可腰射，Lv.40 起主动调用自瞄，在当前索敌角度内持续寻找目标。'},
 {id:'magnet',name:'判定扩大',hint:'仅补判擦过轮廓的空枪，按最近部位计算。直接打中肩膀仍算普通命中。'},
 {id:'stable',name:'无后坐力',hint:'连射更容易控制。霰弹枪保留弹丸之间的基础夹角。'},
 {id:'breach',name:'穿墙',hint:'厚度按整条弹道累计。自瞄能锁定透视范围内、可以穿透掩体命中的敌人。'},
 {id:'chain',name:'连锁弹射',hint:'每次命中向 12 米内的下一个目标放电，每跳衰减一次。'},
 {id:'blast',name:'击杀爆破',hint:'每次击杀制造爆炸。被炸倒的敌人还会继续引爆。'},
 {id:'power',name:'伤害倍增',hint:'提高枪械直接伤害，与爆头和弹射叠加。'},
 {id:'clip',name:'无限弹药',hint:'逐步扩大弹匣。Lv.31 起节省弹药，Lv.40 无需换弹。'},
 {id:'fast',name:'快速装填',hint:'加快装填动作。弹匣打空时默认自动换弹。'},
 {id:'armor',name:'复合装甲',hint:'玩家生命固定为 100。装甲只降低敌人子弹伤害，不增加生命上限。'},
 {id:'vamp',name:'击杀修复',hint:'击杀时即时修复装甲，不超过生命上限。'},
 {id:'rate',name:'射速超频',hint:'缩短每一发子弹的射击间隔，三连发的组间停顿也会一并缩短。'},
 {id:'stride',name:'移速加速',hint:'提升地面与空中的移动速度。横向移动能躲开更多火力。'},
 {id:'dash',name:'矢量推进',hint:'按 Shift 朝移动方向冲刺，空中也能使用。Lv.20 起可在空中再按空格二段跳。'},
 {id:'clock',name:'子弹时间',hint:'启动后敌人只剩 30% 速度。冷却 22 秒，Lv.20 起击杀减冷却，Lv.30 击杀延长 1 秒。'},
 {id:'profit',name:'赏金倍增',hint:'和爆头、连杀奖金相乘，击杀时立即到账。'},
 {id:'combo',name:'连杀红利',hint:'生存期间连续击杀可赚取更多赏金。默认每 3 连杀加 10%，上限 50%，阵亡后重新计算。'},
 {id:'rarity',name:'稀有猎场',hint:'每级增加高品质机兵的出现概率。红名每级增加 0.2 个百分点。'},
 {id:'bounty',name:'掉落增幅',hint:'放大击杀掉落，与赏金倍增及机兵品质相乘。'}
]
// Prices are the first micro-level of each legacy stage. A legacy level is
// split into ten purchases below, so the first auto-aim step is a meaningful
// progression choice instead of a demo-price impulse buy.
const stagePrices:Record<Mod,number[]>={
 scan:[30000,150000,750000,4000000,25000000],lock:[60000,300000,1500000,8000000,45000000,250000000],head:[120000,600000,3000000,18000000,100000000],trigger:[90000,450000,2200000,12000000,60000000],
 magnet:[35000,175000,875000,4500000],stable:[40000,200000,1000000,5000000],breach:[120000,600000,3000000,18000000,100000000],chain:[180000,900000,4500000,25000000,140000000],blast:[220000,1100000,5500000,30000000],
 power:[350000,1750000,9000000,45000000,250000000],clip:[500000,2500000,12500000,65000000],fast:[100000,500000,2500000],armor:[180000,900000,4500000,25000000,140000000],vamp:[250000,1250000,6000000,35000000],
 rate:[350000,1750000,9000000,45000000,250000000],stride:[120000,600000,3000000],dash:[400000,2000000,10000000],clock:[500000,2500000,12500000],profit:[700000,3500000,18000000,90000000,500000000],combo:[900000,4500000,22000000,110000000],
 rarity:[1500000,7500000,40000000,200000000,1000000000],bounty:[3000000,15000000,75000000,400000000,2000000000]
 }
const progression:Partial<Record<Mod,[Mod,number]>>={magnet:['scan',1],stable:['magnet',1],lock:['scan',2],head:['lock',2],trigger:['lock',1],breach:['scan',2],chain:['magnet',1],blast:['chain',2],power:['stable',2],clip:['power',1],fast:['stable',1],armor:['fast',1],vamp:['armor',1],rate:['fast',2],stride:['magnet',1],dash:['stride',2],clock:['dash',1],profit:['clock',1],combo:['profit',2],rarity:['scan',2],bounty:['profit',2]}
const perkCategories:Record<Mod,number>={
  scan:0,lock:0,head:0,trigger:0,magnet:1,stable:1,breach:1,chain:1,
  blast:2,power:2,clip:2,fast:2,armor:2,vamp:2,rate:2,
  stride:3,dash:3,clock:3,profit:3,combo:3,rarity:3,bounty:3
}
// The first pass was tuned for fast demos. Live progression uses a slower
// economy so every new gun, map and perk requires a meaningful run history.
for(const gun of Object.values(guns))if(gun.price)gun.price=Math.ceil(gun.price*1.65)
export const zonePay=(id:string)=>id==='zenith'?2.2:id==='spillway'?1.45:1
export const zoneArmor=(id:string)=>id==='zenith'?2.05:id==='spillway'?1.38:1
for(const sector of sectors)if(sector.price&&zonePay(sector.id)===1)sector.price=Math.ceil(sector.price*1.65)
const sample=(values:readonly number[],level:number)=>{
 const n=Math.max(0,Math.min(values.length-1,level)),i=Math.floor(n),f=n-i
 return values[i]+(values[i+1]===undefined?0:(values[i+1]-values[i])*f)
}
export const capacity=(id:WeaponId,level:number)=>Math.ceil(guns[id].mag*clipScaleAt(level)-1e-8)
export const loadTime=(id:WeaponId,level:number)=>guns[id].reload*reloadScaleAt(level)
export const reachAt=(level:number)=>level>=5?999:sample([0,.8,1.8,3.5,6,18],level)
export const scanRangeAt=(level:number)=>level>=5?999:sample([0,8,16,26,40,65],level)
export const aimRange=[0,5,10,18,35,70,180]
export const turnSpeed=[0,35,85,180,380,1300,1300]
export const delay=[.54,.24,.1,.05,.025,0]
export const aimRangeAt=(level:number)=>sample(aimRange,level)
export const turnSpeedAt=(level:number)=>level>=5?1e5:sample(turnSpeed,level)
export const delayAt=(level:number)=>sample(delay,level)
export const gain=[1,1.2,1.5,2,3,5]
export const damageScaleAt=(level:number)=>sample([1,1.15,1.35,1.6,2,3],level)
export const gainAt=(level:number)=>sample(gain,level)
export const qualityGainAt=(level:number)=>sample(qualityGain,level)
export const bountyGainAt=(level:number)=>sample(bountyGain,level)
export const vampAt=(level:number)=>sample([0,12,25,50,100],level)
export const blastRadiusAt=(level:number)=>sample([0,3.5,5,7,9],level)
export const blastDamageAt=(level:number)=>sample([0,55,90,140,200],level)
export const clockDurationAt=(level:number)=>sample([0,3,5,7],level)
export const comboBonus=(n:number,lv:number)=>{
 const i=Math.floor(Math.max(0,Math.min(4,lv))),f=Math.max(0,Math.min(1,lv-i))
 const value=(tier:number)=>Math.min([.5,.75,1,1.5,2.5][tier],Math.floor(n/[3,3,3,2,1][tier])*[.1,.15,.2,.25,.25][tier])
 return value(i)+(value(Math.min(4,i+1))-value(i))*f
}
export const qualityGain=[1,2,4,8,16]
export const bountyGain=[1,1.25,1.6,2.2,3.2,5]
export const cashFor=(kind:Kind,head:boolean,streak:number,profit:number,combo=0,quality=1,bounty=0)=>Math.round(troops[kind].cash*(1+(head?.25:0)+comboBonus(streak,combo))*gainAt(profit)*quality*bountyGainAt(bounty))
export const rateScaleAt=(level:number)=>sample([1,1.15,1.3,1.6,2,3],level)
export const strideAt=(level:number)=>sample([1,1.15,1.3,1.5],level)
export const dashCooldownAt=(level:number)=>sample([3.6,2.4,1.9,1.1],level)
export const chainDamageAt=(level:number)=>sample([0,.5,.6,.75,.9,1],level)
export const chainTargetsAt=(level:number)=>level<=0?0:level>=5?6:Math.max(1,Math.floor(level))
export const magnetMeters=[0,.08,.18,.32,.55] as const
export const magnetAt=(level:number)=>sample(magnetMeters,level)
export const clipScaleAt=(level:number)=>sample([1,1.5,2,4,4],level)
export const savedRoundsAt=(level:number)=>Math.max(0,Math.min(10,Math.round(level*10)-30))
export const reloadScaleAt=(level:number)=>sample([1,.75,.55,.30],level)
const num=(x:number)=>String(Math.round(x*1000)/1000)
const pct=(x:number)=>num(100*x)+'%'
function effect(id:Mod,l:number):string{
 switch(id){
  case 'scan':return l>=5?'全图透视 · 雷达':num(scanRangeAt(l))+' 米透视'
  case 'lock':return l>=6?'360° 环视 · 瞬锁':num(aimRangeAt(l))+'° · '+(l>=5?'瞬锁':num(turnSpeedAt(l))+'°/秒')
  case 'head':return pct(l/5)+' 锁头'
  case 'trigger':return (l>=4?'主动':l>=3?'腰射':'开镜')+' · '+num(delayAt(l)*1000)+' 毫秒'
  case 'magnet':return num(magnetAt(l)*100)+' 厘米'
  case 'stable':return '后坐与散布 −'+pct(l/4)
  case 'breach':return l>=5?'无视掩体':num(reachAt(l))+' 米穿透'
  case 'chain':return chainTargetsAt(l)+' 跳 · 每跳 '+pct(chainDamageAt(l))
  case 'blast':return num(blastRadiusAt(l))+' 米 · '+num(blastDamageAt(l))+' 伤害'
  case 'power':return '伤害 ×'+num(damageScaleAt(l))
  case 'clip':return l>=4?'无限弹药':l>3?'4 倍弹匣 · 节弹 '+(savedRoundsAt(l)*10)+'%':'弹匣 ×'+num(clipScaleAt(l))
  case 'fast':return '换弹耗时 −'+pct(1-reloadScaleAt(l))
  case 'armor':return '子弹减伤 '+pct(l*.1)
  case 'vamp':return '击杀 +'+num(vampAt(l))+' HP'
  case 'rate':return '射速 ×'+num(rateScaleAt(l))
  case 'stride':return '移速 +'+pct(strideAt(l)-1)
  case 'dash':return '冷却 '+num(dashCooldownAt(l))+' 秒'+(l>=2?' · 二段跳':'')
  case 'clock':return '持续 '+num(clockDurationAt(l))+' 秒'+(l>=3?' · 击杀续时':l>=2?' · 击杀减冷却':'')
  case 'profit':return '收入 ×'+num(gainAt(l))
  case 'combo':return '连杀上限 +'+pct(comboBonus(100,l))
  case 'rarity':return '红名概率 +'+pct(.02*l)
  case 'bounty':return '掉落 ×'+num(bountyGainAt(l))
 }
}
export const perks:Perk[]=descriptions.map(({id,name,hint})=>{
 const costs=stagePrices[id].flatMap(base=>Array.from({length:10},(_,i)=>Math.ceil(base*Math.pow(1.18,i))))
 const need=progression[id]
 return {id,name,hint,category:perkCategories[id],cost:costs,req:need?[need[0],need[1]*10]:undefined,
   effects:costs.map((_,i)=>'Lv.'+(i+1)+'　'+effect(id,(i+1)/10))}
})
export const perk=(id:Mod)=>perks.find(p=>p.id===id)!
export const fmt=(v:number)=>Math.floor(v).toLocaleString('en-US')
export const money=(v:number)=>'$'+fmt(v)
export function playTime(seconds:number){
 const min=Math.floor(seconds/60),sec=Math.floor(seconds)%60
 return min.toString().padStart(2,'0')+':'+sec.toString().padStart(2,'0')
}
