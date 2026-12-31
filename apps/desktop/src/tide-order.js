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
  const shield=(p,n)=>{p.shield=Math.min(180,p.shield+n)};
  const points=(s,n)=>{s.sp=Math.max(0,Math.min(5,s.sp+n))};
  const affixes=['坚壁','疾行','狂潮','汲取'];
  const affixTips=['韧性提高 20%','行动间隔缩短 12%','攻击提高 15%','回复实际伤害的 30%'];
  function expedition(floor,wave=1,endless=false){
    floor=endless?30:Number.isInteger(floor)?Math.max(1,Math.min(30,floor)):1;
    const waves=endless?null:floor<11?2:3;
    wave=Number.isSafeInteger(wave)?Math.max(1,Math.min(waves??Number.MAX_SAFE_INTEGER,wave)):1;
    const depth=endless?30+Math.min(150,wave-1):floor;
    const index=(floor-1+(wave-1)%4)%4;
    return {affix:affixes[index],tip:affixTips[index],waves,
      hp:(.84+.066*depth+.012*depth*depth)*(endless?1.18:1+.09*(wave-1)),
      armor:(.82+.085*depth)*(index===0?1.2:1),power:(.82+.059*depth)*(index===2?1.15:1),
      interval:Math.max(.58,1-.007*depth)*(index===1?.88:1)};
  }
  function setup(opts){
    const floor=opts.endless?30:Number.isInteger(opts.floor)&&opts.floor>0&&opts.floor<=30?opts.floor:0;
    const growth=opts.growth&&window.TideAbyss?.validate(opts.growth);
    const mods=growth&&window.TideAbyss.stats(growth);
    const party=opts.heroes.map((hero,i)=>{
      const max=(hero.cls==='guard'?208:182)+(opts.blessHp||0);
      return {uid:i,slot:i,hero,ally:true,name:hero.name,hp:max,max,shield:opts.blessShield?20:0,
        energy:42+(opts.blessCharge||0),rate:opts.chargeMultiplier||1,interval:skill(hero).interval,at:10+i*16};
    });
    const s={party,enemies:[],wave:0,waves:opts.hard?2:1,sp:2+(opts.blessBlade||0),turns:0,breaks:0,kills:0,bursts:0,outcome:null};
    if(floor){
      s.floor=floor;s.endless=!!opts.endless;s.waves=expedition(floor,1,s.endless).waves;
      s.clearedWaves=0;
    }
    if(mods?.active){
      s.mods=mods;s.seed=growth.seed;
      points(s,mods.startSP);
      for(const p of party){
        p.hp=p.max=Math.round(p.max*(1+mods.hp/100));
        p.interval=Math.max(30,Math.round(p.interval/(1+mods.speed/100)));
        p.rate*=1+mods.charge/100;
        p.energy=Math.min(100,p.energy+mods.startEnergy);
        shield(p,mods.startShield);
      }
    }
    wave(s);
    return s;
  }
  function wave(s){
    ++s.wave;
    const last=s.wave>1;
    const foes=last?
      [['铁潮卫',0,207,72,101,37],['暮港裁决者',2,518,140,114,58],['巡夜鸢',1,175,56,87,31]]:
      [['巡夜鸢',1,162,48,91,28],['沉钟骑士',2,387,106,115,43],['铁潮卫',0,194,66,100,32]];
    s.enemies=foes.map(([name,kind,hp,armor,interval,power],i)=>({
      name,slot:i,uid:i+2,ally:false,kind,hp,max:hp,armor,cap:armor,interval,power,at:[55,85,72][i],
      target:i%2,charged:kind===2,broken:false,turns:0
    }));
    if(s.floor){
      const f=expedition(s.floor,s.wave,s.endless);
      s.affix=f.affix;s.tip=f.tip;
      for(const v of s.enemies){
        v.max=v.hp=Math.round(v.max*f.hp);
        v.cap=v.armor=Math.round(v.cap*f.armor);
        v.power=Math.round(v.power*f.power);
        v.interval=Math.round(v.interval*f.interval);
        v.at=Math.round(v.at*f.interval);
        if(v.kind===2)v.name=['沉钟骑士','暮港裁决者','深渊司钟者'][(s.wave-1)%3];
      }
    }
    if(s.mods)s.quick=!!s.mods.quick;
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
    const a={from,cmd,burst,kit,target,victims,name:burst?'终结技':cmd==='e'?from.hero.qName:'普攻'};
    if(s.mods){
      // Hover, targeting and cancelled plans only sample a copy. Commit once at contact.
      const stream={seed:s.seed},roll=()=>window.TideAbyss.random(stream)*100;
      a.mods=s.mods;
      a.free=roll()<s.mods.free&&cmd==='e';
      a.crit=s.enemies.map(()=>roll()<s.mods.crit);
      a.nextSeed=stream.seed;
    }
    return a;
  }
  function forecast(a,v){
    const {from,cmd,burst,target,kit}=a;
    const main=target===v;
    const base=burst?(main?125:60):cmd==='q'?50:main?kit.damage:kit.extra;
    const cut=burst?(main?72:30):cmd==='q'?24:main?kit.cut:18;
    const amount=Math.round(base*(v.broken?1.45:1)*(v.kind===2&&from.hero.cls==='burst'?1.16:1));
    if(a.mods){
      const m=a.mods,crit=a.crit[v.slot],boss=v.kind===2;
      const armor=Math.round(cut*(1+m.break/100)),broke=armor>=v.armor&&!v.broken;
      const scale=(1+m.atk/100)*m.multiplier*(crit?1+m.cd/100:1)*(boss?1+m.boss/100:1);
      const bonus=1+(burst?m.burst:cmd==='e'?m.skill:0)/100;
      const vulnerable=1+(v.fragile||0)/100;
      const follow=broke?Math.round(m.follow*scale*1.45*vulnerable):0;
      return {amount:Math.round(amount*scale*bonus*vulnerable)+follow,cut:armor,broke,crit,follow};
    }
    return {amount,cut,broke:cut>=v.armor&&!v.broken};
  }
  function hit(s,a){
    if(a.used||s.outcome)return [];
    a.used=true;
    const {from,cmd,burst}=a;
    const hits=[],m=s.mods;
    if(from.ally){
      if(m)s.seed=a.nextSeed;
      if(burst){
        ++s.bursts;from.energy=0;
        if(from.hero.cls==='guard')for(const p of s.party.filter(live))p.hp=Math.min(p.max,p.hp+32);
        if(m){
          points(s,m.burstSP);
          for(const p of s.party.filter(live)){shield(p,m.burstShield);fill(p,m.teamCharge)}
        }
      }else{
        ++s.turns;
        const interval=cmd==='e'&&from.hero.cls==='swift'?Math.round(from.interval*.7):from.interval;
        if(m&&cmd==='e'){
          from.at+=Math.max(10,Math.round(interval*(1-(m.advance+(s.quick?25:0))/100)));
          s.quick=false;
        }else from.at+=interval;
        points(s,cmd==='q'?1+(m?.basicSP||0):a.free?0:-1);
        fill(from,cmd==='q'?26:35+(m?.skillCharge||0));
        if(cmd==='e')for(const p of s.party.filter(live)){
          if(from.hero.cls==='guard')p.shield=Math.min(m?180:55,p.shield+22);
          if(from.hero.cls==='concert'&&from!==p)fill(p,14);
        }
      }
      for(const v of a.victims){
        const {amount,cut,broke,crit,follow}=forecast(a,v);
        v.hp=Math.max(0,v.hp-amount);
        v.armor=Math.max(0,v.armor-cut);
        if(broke){
          v.broken=true;v.charged=false;v.at+=Math.round(v.interval*.74);++s.breaks;
          if(m){
            points(s,m.breakSP);
            if(v.kind===2){
              v.at+=Math.round(v.interval*m.delay/100);
              v.fragile=Math.min(60,(v.fragile||0)+m.fragile);
            }
          }
        }
        if(!v.hp)++s.kills;
        hits.push(m?{unit:v,amount,broke,crit,follow}:{unit:v,amount,broke});
      }
      if(m&&!burst&&hits.some(h=>h.crit))fill(from,m.critEnergy);
    }else{
      let drained=0;
      for(const v of a.victims){
        const amount=Math.round(from.power*(from.broken?.45:from.charged?(a.multi?1.12:1.56):1));
        const blocked=Math.min(v.shield,amount);
        drained+=Math.min(v.hp,amount-blocked);
        v.shield-=blocked;v.hp=Math.max(0,v.hp-amount+blocked);fill(v,13);
        hits.push({unit:v,amount:amount-blocked,blocked});
        if(m&&blocked)fill(v,m.guardEnergy);
      }
      if(s.affix==='汲取')from.hp=Math.min(from.max,from.hp+Math.round(drained*.3));
      if(m?.counter&&hits.some(h=>h.blocked)){
        a.counter=Math.round(m.counter*(1+m.atk/100)*m.multiplier);
        from.hp=Math.max(0,from.hp-a.counter);
        if(!from.hp)++s.kills;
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
  function advance(s,withdraw=false){
    if(s.outcome)return 'end';
    const alive=s.party.some(live);
    const retire=s.endless&&withdraw&&s.clearedWaves>0&&alive;
    // A lethal counter on a team wipe must not clear the rest of a multi-wave floor.
    const won=alive&&(!!retire||!s.enemies.some(live));
    if(won&&!retire&&s.floor)s.clearedWaves=s.wave;
    if(won&&!retire&&(s.endless||s.wave<s.waves)){wave(s);return 'wave'}
    if(!won&&alive)return 'turn';
    const health=s.party.reduce((n,p)=>n+p.hp,0);
    const score=s.kills*145+s.breaks*32+(won?350+health+Math.max(0,(s.waves||s.clearedWaves)*200-s.turns*15):0);
    const description=s.endless?'无尽潮汐 · 已清 '+s.clearedWaves+' 波':'第 '+s.wave+' / '+s.waves+' 波';
    s.outcome={won,score,summary:description+'　·　行动 '+s.turns+' 次　·　击破 '+s.breaks+' 次　·　终结技 '+s.bursts+' 次'};
    return 'end';
  }
  return {setup,queue,plan,select,hit,advance,skill,intent,forecast,expedition};
})();
