'use strict';
// All combat advances at action boundaries. The camera and frame rate never affect the result.
window.TideOrder=(()=>{
  const kits={
    guard:{desc:'为全队提供 22 点护盾',label:'全队护盾',damage:75,cut:38,extra:0,interval:102},
    swift:{desc:'攻击后下次行动提前 30%',label:'行动提前',damage:102,cut:42,extra:0,interval:86},
    concert:{desc:'攻击全体，队友充能 14',label:'群攻充能',damage:74,cut:34,extra:38,interval:97},
    burst:{desc:'重击单体，对首领增伤',label:'单体强击',damage:124,cut:36,extra:0,interval:105},
    pierce:{desc:'大幅削韧，波及其他敌人',label:'破甲扩散',damage:89,cut:70,extra:21,interval:98}
  };
  const skill=h=>kits[h.cls]||kits.pierce;
  const live=u=>u.hp>0;
  const sort=(a,b)=>a.at-b.at||a.uid-b.uid;
  const fill=(a,n)=>{a.energy=Math.min(100,a.energy+Math.round(n*a.rate))};
  function setup(opts){
    const party=opts.heroes.map((hero,i)=>{
      const max=(hero.cls==='guard'?208:182)+(opts.blessHp||0);
      return {uid:i,slot:i,hero,ally:true,name:hero.name,hp:max,max,shield:opts.blessShield?20:0,
        energy:42+(opts.blessCharge||0),rate:opts.chargeMultiplier||1,interval:skill(hero).interval,at:10+i*16};
    });
    const s={party,enemies:[],wave:0,waves:opts.hard?2:1,sp:2+(opts.blessBlade||0),turns:0,breaks:0,kills:0,bursts:0,outcome:null};
    wave(s);
    return s;
  }
  function wave(s){
    ++s.wave;
    const last=s.wave===2;
    const foes=last?
      [['铁潮卫',0,207,72,101,37],['暮港裁决者',2,518,140,114,58],['巡夜鸢',1,175,56,87,31]]:
      [['巡夜鸢',1,162,48,91,28],['沉钟骑士',2,387,106,115,43],['铁潮卫',0,194,66,100,32]];
    s.enemies=foes.map(([name,kind,hp,armor,interval,power],i)=>({
      name,slot:i,uid:i+2,ally:false,kind,hp,max:hp,armor,cap:armor,interval,power,at:[55,85,72][i],
      target:i%2,charged:kind===2,broken:false,turns:0
    }));
    if(last){
      s.party.filter(live).forEach((h,i)=>{h.hp=Math.min(h.max,h.hp+58);h.at=10+i*16;fill(h,15)});
      s.sp=Math.min(5,s.sp+2);
    }
    s.target=1;
  }
  function queue(s){
    return s.party.concat(s.enemies).filter(live).sort(sort);
  }
  function intent(s,who){
    if(who.broken)return '失衡';
    if(who.charged)return who.kind===2?'全体重击':'重击';
    return '攻击 '+(s.party[who.target].hp?s.party[who.target]:s.party.find(live))?.name;
  }
  function select(s,slot){
    if(s.outcome||!s.enemies[slot]?.hp)return false;
    s.target=slot;
    return true;
  }
  function plan(s,cmd){
    const active=queue(s)[0];
    if(s.outcome||!active)return null;
    const target=s.enemies[s.target];
    if(!active.ally){
      if(cmd!=='enemy')return null;
      const multi=active.charged&&active.kind===2;
      const victims=multi?s.party.filter(live):[s.party[active.target].hp?s.party[active.target]:s.party.find(live)];
      const name=active.broken?'失衡反击':active.charged?(multi?'暮钟震荡':'裂潮重击'):['横扫','疾羽','钟锤'][active.kind];
      return {from:active,cmd,victims,target:victims[0],name,multi};
    }
    if(!target?.hp||!['q','e','r','1','2'].includes(cmd))return null;
    const burst=cmd==='r'||cmd==='1'||cmd==='2';
    const from=cmd==='1'||cmd==='2'?s.party[Number(cmd)-1]:active;
    if(!from.hp||burst&&from.energy<100||cmd==='e'&&s.sp<1)return null;
    const kit=skill(from.hero);
    const area=burst||cmd==='e'&&kit.extra;
    const victims=area?s.enemies.filter(live):[target];
    return {from,cmd,burst,kit,target,victims,name:burst?'终结技':cmd==='e'?from.hero.qName:'普攻'};
  }
  function forecast(a,v){
    const {from,cmd,burst,target,kit}=a;
    const main=target===v;
    const base=burst?(main?125:60):cmd==='q'?50:main?kit.damage:kit.extra;
    const cut=burst?(main?72:30):cmd==='q'?24:main?kit.cut:18;
    const amount=Math.round(base*(v.broken?1.45:1)*(v.kind===2&&from.hero.cls==='burst'?1.16:1));
    return {amount,cut,broke:cut>=v.armor&&!v.broken};
  }
  function hit(s,a){
    if(a.used||s.outcome)return [];
    a.used=true;
    const {from,cmd,burst}=a;
    const hits=[];
    if(from.ally){
      if(burst){
        ++s.bursts;from.energy=0;
        if(from.hero.cls==='guard')for(const p of s.party.filter(live))p.hp=Math.min(p.max,p.hp+32);
      }else{
        ++s.turns;from.at+=cmd==='e'&&from.hero.cls==='swift'?Math.round(from.interval*.7):from.interval;
        s.sp=Math.min(5,s.sp+(cmd==='q'?1:-1));fill(from,cmd==='q'?26:35);
        if(cmd==='e')for(const p of s.party.filter(live)){
          if(from.hero.cls==='guard')p.shield=Math.min(55,p.shield+22);
          if(from.hero.cls==='concert'&&from!==p)fill(p,14);
        }
      }
      for(const v of a.victims){
        const {amount,cut,broke}=forecast(a,v);
        v.hp=Math.max(0,v.hp-amount);
        v.armor=Math.max(0,v.armor-cut);
        if(broke){
          v.broken=true;v.charged=false;v.at+=Math.round(v.interval*.74);++s.breaks;
        }
        if(!v.hp)++s.kills;
        hits.push({unit:v,amount,broke});
      }
    }else{
      for(const v of a.victims){
        const amount=Math.round(from.power*(from.broken?.45:from.charged?(a.multi?1.12:1.56):1));
        const blocked=Math.min(v.shield,amount);
        v.shield-=blocked;v.hp=Math.max(0,v.hp-amount+blocked);fill(v,13);
        hits.push({unit:v,amount:amount-blocked,blocked});
      }
      from.at+=from.interval;
      from.target=1-from.target;
      ++from.turns;
      from.charged=!from.broken&&from.turns%3===(from.kind===2?0:2);
      if(from.broken){from.broken=false;from.armor=from.cap}
    }
    if(!s.enemies[s.target]?.hp)s.target=s.enemies.findIndex(live);
    return hits;
  }
  function advance(s){
    if(s.outcome)return 'end';
    const won=!s.enemies.some(live);
    if(won&&s.wave<s.waves){wave(s);return 'wave'}
    if(!won&&s.party.some(live))return 'turn';
    const health=s.party.reduce((n,p)=>n+p.hp,0);
    const score=s.kills*145+s.breaks*32+(won?350+health+Math.max(0,s.waves*200-s.turns*15):0);
    s.outcome={won,score,summary:'第 '+s.wave+' / '+s.waves+' 波　·　行动 '+s.turns+' 次　·　击破 '+s.breaks+' 次　·　终结技 '+s.bursts+' 次'};
    return 'end';
  }
  return {setup,queue,plan,select,hit,advance,skill,intent,forecast};
})();
