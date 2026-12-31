'use strict';
// All inventory operations use the save's RNG. Presentation and combat have separate clocks.
window.TideAbyss=(()=>{
  const KEY='black-shores.tide-abyss.v1', LIMIT=999999999, BAG=400, PRICE=160;
  const statsNames={atk:'攻击',hp:'生命',speed:'速度',crit:'暴击率',cd:'暴击伤害',break:'击破特攻',charge:'充能效率'};
  const keys=Object.keys(statsNames), subPower=[3.8,5.2,2.6,3.2,6.4,6,3.8], mainPower=[32,42,18,22,44,42,24];
  const armSlots=['主武','护手','战靴','核心徽章','共鸣链坠'], relicSlots=['潮冠','星羽','刻盘','晶盏','心弦'];
  const arms=[
    ['破盾追击','削韧 +24%','击破追击 55','首领击破推条 +50% · 易伤 +12%'],
    ['战技循环','战技增伤 22%','免耗点 +24%','战技拉条 20% · 普攻额外回 1 点'],
    ['终结连发','充能 +16%','终结增伤 36%','终结后全队充能 12 · 战技点 +1'],
    ['护盾反击','生命 +28%','开场护盾 40 · 格挡反击 55','终结全队护盾 34 · 反击再加 90']
  ];
  const echoes=[
    ['沉星','暴击率 +10%','暴击伤害 +34% · 暴击回能 6'],
    ['逐浪','速度 +10%','免耗点 +18% · 战技拉条 12%'],
    ['裂礁','削韧 +16%','击破追击 45 · 首领易伤 +8%'],
    ['月汐','充能 +12%','终结增伤 28% · 全队护盾 18']
  ];
  // Every rank grants the per-copy bonus. At ranks 2, 4 and 6 a new effect joins it.
  const cores=[
    ['断潮之锋','break',6,{follow:32},{delay:25},{fragile:10},{breakSP:1,follow:48}],
    ['不落星轨','burst',6,{teamCharge:4},{burstShield:12},{burstSP:1},{teamCharge:6,burst:22}],
    ['逆时航标','speed',2,{advance:4},{startSP:1},{advance:6},{quick:1}],
    ['余烬回路','skill',5,{free:8},{critEnergy:4},{free:12},{skillCharge:10}],
    ['白夜壁垒','hp',6,{startShield:18},{counter:35},{burstShield:18},{counter:58,guardEnergy:7}],
    ['深海棱镜','crit',2,{cd:12},{boss:12},{critEnergy:5},{cd:30,boss:18}],
    ['碎浪楔','break',3,{follow:8},{delay:10},{follow:14},{fragile:5}],
    ['脉冲泵','charge',2,{startEnergy:5},{skillCharge:3},{teamCharge:2},{startEnergy:12}],
    ['双生刃','atk',2,{skill:4},{crit:3},{skill:8},{basicSP:1}],
    ['疾流帆','speed',1,{advance:2},{startSP:1},{advance:4},{free:7}],
    ['棱光镜','cd',4,{crit:2},{boss:5},{crit:4},{critEnergy:3}],
    ['守夜锚','hp',3,{startShield:8},{counter:16},{burstShield:8},{guardEnergy:5}]
  ];
  const materials=[['锻潮钢','ore',8],['回响砂','essence',6],['附魔宝珠','orbs',1]];
  const banners=['黑海岸战备池','破韧追击 UP','终结连发 UP'];
  const currencies={crystals:'潮序星晶',tickets:'共鸣跃迁券',dust:'余波星尘',orders:'深渊讨伐令',pillars:'通关开柱',
    ore:'锻潮钢',orbs:'附魔宝珠',protection:'保护券',essence:'回响砂',modules:'定向遗器模组'};
  const shop={tickets:8,protection:6,modules:24,shard:12};
  const range=n=>Array.from({length:n},(_,i)=>i);
  const integer=(v,max=LIMIT,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const check=(ok,msg='存档格式或数据异常')=>{if(!ok)throw new Error(msg)};
  const gain=(s,k,n)=>s.wallet[k]=Math.min(LIMIT,s.wallet[k]+n);
  const sum=a=>a.reduce((x,y)=>x+y,0);
  function random(s){
    let x=s.seed;
    x^=x<<13;x^=x>>>17;x^=x<<5;
    s.seed=x>>>0;
    return s.seed/4294967296;
  }
  const pick=(s,list)=>list[Math.floor(random(s)*list.length)];
  function fresh(seed=Date.now()){
    const counter=()=>({misses:0,guaranteed:false,losses:0});
    return {version:1,seed:(seed>>>0)||1,wallet:Object.fromEntries(Object.keys(currencies).map(k=>[k,0])),
      pity:[counter(),counter()],ranks:Array(12).fill(null),shards:Array(12).fill(0),pulls:0,history:[],
      gear:Array(20).fill(0),forge:range(5).map(()=>({set:null,plus:0,bless:0,orb:null})),
      relics:[],equipped:Array(5).fill(null),nextId:1,cleared:0,harbor:false,elite:false,bestWave:0};
  }
  function fiveRate(n){
    return n>=80?1:.006+Math.max(0,n-69)*.06;
  }
  function pityRoll(p,event,rarityRoll,upRoll){
    const at=++p.misses, chance=fiveRate(at);
    if(rarityRoll>=chance)return {stars:rarityRoll<chance+.051?4:3,at,reason:'',up:false};
    p.misses=0;
    if(!event)return {stars:5,at,reason:'常驻',up:false};
    // Guaranteed 5-stars between two lost 50/50s do not reset the small-pity streak.
    const captured=!p.guaranteed&&p.losses===2;
    const up=p.guaranteed||captured||upRoll<.5;
    const reason=p.guaranteed?'大保底':captured?'捕获明光':up?'命中 UP':'未命中 UP';
    if(!p.guaranteed)p.losses=up?0:p.losses+1;
    p.guaranteed=!up;
    return {stars:5,at,reason,up};
  }
  function unlock(s,id){
    const rank=s.ranks[id];
    if(rank===6){
      const dust=id<6?60:12;
      gain(s,'dust',dust);
      return {rank,dust};
    }
    s.ranks[id]=rank===null?0:rank+1;
    return {rank:s.ranks[id],dust:0};
  }
  function draw(s,pool,n=1){
    check(integer(pool,2)&&(n===1||n===10),'跃迁参数无效');
    const tickets=Math.min(s.wallet.tickets,n),cost=(n-tickets)*PRICE;
    check(s.wallet.crystals>=cost,'跃迁券或星晶不足，通关任意战斗即可获得');
    s.wallet.tickets-=tickets;s.wallet.crystals-=cost;
    const results=[];
    for(let i=0;i<n;i++){
      const result=pityRoll(s.pity[pool?1:0],pool!==0,random(s),random(s));
      let id;
      if(result.stars===5)id=result.up?pool-1:pick(s,range(6).filter(k=>k!==pool-1));
      else if(result.stars===4)id=6+pick(s,range(6));
      else id=12+pick(s,range(3));
      const reward=id<12?unlock(s,id):{rank:null,dust:0};
      if(id>=12){
        const [,key,value]=materials[id-12];gain(s,key,value);
      }
      s.pulls=Math.min(LIMIT,s.pulls+1);
      const record={...result,...reward,id,pool,number:s.pulls};
      s.history.unshift(record);results.push(record);
    }
    s.history.length=Math.min(120,s.history.length);
    return results;
  }
  function exchange(s,key,id){
    check(Object.hasOwn(shop,key),'兑换项目不存在');
    if(key==='shard')check(integer(id,11)&&s.ranks[id]!==6,'请选择未满命的战技核或插件');
    const cost=key==='shard'&&id>=6?4:shop[key];
    check(s.wallet.dust>=cost,'余波星尘不足，满命后重复跃迁可获得');
    s.wallet.dust-=cost;
    if(key!=='shard'){gain(s,key,1);return}
    if(++s.shards[id]===3){s.shards[id]=0;return unlock(s,id)}
  }

  // The engraving belongs to the slot. A new piece cannot duplicate or discard its level or orb.
  const bonus=[0,1,2,3,4,5,6,7,8,9,10,12,15,20,26,34];
  function armStats(slot,quality){
    const key=['atk','crit','speed','break','charge'][slot];
    const attributes={atk:quality===2?9:5};
    attributes[key]=(attributes[key]||0)+[8,5,6,10,6][slot]*quality;
    return attributes;
  }
  function forgeQuote(item){
    const {plus,bless}=item;
    return {cost:6+plus*2,rate:plus<10?100:plus===15?0:Math.min(100,[75,55,35,22,12][plus-10]+bless),
      multiplier:1+bonus[plus]/100};
  }
  function engrave(s,slot,set){
    check(integer(slot,4)&&integer(set,3)&&s.gear[set*5+slot],'尚未获得这件武装');
    s.forge[slot].set=set;
  }
  function enhance(s,slot,protect=false){
    const item=s.forge[slot];
    check(item&&item.set!==null&&item.plus<15,'请选择尚未满级的已装备武装');
    const {rate,cost}=forgeQuote(item);
    check(s.wallet.ore>=cost,'锻潮钢不足');
    check(!protect||rate===100||s.wallet.protection>0,'保护券不足');
    const success=rate===100||random(s)<rate/100;
    if(success||!protect)s.wallet.ore-=cost;
    else s.wallet.protection--;
    if(success){item.plus++;item.bless=0}
    else item.bless=Math.min(100,item.bless+(protect?40:20));
    return success;
  }
  function enchant(s,slot,key){
    check(integer(slot,4)&&s.forge[slot].set!==null&&keys.includes(key),'请选择已装备武装和宝珠属性');
    check(s.forge[slot].orb!==key,'该属性已附魔');
    check(s.wallet.orbs>0,'附魔宝珠不足');
    s.wallet.orbs--;s.forge[slot].orb=key;
  }
  function pillar(s){
    const w=s.wallet;
    check(w.pillars||w.orders,'需要通关深渊或消耗一枚讨伐令');
    if(w.pillars)w.pillars--;else w.orders--;
    const slot=pick(s,range(5)),set=pick(s,range(4)),index=set*5+slot;
    const quality=random(s)<.1?2:1,duplicate=s.gear[index]>=quality;
    s.gear[index]=Math.max(quality,s.gear[index]);
    if(s.forge[slot].set===null)engrave(s,slot,set);
    const ore=duplicate?55:28;
    gain(s,'ore',ore);gain(s,'orbs',1);
    const relic=dropRelic(s);
    return {slot,set,quality,duplicate,ore,relic};
  }

  const relicById=(s,id)=>s.relics.find(r=>r.id===id);
  function otherStat(s,except){return pick(s,keys.filter(k=>!except.includes(k)))}
  function dropRelic(s,{set,slot,main,subs=[]}={}){
    if(s.relics.length>=BAG){gain(s,'essence',20);return null}
    set??=pick(s,range(4));slot??=pick(s,range(5));main??=pick(s,keys);
    const types=[...subs];
    while(types.length<4)types.push(otherStat(s,[main,...types]));
    // A valid imported counter can already be at the safe-integer limit.
    const id=s.nextId<Number.MAX_SAFE_INTEGER-1?s.nextId++:range(BAG).find(i=>!relicById(s,i+1))+1;
    const r={id,set,slot,main,subs:types,rolls:[],locked:false};
    s.relics.push(r);
    if(s.equipped[slot]===null)s.equipped[slot]=r.id;
    return r;
  }
  function equipRelic(s,id){
    const r=relicById(s,id);
    check(r,'遗器不存在');
    s.equipped[r.slot]=id;
  }
  const level=r=>r.rolls.length*4;
  const rollsAt=(r,i)=>r.rolls.filter(k=>i===k).length;
  function values(r){
    const v={[r.main]:mainPower[keys.indexOf(r.main)]*(.25+.15*r.rolls.length)};
    r.subs.forEach((k,i)=>v[k]=subPower[keys.indexOf(k)]*(1+rollsAt(r,i)));
    return v;
  }
  function grade(r){
    const v=values(r);
    // Crit value is computed from substats only, so a crit main does not mask poor rolls.
    const cv=(r.main==='crit'?0:(v.crit||0)*2)+(r.main==='cd'?0:v.cd||0);
    const points=r.subs.reduce((n,k,i)=>n+(1+rollsAt(r,i))*({crit:7,cd:7,speed:5,atk:4,charge:4,break:3,hp:2})[k],0);
    const score=points+(r.subs.includes('crit')&&r.subs.includes('cd')?5:0);
    return {score,cv:Math.round(cv*10)/10,rank:score>=56?'ACE':score>=46?'S':score>=36?'A':score>=26?'B':'C'};
  }
  const rollCost=r=>8+4*r.rolls.length;
  function levelRelic(s,id){
    const r=relicById(s,id);
    check(r&&level(r)<20,'请选择尚未满级的遗器');
    check(s.wallet.essence>=rollCost(r),'回响砂不足，可分解闲置遗器');
    s.wallet.essence-=rollCost(r);
    const i=pick(s,range(4));
    r.rolls.push(i);
    return r.subs[i];
  }
  const spare=(s,r)=>!r.locked&&!s.equipped.includes(r.id);
  function ingredients(s,ids){
    check(Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length,'请选择不重复的遗器');
    const items=ids.map(id=>relicById(s,id));
    check(items.every(r=>r&&spare(s,r)),'已装备或已锁定的遗器不能消耗');
    return items;
  }
  const salvageValue=r=>12+sum(range(r.rolls.length).map(i=>6+3*i));
  function salvage(s,ids){
    const amount=sum(ingredients(s,ids).map(salvageValue));
    s.relics=s.relics.filter(r=>!ids.includes(r.id));
    gain(s,'essence',amount);
    return amount;
  }
  function synthesize(s,ids,set){
    check(integer(set,3)&&ids?.length===3,'需选择套装和三件闲置遗器');
    ingredients(s,ids);
    s.relics=s.relics.filter(r=>!ids.includes(r.id));
    return dropRelic(s,{set});
  }
  function customize(s,choice){
    const {set,slot,main,subs}=choice;
    check(integer(set,3)&&integer(slot,4)&&Array.isArray(subs)&&subs.length===2&&
      new Set([main,...subs]).size===3&&[main,...subs].every(k=>keys.includes(k)),'主词条和两条副词条不能重复');
    check(s.wallet.modules,'定向遗器模组不足');
    check(s.relics.length<BAG,'背包已满，请先整理遗器');
    s.wallet.modules--;
    const r=dropRelic(s,{set,slot,main,subs});r.locked=true;
    return r;
  }
  function reforge(s,id,locks){
    const r=relicById(s,id);
    check(r&&!r.locked,'先解锁遗器才能重铸');
    check(Array.isArray(locks)&&locks.length===2&&locks[0]!==locks[1]&&locks.every(k=>r.subs.includes(k)),'需锁定两条不同副词条');
    check(s.wallet.essence>=30,'双锁重铸需要 30 回响砂');
    s.wallet.essence-=30;
    const free=range(4).filter(i=>!locks.includes(r.subs[i]));
    const old=free.map(i=>r.subs[i]);
    // At least one new type. Locked types and every jump they received remain in place.
    r.subs[free[0]]=otherStat(s,[r.main,...locks,...old]);
    r.subs[free[1]]=otherStat(s,[r.main,...locks,r.subs[free[0]]]);
    r.rolls=r.rolls.map(i=>free.includes(i)?pick(s,free):i);
    return r;
  }

  function rewards(s,mode,floor=1,clearedWaves=0){
    const abyss=mode==='abyss',endless=mode==='endless',elite=mode==='elite';
    check(abyss||endless||elite||mode==='harbor','未知战斗类型');
    if(abyss)check(integer(floor,Math.min(30,s.cleared+1),1),'请先通关上一层');
    if(endless)check(s.cleared===30&&integer(clearedWaves,LIMIT,1),'需先通关 30 层并战胜一波敌人');
    const first=endless?false:abyss?s.cleared<floor:!s[mode];
    const tier=endless?6:abyss?1+Math.floor(floor/6):elite?2:1;
    const qty=endless?clearedWaves:1;
    const wallet={
      crystals:qty*(80+tier*40)+(first?200:0),
      tickets:qty*(elite||abyss||endless?2:1)+(first?7:0),
      ore:qty*(25+tier*10)+(first?35:0),essence:qty*(16+tier*4),
      orders:abyss||endless?0:elite?2:1,pillars:abyss||endless?qty:0,
      protection:first&&abyss?2:0,modules:first&&abyss&&floor%3===0?1:0
    };
    return {first,wallet};
  }
  function settle(s,mode,floor,won,clearedWaves=0){
    if(mode==='endless'?!clearedWaves:!won)return null;
    const grant=rewards(s,mode,floor,clearedWaves);
    for(const [k,v] of Object.entries(grant.wallet))gain(s,k,v);
    if(mode==='abyss')s.cleared=Math.max(s.cleared,floor);
    else if(mode==='endless')s.bestWave=Math.max(s.bestWave,clearedWaves);
    else s[mode]=true;
    grant.relic=dropRelic(s);
    return grant;
  }
  const bonuses=[
    [{break:24},{follow:55},{delay:50,fragile:12}],
    [{skill:22},{free:24},{advance:20,basicSP:1}],
    [{charge:16},{burst:36},{teamCharge:12,burstSP:1}],
    [{hp:28},{startShield:40,counter:55},{burstShield:34,counter:90}]
  ];
  const echoBonuses=[
    [{crit:10},{cd:34,critEnergy:6}],[{speed:10},{free:18,advance:12}],
    [{break:16},{follow:45,fragile:8}],[{charge:12},{burst:28,burstShield:18}]
  ];
  const caps={atk:260,hp:320,speed:125,crit:100,cd:380,break:350,charge:110,follow:240,delay:100,fragile:35,
    skill:120,burst:150,free:90,advance:50,startShield:125,counter:300,teamCharge:20,burstShield:90,
    startEnergy:45,skillCharge:20,boss:45,critEnergy:16,guardEnergy:16,breakSP:1,burstSP:2,startSP:3,basicSP:2,quick:1};
  const effects={...statsNames,follow:'击破追击',delay:'首领推条',fragile:'首领易伤',skill:'战技增伤',burst:'终结增伤',
    free:'战技免耗',advance:'战技拉条',startShield:'初始护盾',counter:'护盾反击',teamCharge:'终结全队充能',burstShield:'终结全队护盾',
    startEnergy:'初始充能',skillCharge:'战技充能',boss:'对首领增伤',critEnergy:'暴击回能',guardEnergy:'格挡回能',
    breakSP:'击破回点',burstSP:'终结回点',startSP:'初始战技点',basicSP:'普攻额外回点',quick:'每波首次战技额外拉条 25%'};
  const isPct=k=>keys.includes(k)||['delay','fragile','skill','burst','free','advance','boss'].includes(k);
  function coreEffects(id,rank){
    const [,k,n,...steps]=cores[id];
    return [{[k]:n*(rank+1)},...steps.slice(0,1+Math.floor(rank/2))];
  }
  function stats(s){
    const m=Object.fromEntries(Object.keys(caps).map(k=>[k,0]));
    const apply=block=>{for(const [k,v] of Object.entries(block))m[k]+=v};
    m.multiplier=1;m.armCounts=[0,0,0,0];m.echoCounts=[0,0,0,0];
    s.ranks.forEach((rank,id)=>{if(rank!==null)coreEffects(id,rank).forEach(apply)});
    s.forge.forEach((piece,i)=>{
      if(piece.set===null)return;
      const quality=s.gear[5*piece.set+i];
      m.armCounts[piece.set]++;
      apply(armStats(i,quality));
      m.multiplier*=forgeQuote(piece).multiplier;
      if(piece.orb)m[piece.orb]+=subPower[keys.indexOf(piece.orb)]*1.5;
    });
    for(const id of s.equipped){
      const r=relicById(s,id);
      if(r){m.echoCounts[r.set]++;apply(values(r))}
    }
    for(let i=0;i<4;i++){
      [2,3,5].forEach((n,j)=>{if(m.armCounts[i]>=n)apply(bonuses[i][j])});
      [2,4].forEach((n,j)=>{if(m.echoCounts[i]>=n)apply(echoBonuses[i][j])});
    }
    m.active=Object.keys(caps).some(k=>m[k]>0);
    m.cd+=50;
    for(const [k,cap] of Object.entries(caps))m[k]=Math.min(cap,Math.round(m[k]*100)/100);
    return m;
  }

  // Reject the whole import before replacing a save. Never turn a bad reference into free gear.
  function validate(s){
    const shape=(obj,names)=>check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&
      Object.keys(obj).length===names.length&&names.every(k=>Object.hasOwn(obj,k)));
    const list=(v,n,test)=>check(Array.isArray(v)&&v.length===n&&v.every(test));
    const bool=v=>typeof v==='boolean';
    shape(s,Object.keys(fresh(1)));
    check(s.version===1&&integer(s.seed,4294967295,1)&&integer(s.cleared,30)&&integer(s.bestWave)&&
      (s.cleared===30||!s.bestWave)&&bool(s.harbor)&&bool(s.elite)&&integer(s.pulls));
    shape(s.wallet,Object.keys(currencies));
    check(Object.values(s.wallet).every(v=>integer(v)));
    list(s.pity,2,(p,i)=>{
      shape(p,['misses','guaranteed','losses']);
      return integer(p.misses,79)&&integer(p.losses,i?2:0)&&bool(p.guaranteed)&&(!p.guaranteed||p.losses>0);
    });
    list(s.ranks,12,n=>n===null||integer(n,6));
    list(s.shards,12,n=>integer(n,2));
    list(s.gear,20,n=>integer(n,2));
    list(s.forge,5,(p,i)=>{
      shape(p,['set','plus','bless','orb']);
      return integer(p.plus,15)&&integer(p.bless,100)&&p.bless%20===0&&
        (p.plus>=10&&p.plus<15||p.bless===0)&&(p.orb===null||keys.includes(p.orb))&&
        (p.set===null?!p.plus&&!p.bless&&p.orb===null:integer(p.set,3)&&s.gear[p.set*5+i]>0);
    });
    check(Array.isArray(s.history)&&s.history.length<=120&&s.history.length<=s.pulls);
    for(const h of s.history){
      shape(h,['number','id','rank','pool','reason','stars','up','at','dust']);
      check(integer(h.number,s.pulls,1)&&integer(h.id,14)&&integer(h.pool,2)&&integer(h.at,80,1)&&bool(h.up)&&
        h.stars===(h.id<6?5:h.id<12?4:3)&&(h.id<12?integer(h.rank,6):h.rank===null)&&
        (h.dust===0||h.rank===6&&h.dust===(h.id<6?60:12))&&
        (h.stars===5?(h.pool?['大保底','捕获明光','命中 UP','未命中 UP'].includes(h.reason):h.reason==='常驻'):h.reason==='')&&
        h.up===(h.stars===5&&h.id===h.pool-1));
    }
    check(Array.isArray(s.relics)&&s.relics.length<=BAG&&integer(s.nextId,Number.MAX_SAFE_INTEGER-1,1));
    const ids=new Map();
    for(const r of s.relics){
      shape(r,['id','set','slot','main','subs','rolls','locked']);
      check(integer(r.id,s.nextId-1,1)&&!ids.has(r.id)&&integer(r.slot,4)&&integer(r.set,3)&&
        keys.includes(r.main)&&bool(r.locked));
      list(r.subs,4,k=>keys.includes(k));
      check(new Set([r.main,...r.subs]).size===5&&Array.isArray(r.rolls)&&r.rolls.length<=5&&r.rolls.every(n=>integer(n,3)));
      ids.set(r.id,r.slot);
    }
    list(s.equipped,5,(id,i)=>id===null||ids.get(id)===i);
    return s;
  }
  const encode=s=>JSON.stringify(validate(s));
  function decode(json){
    check(typeof json==='string'&&json.length<=500000,'存档过大或格式不符');
    let parsed;
    try{parsed=JSON.parse(json)}catch{throw new Error('无法解析存档 JSON')}
    return validate(parsed);
  }
  function profile(storage){
    let save=fresh(),warning='',blocked=false;
    try{
      storage??=window.localStorage;
      const raw=storage.getItem(KEY);
      if(raw!==null)save=decode(raw);
    }catch{
      blocked=true;warning='无法读取原存档，当前进度仅在本局有效。可导出或导入有效存档。';
    }
    function persist(){
      if(blocked)return;
      try{storage.setItem(KEY,encode(save));warning=''}
      catch{warning='本地写入失败，请导出存档后再离开。'}
    }
    return {get save(){return save},get warning(){return warning},persist,
      replace(text){
        const valid=decode(text);
        storage.setItem(KEY,encode(valid));
        save=valid;blocked=false;warning='';
      }};
  }
  const api={KEY,PRICE,cores,materials,arms,echoes,armSlots,relicSlots,banners,currencies,shop,bonus,
    fresh,encode,decode,validate,profile,random,fiveRate,pityRoll,draw,exchange,forgeQuote,engrave,enhance,enchant,pillar,
    equipRelic,values,level,grade,levelRelic,salvage,synthesize,customize,reforge,rewards,settle,stats};

  // Small, self-contained vector engravings. They share a 64-unit dial and inherit rarity colours.
  const marks={
    compass:'M32 4V12M32 52V60M4 32H12M52 32H60M15 15L21 21M43 43L49 49M49 15L43 21M21 43L15 49M32 10A22 22 0 1 0 32.1 10ZM17 47L26 26L47 17L38 38ZM26 26L38 38M32 27L37 32L32 37L27 32Z',
    star:'M32 3L39 24L59 32L39 39L32 61L25 39L5 32L25 24ZM32 17L36 28L47 32L36 36L32 47L28 36L17 32L28 28ZM12 12L17 17M47 17L52 12M12 52L17 47M47 47L52 52',
    coin:'M32 3L52 20L42 49L32 60L22 49L12 20ZM12 20L32 29L52 20M32 3V29L22 49M32 29L42 49M32 29V60',
    ticket:'M6 18H58V27Q48 32 58 37V46H6V37Q16 32 6 27ZM20 18V24M20 29V35M20 40V46M38 23L41 29L48 32L41 35L38 41L35 35L28 32L35 29Z',
    bell:'M26 12Q26 3 32 3Q38 3 38 12M22 14Q32 10 42 14L45 20L48 40L54 47H10L16 40L19 20ZM19 20H45M16 40H48M26 51Q32 62 38 51M32 22L38 31L32 39L26 31Z',
    dust:'M13 30L24 34L28 46L32 34L43 30L32 26L28 14L24 26ZM43 8L46 15L53 18L46 21L43 28L40 21L33 18L40 15ZM45 38L48 45L55 48L48 51L45 58L42 51L35 48L42 45ZM12 9V18M8 13H16M10 46V54M6 50H14',
    save:'M11 9H45L54 18V55H11ZM20 9V25H43V9M21 55V35H44V55M27 43H38',
    close:'M16 16L48 48M48 16L16 48',
    lock:'M15 28H49V54H15ZM21 28V19A11 11 0 0 1 43 19V28M32 38V45',
    arrow:'M8 32H53M36 14L54 32L36 50',
    blade:'M12 48L16 52L9 59L5 55ZM15 45L42 11L59 5L53 22L19 49ZM17 47L53 11M7 34L18 42L30 46L32 56L23 51L13 41ZM8 27L28 7L32 12M36 54L54 36L58 40',
    glove:'M14 23L18 9L25 6L26 20L30 4L36 5L36 20L43 9L49 12L44 29L53 24L56 30L44 43L45 55L24 60L20 45L9 33L7 20L12 18L20 30M20 45L44 43M24 51L43 48M31 23L39 32L31 40L23 32Z',
    boot:'M17 6L41 9L36 30L40 40L56 47L58 54L14 56L12 43L18 32ZM17 14L39 17M16 35L36 30M14 43L38 38M14 50L54 49M24 18L29 24L23 31M43 20L54 11L51 21L42 29',
    crest:'M32 4L40 13L56 14L52 36L44 48L32 59L20 48L12 36L8 14L24 13ZM32 12L47 21L44 37L32 50L20 37L17 21ZM32 18L36 27L44 31L36 34L32 44L28 34L20 31L28 27Z',
    chain:'M9 7Q6 23 25 31M55 7Q58 23 39 31M17 5Q17 20 30 24M47 5Q47 20 34 24M32 23L46 39L32 60L18 39ZM32 31L39 40L32 51L25 40ZM6 14L14 12M9 22L17 18M50 12L58 14M47 18L55 22',
    crown:'M7 17L21 30L32 10L43 30L57 17L50 45L32 53L14 45ZM13 38L32 44L51 38M32 24L38 33L32 41L26 33ZM3 12L7 8L11 12L7 16ZM53 12L57 8L61 12L57 16Z',
    feather:'M10 58L49 14M17 49L16 34L24 21L28 25L30 14L42 8L56 5L53 23L43 27L48 31L34 42L26 41L28 46L17 49ZM23 44L25 32M34 30L42 29',
    dial:'M32 5A27 27 0 1 0 32.1 5ZM32 11A21 21 0 1 0 32.1 11ZM32 13V20M32 44V51M13 32H20M44 32H51M32 22L36 32L28 42L25 36L42 17Z',
    cup:'M11 11H53L45 34Q32 48 19 34ZM14 18H50M16 25L7 21L6 30L21 36M48 25L57 21L58 30L43 36M32 41V51L19 55H45L32 51M32 20L37 27L32 34L27 27Z',
    heart:'M32 57Q5 37 7 21Q9 5 24 11L32 19L40 11Q55 5 57 21Q59 37 32 57ZM8 26L20 22L32 45L44 22L56 26M32 19V45M20 22L32 26L44 22'
  };
  const weapons=['blade','glove','boot','crest','chain'],jewels=['crown','feather','dial','cup','heart'];
  const coreMarks=['blade','star','dial','chain','crest','coin','feather','cup','blade','boot','compass','bell','crest','dust','coin'];
  const icon=k=>`<svg class="ta-icon" aria-hidden="true" viewBox="0 0 64 64"><path d="${marks[k]}"/></svg>`;
  const pad=n=>String(n).padStart(2,'0');
  const fmt=n=>String(Math.round(n*100)/100);
  const signed=(k,n)=>effects[k]+(k==='quick'?'':' +'+fmt(n)+(isPct(k)?'%':''));
  const describe=block=>Object.entries(block).map(([k,v])=>signed(k,v)).join(' · ');
  const itemName=id=>id<12?cores[id][0]:materials[id-12][0];
  const flame=n=>n>=15?'divine':n>=13?'scarlet':n>=12?'gold':'';
  const button=(op,text,cls='',disabled=false)=>`<button type="button" data-ta="${op}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
  const select=(key,label,options,value)=>`<label class="ta-field"><span>${label}</span><select data-field="${key}">${options.map(([k,v])=>
    `<option value="${k}" ${String(k)===String(value)?'selected':''}>${v}</option>`).join('')}</select></label>`;
  const options=names=>names.map((v,i)=>[i,Array.isArray(v)?v[0]:v]);
  const statOptions=Object.entries(statsNames);
  const tabData=[['route','compass','远征'],['draw','star','跃迁'],['arms','blade','武装'],['relic','crown','遗器'],['shop','dust','星尘'],['save','save','存档']];
  const modeNames={harbor:'海港遭遇',elite:'精英连战',abyss:'深渊远征',endless:'无尽潮汐'};
  function dial(k,style=''){
    return `<div class="ta-dial ${style}" aria-hidden="true"><div class="ta-wheel"></div>
      <svg class="ta-orbit" viewBox="0 0 200 200"><g fill="none" stroke="currentColor">
      <circle cx="100" cy="100" r="87" stroke-dasharray="1 6.59" stroke-width="5"/>
      <circle cx="100" cy="100" r="77" stroke-width=".65"/><path d="M100 5L154 46L195 100L154 154L100 195L46 154L5 100L46 46Z" opacity=".44"/>
      <path d="M100 14L172 140H28ZM100 186L28 60H172Z" opacity=".28"/>
      <path fill="currentColor" d="M100 0L104 12L100 21L96 12ZM100 179L104 188L100 200L96 188ZM0 100L12 96L21 100L12 104ZM179 100L188 96L200 100L188 104Z"/>
      </g></svg>${icon(k)}</div>`;
  }
  function sea(){
    return `<svg class="ta-sea" aria-hidden="true" viewBox="0 0 640 270" preserveAspectRatio="xMidYMax slice">
      <defs><linearGradient id="taWater" x2="0" y2="1"><stop stop-color="#3b8ba6"/><stop offset=".12" stop-color="#1c485e"/><stop offset="1" stop-color="#08192b"/></linearGradient>
      <linearGradient id="taSpire" x2=".2" y2="1"><stop stop-color="#49899a"/><stop offset="1" stop-color="#102437"/></linearGradient></defs>
      <path fill="#19415a" d="M0 115l55 26 41-10 14 13 19-2 38 21 15-16 20 18 28-6 37 12 46-2 18-19 9 7 17-9 11 3 13 16 27 3 67-25 24 9 49-35 23 4 18-16 17 13 67-37v115H0Z"/>
      <path fill="url(#taSpire)" d="M335 180l40-19 12-30 17 9 6-50 10 12 9-30 6-2 5-36 6 36 6 2 9 30 7-12 5 50 17-9 14 30 38 19Z"/>
      <path fill="#102e44" d="M380 180l18-26 14-3 7-34 12-5 9-53 10 53 12 6 7 33 17 4 16 25Z"/>
      <path stroke="#8cc3cb" fill="none" d="M440 27V12M409 109l11 6 20-21 22 21 8-6M419 143l21-23 23 23M440 136v38"/>
      <path fill="url(#taWater)" d="M0 179H640V270H0Z"/>
      <path stroke="#92d7dc" opacity=".52" d="M269 180H551M347 185H465M395 189H490M366 197H443M409 202H501M386 211H472M423 218H494M380 239H443M510 189H589M220 209H335M232 189H335"/>
      <path fill="#0a1d30" d="M0 59l23 61 9 6 18 24 19-7 32 12 19 20 43-12 29 17 31 8 91 11-31 5-56 10-26 29-201 12ZM640 69l-23 42-14-7-18 51-14 6-9 20-46 10 34 12 24 24 66 14Z"/>
      <path fill="#071425" d="M0 152l45 29 15-6 43 44 146 12 65 39H0ZM640 191l-39 21-8 26-52-2-49 34h148Z"/>
      <g fill="#b2f9ff">${range(37).map(i=>`<circle cx="${(i*193+41)%632}" cy="${(i*i*19+7)%168}" r="${i%3===0?1.2:.7}" opacity="${.25+i%5*.15}"/>`).join('')}</g></svg>`;
  }

  function drawer({stage,store,route,launch,close,tone,reduce,shake,initial='route',openPillar=false}){
    const dialog=document.createElement('dialog');
    dialog.id='taDrawer';dialog.setAttribute('aria-label','深渊战备');
    stage.append(dialog);
    const $=q=>dialog.querySelector(q);
    let s=store.save,tab=initial,pool=1,core=0,slot=Math.max(0,s.forge.findIndex(p=>p.set!==null));
    let mode=route.mode,floor=route.floor||Math.min(30,s.cleared+1),native=!!route.native;
    let selected=s.equipped.find(Boolean)||null,locks=[],feed=[],craft=false,guard=false,orb='crit',lastJump='';
    let dustId=0,history=false,notice='',confirm='',frame=0,animation=null,lastFocus=null,ended=false;
    const filter={set:'',slot:'',main:'',rank:'',status:''};
    const choice={set:0,slot:0,main:'atk',sub1:'crit',sub2:'cd'};
    const reduced=()=>reduce()||matchMedia('(prefers-reduced-motion: reduce)').matches;
    const activeRelic=()=>relicById(s,selected);
    function setRelic(id){
      selected=id;locks=activeRelic()?.subs.slice(0,2)||[];lastJump='';
    }
    setRelic(selected);
    function end(next){
      if(ended)return;
      ended=true;cancelAnimationFrame(frame);
      dialog.close();dialog.remove();
      if(next)launch(next);
      else close();
    }
    function escape(){
      if(animation){skip();return}
      if(confirm){confirm='';render();return}
      end();
    }
    const wallet=(...names)=>names.map(k=>`<span class="ta-money" title="${currencies[k]}">${icon(({crystals:'coin',tickets:'ticket',dust:'dust',ore:'crest',essence:'star',orbs:'dial',orders:'ticket',pillars:'bell',modules:'cup',protection:'crest'})[k])}<span>${currencies[k]}</span><b>${s.wallet[k]}</b></span>`).join('');
    const headline=(en,name,right='')=>`<div class="ta-heading"><div><small>${en}</small><h3>${name}</h3></div>${right}</div>`;
    function routeView(m){
      const deep=mode==='abyss',infinite=mode==='endless',classic=!deep&&!infinite;
      const f=window.TideOrder.expedition(floor,1,infinite);
      const prize=rewards(s,mode,floor,infinite?1:0);
      const title=deep?'第 '+pad(floor)+' 层':modeNames[mode];
      const info=deep?f.waves+' 波 · '+f.affix+' / '+f.tip:infinite?'连续波次 · 随时撤离，按已清波数结算':mode==='elite'?'两波敌阵 · 波间补给生命与战技点':'单波遭遇 · 击破沉钟骑士，打断蓄力';
      const income=Object.entries(prize.wallet).filter(([,v])=>v).map(([k,v])=>currencies[k]+' ×'+v).join('　');
      return `<div class="ta-mode-row">${Object.entries(modeNames).map(([id,name])=>
        button('mode:'+id,(id==='endless'&&s.cleared<30?icon('lock'):'')+name,mode===id?'picked':'',id==='endless'&&s.cleared<30)).join('')}</div>
      <div class="ta-columns"><div class="ta-stack">
        <section class="ta-vista">${sea()}${dial('bell','ta-beacon')}
          <div><small>${deep?'ABYSS　/　'+pad(floor):infinite?'ENDLESS TIDE':'HARBOR　/　'+(mode==='elite'?'02':'01')}</small>
          <h2>${title}</h2><p>${info}</p></div></section>
        <section class="ta-panel">${headline('EXPEDITION','深渊远征',`<b>已通关　${s.cleared} / 30</b>`)}
          <div class="ta-floors">${range(30).map(i=>button('floor:'+(i+1),pad(i+1),
            (i<s.cleared?'done ':'')+(i+1===floor&&deep?'picked ':'')+(i===s.cleared?'frontier':''),i>s.cleared)).join('')}</div>
          <p class="ta-muted">${s.cleared<30?'依次通关，解锁下一层。每 3 层首通获得定向模组，30 层后开放无尽潮汐。':'无尽潮汐已开放　·　最佳纪录 '+s.bestWave+' 波'}</p>
        </section>
      </div><div class="ta-stack">
        <section class="ta-panel ta-build">${headline('SQUAD','小队战力',`<b>独立乘区 ×${fmt(m.multiplier)}</b>`)}
          <div class="ta-stats">${keys.map(k=>`<div><span>${statsNames[k]}</span><b>${['crit','cd'].includes(k)?'':'+'}${fmt(m[k])}%</b></div>`).join('')}
            <div><span>战技免耗</span><b>${m.free}%</b></div></div>
          <p class="ta-muted">${s.ranks.filter(n=>n!==null).length} / 12 共鸣　·　${sum(m.armCounts)} / 5 武装　·　${sum(m.echoCounts)} / 5 遗器</p>
          ${m.active?`<details><summary>战斗机制与套装</summary><p>${Object.entries(effects).filter(([k])=>!keys.includes(k)&&m[k]).map(([k])=>signed(k,m[k])).join('　')||'当前加成已计入上方属性'}</p></details>`:'<p>先赢一场海港遭遇，首胜奖励足够十连跃迁。新部位自动装配。</p>'}
        </section>
        <section class="ta-panel ta-launch">${headline('DROPS',infinite?'每波奖励':prize.first?'首通奖励':'重复挑战奖励')}
          <p>${income}　${infinite?'结算':'通关'}获遗器 ×1</p>
          ${classic?`<label class="ta-check"><input type="checkbox" data-field="native" ${native?'checked':''}>以原始数值出击，停用本局养成</label>`:''}
          ${button('launch','出击 · '+title+icon('arrow'),'prime wide')}
          <p class="ta-muted">出击将以当前配装重新开战。</p>
        </section>
      </div></div>`;
    }
    function recordName(h){
      if(h.dust)return '余波星尘 ×'+h.dust;
      if(h.id<12)return (h.rank===0?'初次获得':'星魂 '+h.rank+' 阶');
      const [,key,v]=materials[h.id-12];
      return currencies[key]+' ×'+v;
    }
    function drawView(){
      const p=s.pity[pool?1:0],id=pool?pool-1:2;
      const available=s.wallet.tickets+Math.floor(s.wallet.crystals/PRICE);
      const rank=s.ranks[core];
      const status=pool?(p.guaranteed?'下个五星必为 UP':p.losses===2?'捕获明光已就绪':'小保底 · UP 50%'):'常驻独立计数';
      return `<div class="ta-mode-row">${banners.map((b,i)=>button('pool:'+i,b,i===pool?'picked':'')).join('')}</div>
      <div class="ta-columns"><div class="ta-stack">
        <section class="ta-banner ta-pool-${pool}"><div class="ta-stars"></div>${dial(coreMarks[id],'ta-hero')}
          <div><small>RESONANCE　/　${pad(pool+1)}</small><div class="ta-rarity">★★★★★</div>
          <h2>${pool?itemName(id):'黑海岸战备池'}</h2><p>${pool?describe(coreEffects(id,0)[1])+'　·　'+signed(cores[id][1],cores[id][2]):'六件专属光锥等概率出现'}</p></div>
        </section>
        <section class="ta-panel">
          <div class="ta-between"><strong>${status}</strong><b>${p.misses} / 80</b></div>
          <div class="ta-meter"><i style="width:${p.misses*1.25}%"></i></div>
          <div class="ta-between ta-muted"><span>下一抽五星 ${fmt(fiveRate(p.misses+1)*100)}%</span><span>${pool?'小保底未中 '+p.losses+' / 2':'黑海岸常驻'}</span></div>
          <div class="ta-pair ta-draw-actions">${[1,10].map(n=>button('draw:'+n,icon('ticket')+(n===1?'跃迁一次':'十连跃迁'),n===10?'prime':'',available<n)).join('')}</div>
          <p class="ta-muted">优先使用跃迁券，缺额每抽消耗 160 星晶。当前可跃迁 ${available} 次。</p>
          <details><summary>概率与保底规则</summary><p>五星 0.6%，四星 5.1%。第 70 抽起每抽增加 6 个百分点，80 抽必出五星。两个 UP 共享计数，未中后下个五星必中，至多 160 抽。连续两次小保底未中，下次小保底触发捕获明光。常驻独立，三星产出强化材料。</p></details>
        </section>
      </div><section class="ta-panel ta-catalog">
        ${headline('RESONANCE',history?'跃迁记录':'战技共鸣',button('history',history?'查看星魂':'历史记录'))}
        ${history?`<div class="ta-history">${s.history.map(h=>`<div class="star-${h.stars}"><small>#${h.number} · ${banners[h.pool]}</small>
          <strong>${'★'.repeat(h.stars)}　${itemName(h.id)}</strong><span>${recordName(h)}　${h.reason}</span></div>`).join('')||'<p>暂无记录</p>'}</div>`:
        `<div class="ta-library">${cores.map(([name],i)=>button('core:'+i,`<span>${icon(coreMarks[i])}${name}</span><b>${s.ranks[i]===null?'—':s.ranks[i]+' 阶'}</b>`,
          'star-'+(i<6?5:4)+(core===i?' picked':''))).join('')}</div>
        <div class="ta-core-detail"><strong>${core<6?'★★★★★ 专属光锥':'★★★★ 战术插件'}　${itemName(core)}</strong>
          <p>每阶${signed(cores[core][1],cores[core][2])}，含 0 阶。获得后全队自动生效。</p>
          ${cores[core].slice(3).map((step,i)=>`<div class="${rank!==null&&rank>=i*2?'lit':''}"><b>${i*2} 阶</b>${describe(step)}</div>`).join('')}
        </div>`}</section></div>`;
    }

    function bonusesText(sets,counts){
      return `<div class="ta-set-list">${sets.map(([name,...tips],i)=>`<div>
        <strong>${name}　${counts[i]} 件</strong><p>${tips.map((tip,j)=>{
          const need=(sets===arms?[2,3,5]:[2,4])[j];
          return `<span class="${counts[i]>=need?'lit':''}">${need} 件 · ${tip}</span>`;
        }).join('')}</p></div>`).join('')}</div>`;
    }
    function armsView(m){
      const piece=s.forge[slot],set=piece.set,ready=set!==null;
      const {cost,rate,multiplier}=forgeQuote(piece),quality=ready?s.gear[set*5+slot]:0;
      const gradeName=quality===2?'太初':quality?'史诗':'未装备';
      const plus=piece.plus;
      return `<div class="ta-resources">${wallet('pillars','orders','ore','orbs','protection')}</div>
        <div class="ta-slots">${s.forge.map((p,i)=>button('arm:'+i,
          `${icon(weapons[i])}<span>${armSlots[i]}</span><b>${p.set===null?'空位':'+'+p.plus}</b>`,
          (slot===i?'picked ':'')+flame(p.plus))).join('')}</div>
        <div class="ta-columns ta-forge">
          <section class="ta-panel">
            ${headline('SUNKEN BELL','沉钟深渊柱',button('pillar',icon('bell')+'开深渊柱','prime',!(s.wallet.pillars||s.wallet.orders)))}
            <p class="ta-muted">优先使用通关次数，其次消耗 1 讨伐令。必得史诗武装，10% 为太初。</p>
            <div class="ta-armory">${arms.map(([name,...tips],i)=>{
              const q=s.gear[i*5+slot];
              return button('engrave:'+i,`${icon(weapons[slot])}<span><strong>${name}　${m.armCounts[i]}/5</strong>
                <small>${tips.map((tip,j)=>`<span class="${m.armCounts[i]>=[2,3,5][j]?'lit':''}">${[2,3,5][j]} · ${tip}</span>`).join('')}</small></span>
                <b>${!q?'未获得':(q===2?'太初':'史诗')+'<br>'+(set===i?'已装备':'铭刻继承')}</b>`,set===i?'picked':'',!q||set===i);
            }).join('')}</div>
            <p class="ta-muted">同部位铭刻完整继承强化、祝福与附魔。重复武装自动换为锻潮钢，太初自动取代同款史诗。</p>
          </section>
          <section class="ta-panel ta-smith">
            ${headline('FORGE','铁匠炉',`<b>独立 ×${fmt(multiplier)}</b>`)}
            <div class="ta-anvil ${flame(plus)}">${dial(ready?weapons[slot]:'bell')}<span>${ready?'+'+plus:'—'}</span></div>
            <div class="ta-between"><strong>${ready?arms[set][0]+' · ':''}${armSlots[slot]}</strong><b>${gradeName}</b></div>
            ${ready?`<p class="ta-muted">${describe(armStats(slot,quality))}</p>`:''}
            <div class="ta-between"><span>${plus===15?'满级神焰':'成功率 '+rate+'%'}</span><span>失败祝福 +${piece.bless}%</span></div>
            <div class="ta-meter"><i style="width:${plus===15?100:rate}%"></i></div>
            <label class="ta-check"><input type="checkbox" data-field="protect" ${guard?'checked':''} ${s.wallet.protection&&rate<100&&plus<15?'':'disabled'}> 使用保护券 · 失败返还锻潮钢，祝福翻倍</label>
            ${button('enhance',plus===15?'已达 +15':'强化至 +'+(plus+1)+'　·　'+cost+' 锻潮钢','prime wide',!ready||plus===15||s.wallet.ore<cost)}
            <p class="ta-muted">+10 前必成，失败不掉级、不碎装，祝福 +20%。</p>
            <div class="ta-enchant">${select('orb','宝珠附魔',statOptions,orb)}
              ${button('enchant','附魔 ×1','',!ready||!s.wallet.orbs||piece.orb===orb)}</div>
            <p class="ta-muted">当前附魔　${piece.orb?signed(piece.orb,subPower[keys.indexOf(piece.orb)]*1.5):'无'}</p>
          </section>
        </div>`;
    }
    function visibleRelics(){
      return s.relics.filter(r=>(filter.set===''||r.set===+filter.set)&&(filter.slot===''||r.slot===+filter.slot)&&
        (!filter.main||filter.main===r.main)&&(!filter.rank||filter.rank===grade(r).rank)&&
        (!filter.status||(filter.status==='free'?spare(s,r):filter.status==='locked'?r.locked:s.equipped.includes(r.id)))).reverse();
    }
    const trash=()=>visibleRelics().filter(r=>spare(s,r)&&['C','B'].includes(grade(r).rank));
    function relicDetail(r){
      if(!r)return `<section class="ta-panel ta-empty">${dial('crown')}<h3>尚未获得遗器</h3><p>战斗胜利或打开沉钟深渊柱可获得遗器。新部位会自动装配。</p>${button('tab:route','选择战斗','prime')}</section>`;
      const g=grade(r),v=values(r),wearing=s.equipped[r.slot]===r.id;
      return `<section class="ta-panel ta-relic-detail">
        <div class="ta-specimen">${dial(jewels[r.slot])}<div><small>${echoes[r.set][0]}　/　#${r.id}</small>
          <h3>${relicSlots[r.slot]}　+${level(r)}</h3><strong>${signed(r.main,v[r.main])}</strong></div>
          <div class="ta-grade" data-grade="${g.rank}">${g.rank}<small>评分 ${g.score}</small></div>
        </div>
        <div class="ta-between"><strong>副词条</strong><span>双暴分 ${g.cv}　·　重铸锁 ${locks.length}/2</span></div>
        <div class="ta-substats">${r.subs.map((k,i)=>button('sub:'+k,
          `<span>${icon(locks.includes(k)?'lock':'star')}${statsNames[k]} <small>${rollsAt(r,i)?'↑'+rollsAt(r,i):''}</small></span><b>+${fmt(v[k])}%</b>`,
          (locks.includes(k)?'picked ':'')+(lastJump===k?'ta-jump':''))).join('')}</div>
        <div class="ta-steps">${range(5).map(i=>`<span class="${i<r.rolls.length?'lit':''}">+${4*i+4}</span>`).join('')}</div>
        <div class="ta-pair">${button('lock',icon('lock')+(r.locked?'已锁定 · 解锁':'锁定遗器'))}
          ${button('equip',wearing?'已装备':'装备到'+relicSlots[r.slot],'',wearing)}
          ${button('reforge','双锁重铸 · 30','',r.locked||locks.length!==2||s.wallet.essence<30)}
          ${button('level',level(r)===20?'已达 +20':'强化 +4 · '+rollCost(r),'prime',level(r)===20||s.wallet.essence<rollCost(r))}</div>
        <p class="ta-muted">点选两条副词条，重铸保留其数值和跳点。强化、重铸消耗回响砂。</p>
        <details><summary>套装效果与评分</summary>${bonusesText(echoes,stats(s).echoCounts)}
          <p>双暴分 = 暴击率 ×2 + 暴击伤害，仅计副词条。评分按初始词条和每次跳点评分，双暴各 7、速度 5、攻击与充能 4、击破 3、生命 2，双暴齐备另加 5。26 / 36 / 46 / 56 分依次为 B / A / S / ACE。</p></details>
      </section>`;
    }
    function workshop(){
      return `<section class="ta-panel ta-workshop">
        ${headline('WORKSHOP','遗器合成台')}
        ${select('set','目标套装',options(echoes),choice.set)}
        <p>从背包选三件闲置遗器，合成为指定套装，部位和词条随机。</p>
        <div class="ta-feed">${range(3).map(i=>button('remove:'+i,feed[i]?'#'+feed[i]+' ×':'＋','',!feed[i])).join('')}</div>
        ${button('synthesize','三合一 · '+echoes[choice.set][0],'wide',feed.length!==3)}
        <h3>定向遗器模组</h3><div class="ta-pair">
        ${select('slot','部位',options(relicSlots),choice.slot)}${select('main','主词条',statOptions,choice.main)}
        ${[1,2].map(i=>select('sub'+i,'副词条 '+i,statOptions.filter(([k])=>k!==choice.main),choice['sub'+i])).join('')}</div>
        ${button('customize','定向生成 · 模组 ×1','prime wide',!s.wallet.modules||choice.sub1===choice.sub2||s.relics.length>=BAG)}
        <p class="ta-muted">使用上方目标套装，生成后自动锁定。${choice.sub1===choice.sub2?'请选择不同副词条。':'深渊每 3 层首通或星尘商店可获得模组。'}</p>
      </section>`;
    }
    function relicView(m){
      const list=visibleRelics(),waste=trash();
      const choices=(values)=>[['','全部'],...values];
      return `<div class="ta-resources">${wallet('essence','modules')}${button('craft',craft?'返回遗器详情':'遗器合成台',craft?'picked':'')}</div>
        <div class="ta-slots">${s.equipped.map((id,i)=>{
          const r=relicById(s,id);
          return button('relicSlot:'+i,`${icon(jewels[i])}<span>${relicSlots[i]}</span><b>${r?grade(r).rank+' +'+level(r):'空位'}</b>`,id&&selected===id?'picked':'');
        }).join('')}</div>
        <div class="ta-columns ta-relic-body">${craft?workshop():relicDetail(activeRelic())}
        <section class="ta-panel ta-inventory">
          ${headline('ECHOES','回响遗器',`<b>${s.relics.length} / ${BAG}</b>`)}
          <div class="ta-filters">${select('f-set','套装',choices(options(echoes)),filter.set)}${select('f-slot','部位',choices(options(relicSlots)),filter.slot)}
          ${select('f-main','主词条',choices(statOptions),filter.main)}${select('f-rank','评级',choices(['C','B','A','S','ACE'].map(k=>[k,k])),filter.rank)}
          ${select('f-status','状态',choices([['free','闲置'],['locked','锁定'],['wear','装备']]),filter.status)}</div>
          <div class="ta-bag">${list.map(r=>button('item:'+r.id,`${icon(jewels[r.slot])}<span><strong>${echoes[r.set][0]} · ${relicSlots[r.slot]} +${level(r)}</strong>
            <small>#${r.id}　${statsNames[r.main]}　${s.equipped.includes(r.id)?'装备中':r.locked?'已锁定':'闲置'}</small></span><b>${feed.includes(r.id)&&craft?'✓':grade(r).rank}</b>`,
            (craft?feed.includes(r.id):r.id===selected)?'picked':'',craft&&!spare(s,r))).join('')||'<p class="ta-muted">没有符合条件的遗器</p>'}</div>
          <div class="ta-between">${button('clear','重置筛选')}${button('salvage','一键狗粮 · '+waste.length+' 件','',!waste.length)}</div>
          <p class="ta-muted">仅分解当前筛选中未锁定、未装备的 C / B 级遗器。满仓掉落自动转为 20 回响砂。</p>
          <div class="ta-active-sets">${m.echoCounts.map((n,i)=>n?`<span class="${n>=2?'lit':''}">${echoes[i][0]} ×${n}</span>`:'').join('')}</div>
        </section></div>`;
    }

    function shopView(){
      const r=s.ranks[dustId];
      return `<div class="ta-columns"><section class="ta-panel">
        ${headline('STARDUST','星尘商店',wallet('dust'))}
        <p>满命重复光锥转为 60 余波星尘，满命重复插件转为 12 余波星尘。</p>
        ${['tickets','protection','modules'].map((key,i)=>`<div class="ta-goods">${icon(['ticket','crest','cup'][i])}
          <span><strong>${currencies[key]}</strong><small>持有 ${s.wallet[key]}　·　${['可跃迁一次','失败保护并积累双倍祝福','指定套装、部位与三条属性'][i]}</small></span>
          ${button('buy:'+key,icon('dust')+shop[key]+' 兑换','',s.wallet.dust<shop[key])}</div>`).join('')}
      </section><section class="ta-panel ta-shard">
        ${headline('FRAGMENTS','指定碎片')}${dial(coreMarks[dustId])}
        ${select('dustId','光锥或战术插件',options(cores),dustId)}
        <div class="ta-between"><b>${r===null?'尚未获得':r+' 阶'}</b><span>碎片 ${s.shards[dustId]} / 3</span></div>
        <p>集齐 3 枚自动解锁或提升一阶。可用碎片补齐未获得的光锥与插件。</p>
        ${button('buy:shard',icon('dust')+(dustId<6?12:4)+' 兑换碎片 ×1','prime wide',r===6||s.wallet.dust<(dustId<6?12:4))}
      </section></div>`;
    }
    function saveView(){
      return `<section class="ta-panel ta-save">${headline('LOCAL ARCHIVE','远征存档')}
        <p>每次结算或调整战备后自动保存在本机。复制下方 JSON 可备份全部战备、随机序列与跃迁保底。</p>
        <textarea aria-label="存档 JSON" spellcheck="false" maxlength="500000"></textarea>
        <div class="ta-pair">${button('export','复制 JSON')+button('import','校验并导入','prime')}</div>
        <p class="ta-muted">导入会替换本机远征进度，战斗中的属性在下一次出击时更新。</p></section>`;
    }
    function confirmation(){
      if(!confirm)return '';
      const items=confirm==='salvage'?trash():[];
      const message=confirm==='salvage'?'分解 '+items.length+' 件，获得 '+sum(items.map(salvageValue))+' 回响砂？':
        confirm==='synthesize'?'消耗 '+feed.map(id=>'#'+id).join('、')+' 合成'+echoes[choice.set][0]+'遗器？':'导入存档并覆盖本机远征进度？';
      return `<section class="ta-confirm" role="alertdialog" aria-label="确认操作"><div class="ta-panel"><h3>${message}</h3>
        <div class="ta-pair">${button('cancel','取消')+button('accept','确认','prime')}</div></div></section>`;
    }
    function tell(message,gold=false){
      notice=message;
      const out=$('.ta-feedback');
      if(!out)return;
      out.textContent=notice||store.warning||'战备自动保存　·　下一次出击生效';
      out.classList.toggle('reward',gold);
    }
    function render(reset=false){
      const active=document.activeElement,focusKey=active?.dataset.ta,field=active?.dataset.field;
      const top=reset?0:$('.ta-scroll')?.scrollTop,bag=reset?0:$('.ta-bag')?.scrollTop;
      const m=stats(s),view={route:routeView,draw:drawView,arms:armsView,relic:relicView,shop:shopView,save:saveView}[tab];
      dialog.innerHTML=`<div class="ta-shell" ${confirm?'inert':''}>
        <header class="ta-header"><div class="ta-title">${icon('compass')}<h2>深渊战备</h2></div><div class="ta-wallet">${wallet('crystals','tickets','dust')}</div>
        <button type="button" data-ta="close" class="ta-close" aria-label="关闭战备">${icon('close')}</button></header>
        <nav aria-label="战备分类">${tabData.map(([id,k,name])=>button('tab:'+id,icon(k)+name,tab===id?'picked':'')).join('')}</nav>
        <div class="ta-scroll">${view(m)}</div><footer class="ta-feedback" role="status"></footer></div>${confirmation()}`;
      if(tab==='save')$('textarea').value=importText??encode(s);
      if(top)$('.ta-scroll').scrollTop=top;
      if(bag&&$('.ta-bag'))$('.ta-bag').scrollTop=bag;
      tell(notice);
      const target=confirm?$('[data-ta="cancel"]'):focusKey?$('[data-ta="'+focusKey+'"]'):field?$('[data-field="'+field+'"]'):null;
      (target&&!target.disabled?target:$('nav .picked'))?.focus({preventScroll:true});
    }

    // Results are committed before the first frame. Skipping never re-rolls or re-awards.
    function reveal(results){
      const single=results.length===1;
      return `<div class="ta-reveal"><small>RESONANCE　/　${pad(results.length)}</small>
        <h2>共鸣跃迁</h2><div class="ta-cards ${single?'single':''}">
        ${results.map((h,i)=>`<div class="ta-card star-${h.stars}" style="--delay:${i*58}ms">
          <div class="ta-rarity">${'★'.repeat(h.stars)}</div>${dial(coreMarks[h.id])}
          <strong>${itemName(h.id)}</strong><span>${recordName(h)}</span>${h.reason?`<b>${h.reason}</b>`:''}</div>`).join('')}</div>
        ${button('dismiss','收入战备','prime')}</div>`;
    }
    function pillarReveal(drop){
      return `<div class="ta-reveal ta-drop ${drop.quality===2?'primordial':''}">
        <small>SUNKEN BELL　/　${drop.quality===2?'太初':'史诗'}</small>
        <div class="ta-drop-art"><div class="ta-column"></div><div class="ta-halo"></div>${dial(weapons[drop.slot])}</div>
        <h2>${arms[drop.set][0]} · ${armSlots[drop.slot]}</h2>
        <p>${drop.duplicate?'重复转化　':''}锻潮钢 +${drop.ore}　·　附魔宝珠 +1</p>
        <p>${drop.relic?echoes[drop.relic.set][0]+' · '+relicSlots[drop.relic.slot]+'　'+grade(drop.relic).rank+' 级':'满仓转化　回响砂 +20'}</p>
        ${button('dismiss','查看武装','prime')}</div>`;
    }
    function meteors(canvas,results){
      const g=canvas.getContext('2d'),start=performance.now();
      const peak=Math.max(...results.map(r=>r.stars));
      const hues={3:'#63ceff',4:'#c594ff',5:'#ffcf6c'};
      function paint(now){
        const t=Math.max(0,(now-start)/1700);
        if(t>=1){skip();return}
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
        g.clearRect(0,0,w,h);g.globalCompositeOperation='lighter';
        for(let i=0;i<160;i++){
          const x=(i*157.61)%w,y=(i*i*13.73)%h;
          g.fillStyle=i%3?'#acdbff61':'#fff7d980';
          const size=(.6+.5*Math.sin(t*4+i))*(i%5===0?2:1);
          g.fillRect(x,y,size,size);
        }
        const trails=[...results,{stars:peak}];
        trails.forEach(({stars},i)=>{
          const lead=i===results.length;
          const u=(t-(lead?.17:i*.027))*(lead?1.45:1.3);
          if(u<0||u>1.2)return;
          const x=w*(1.14-u*(lead?.76:.76+(i%4)*.12)),y=h*((lead?-.16:-.27+(i*7%11)*.065)+u*.88);
          g.save();g.translate(x,y);g.rotate(-.57);g.scale(lead?1.6:1,lead?1.6:1);
          const col=hues[stars],len=w*.51,tail=g.createLinearGradient(0,0,len,0);
          tail.addColorStop(0,'white');tail.addColorStop(.11,col);tail.addColorStop(1,col+'00');
          g.fillStyle=tail;g.beginPath();g.moveTo(0,-3);g.lineTo(len,0);g.lineTo(0,3);g.fill();
          const halo=g.createRadialGradient(0,0,0,0,0,48);
          halo.addColorStop(0,'#ffffff');halo.addColorStop(.18,col+'cf');halo.addColorStop(1,col+'00');
          g.fillStyle=halo;g.fillRect(-48,-48,96,96);
          g.fillStyle=col;for(let k=0;k<18;k++)g.fillRect(((k*43+t*260)%200),Math.sin(i+k*45)*k,2,1.5);
          g.restore();
        });
        frame=requestAnimationFrame(paint);
      }
      frame=requestAnimationFrame(paint);
    }
    function film(results,drop){
      lastFocus=document.activeElement;
      $('.ta-shell').inert=true;
      const layer=document.createElement('section');layer.className='ta-film';
      dialog.append(layer);
      animation={results,drop,layer,revealed:false};
      if(reduced()||drop){skip();return}
      layer.innerHTML=`<canvas aria-hidden="true"></canvas>${button('skip','跳过演出','ta-skip')}`;
      layer.querySelector('button').focus();tone(240,.75,'sine',.055,730);
      meteors(layer.querySelector('canvas'),results);
    }
    function skip(instant=false){
      if(!animation)return;
      cancelAnimationFrame(frame);
      const {results,layer,drop,revealed}=animation;
      if(revealed){
        animation=null;layer.remove();$('.ta-shell').inert=false;
        (lastFocus?.isConnected&&!lastFocus.disabled?lastFocus:$('nav .picked')).focus({preventScroll:true});
        return;
      }
      animation.revealed=true;
      layer.innerHTML=drop?pillarReveal(drop):reveal(results);
      if(instant||reduced())layer.classList.add('still');
      if(drop&&shake()&&!reduced())layer.classList.add('tremor');
      layer.querySelector('button').focus({preventScroll:true});
      tone(drop?1318:Math.max(...results.map(r=>r.stars))===5?1047:784,.49,'sine',.08,0,true);
      if(drop)tone(1976,.34,'sine',.035,0);
    }

    let importText=null;
    function action(op,value){
      const i=Number(value),r=activeRelic();
      let change=false,reset=false,result=null,loot=null,gold=false;
      notice='';
      if(op==='close'){end();return}
      if(op==='dismiss'||op==='skip'){skip(true);return}
      if(op==='launch'){
        end({mode,floor:mode==='abyss'?floor:0,native:native&&(mode==='harbor'||mode==='elite')});return;
      }
      if(op==='export'){
        const field=$('textarea');field.value=encode(s);field.select();
        let copied=false;
        try{copied=document.execCommand('copy')}catch{}
        tell(copied?'已复制存档 JSON':'已选中存档，按 Ctrl+C 复制');return;
      }
      if(op==='import'){
        const raw=$('textarea').value,valid=decode(raw);
        importText=encode(valid);confirm=op;
      }else if(op==='salvage'||op==='synthesize')confirm=op;
      else if(op==='accept'){
        const kind=confirm;confirm='';
        if(kind==='salvage'){
          const n=salvage(s,trash().map(t=>t.id));
          if(!activeRelic())setRelic(s.equipped.find(Boolean)||null);
          feed=feed.filter(id=>relicById(s,id));
          notice='分解完成，回响砂 +'+n;
        }else if(kind==='synthesize'){
          const item=synthesize(s,feed,choice.set);feed=[];setRelic(item.id);craft=false;reset=true;
          notice='合成成功 · '+echoes[item.set][0]+' · '+relicSlots[item.slot];
        }else if(kind==='import'){
          store.replace(importText);s=store.save;importText=null;
          setRelic(s.equipped.find(Boolean)||null);
          floor=Math.min(30,s.cleared+1);mode='abyss';feed=[];craft=false;guard=false;
          notice='已导入远征存档';reset=true;
        }
        change=true;
      }else if(op==='cancel'){confirm='';importText=null}
      else if(op==='tab'){tab=value;reset=true;importText=null}
      else if(op==='mode')mode=value;
      else if(op==='floor'){floor=i;mode='abyss'}
      else if(op==='pool'){pool=i;core=pool?pool-1:2;history=false}
      else if(op==='core')core=i;
      else if(op==='history')history=!history;
      else if(op==='draw'){result=draw(s,pool,i);change=true}
      else if(op==='arm')slot=i;
      else if(op==='pillar'){loot=pillar(s);slot=loot.slot;change=true;reset=true}
      else if(op==='engrave'){engrave(s,slot,i);change=true;notice='已铭刻继承 · 强化和附魔完整保留'}
      else if(op==='enhance'){
        const success=enhance(s,slot,guard&&s.wallet.protection>0);
        change=true;
        if(!s.wallet.protection)guard=false;
        const p=s.forge[slot];
        notice=success?'强化成功　+'+p.plus+'　·　部位独立增伤 '+bonus[p.plus]+'%':'强化未成 · 等级保留，失败祝福 +'+p.bless+'%';
        gold=success&&p.plus>=12;tone(success?880:196,.23,'triangle',.06,success?330:-60,gold);
      }else if(op==='enchant'){enchant(s,slot,orb);change=true;notice='附魔成功　'+signed(orb,subPower[keys.indexOf(orb)]*1.5)}
      else if(op==='relicSlot'){
        setRelic(s.equipped[i]||null);filter.slot=String(i);craft=false;reset=true;
      }else if(op==='craft'){craft=!craft;feed=[];reset=true}
      else if(op==='clear')Object.keys(filter).forEach(k=>filter[k]='');
      else if(op==='item'){
        if(craft){
          if(feed.includes(i))feed=feed.filter(id=>id!==i);
          else if(feed.length<3)feed.push(i);
          else notice='已选三件，请先移除一件';
        }else{setRelic(i);reset=dialog.clientWidth<740}
      }else if(op==='remove')feed.splice(i,1);
      else if(op==='lock'){r.locked=!r.locked;change=true;notice=r.locked?'已锁定':'已解锁'}
      else if(op==='equip'){equipRelic(s,r.id);change=true;notice='已装备 · '+relicSlots[r.slot]}
      else if(op==='level'){
        const k=levelRelic(s,selected);change=true;
        gold=k==='crit'||k==='cd';lastJump=gold?k:'';
        notice=(gold?'双暴跳点　':'强化跳点　')+'+'+level(r)+'　·　'+signed(k,subPower[keys.indexOf(k)])+'　·　'+grade(r).rank;
        tone(gold?1175:660,.26,'sine',.064,170,gold);
      }else if(op==='sub'){
        if(locks.includes(value))locks=locks.filter(k=>k!==value);
        else{if(locks.length===2)locks.shift();locks.push(value)}
      }else if(op==='reforge'){
        reforge(s,selected,locks);change=true;lastJump='';notice='重铸完成 · 已保留'+locks.map(k=>statsNames[k]).join('、')+'及其跳点';
      }else if(op==='customize'){
        const item=customize(s,{...choice,subs:[choice.sub1,choice.sub2]});
        setRelic(item.id);feed=[];craft=false;change=true;reset=true;gold=true;notice='定向生成成功，已自动锁定';
      }else if(op==='buy'){
        const upgraded=exchange(s,value,dustId);change=true;
        notice=upgraded?itemName(dustId)+' · '+upgraded.rank+' 阶':(value==='shard'?itemName(dustId)+'碎片':currencies[value])+' +1';
      }
      if(change)store.persist();
      render(reset);
      if(store.warning)notice=store.warning;
      tell(notice,gold);
      if(result||loot)film(result,loot);
    }
    dialog.addEventListener('click',event=>{
      const b=event.target.closest('[data-ta]');
      if(!b||b.disabled)return;
      try{action(...b.dataset.ta.split(':'))}
      catch(e){if(!confirm&&$('.ta-confirm'))render();tell(e.message)}
    });
    dialog.addEventListener('change',event=>{
      const el=event.target,k=el.dataset.field,v=el.value;
      if(!k)return;
      notice='';
      if(k==='protect')guard=el.checked;
      else if(k==='native')native=el.checked;
      else if(k==='orb')orb=v;
      else if(k==='dustId')dustId=+v;
      else if(k.startsWith('f-'))filter[k.slice(2)]=v;
      else if(Object.hasOwn(choice,k)){
        choice[k]=['slot','set'].includes(k)?+v:v;
        for(const field of ['sub1','sub2']){
          if(choice[field]===choice.main)choice[field]=keys.find(stat=>![choice.main,choice.sub1,choice.sub2].includes(stat));
        }
      }
      render();
    });
    dialog.addEventListener('cancel',event=>{event.preventDefault();escape()});
    render(true);dialog.showModal();$('nav .picked').focus({preventScroll:true});
    if(openPillar&&s.wallet.orders+s.wallet.pillars>0)action('pillar');
    return {escape,destroy(){ended=true;cancelAnimationFrame(frame);dialog.close();dialog.remove()}};
  }
  return {...api,drawer,modeNames};
})();
