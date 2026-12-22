'use strict';
// Only the host rolls, settles and saves. The renderer replays a receipt.
const harbor=require('./harbor.cjs');
const patrol=require('./patrol.cjs');
const W=5,H=4;
const chance=.20, materials=3, supplyCost=8;
const gradeOK=n=>Number.isSafeInteger(n)&&n>=0;
const eligible=(p,i)=>p.items.filter(j=>!worn(p,j)&&j.id!==i.id&&j.plus===i.plus);
const peak=p=>p.items.reduce((v,i)=>Math.max(i.plus,v),p.peak||0);

const gear=[
  ['潮锋','00 10 20','攻击','每 2.6 秒追加斩击，邻接棱晶提高斩击伤害'],
  ['翼盾','00 10 01','防御','每面翼盾还会增加 22 点生命'],
  ['棱晶','00','暴击','每邻接一把潮锋，额外增加 5% 暴击'],
  ['息铃','00 01','回复','每 3 秒治疗，邻接翼盾再多回 8 点'],
  ['迅弩','00 10 11 21','攻速','每 1.8 秒追加一箭，邻接棱晶增强'],
  ['螺甲','00 10 01 11','生命','每次受击反弹伤害，邻接息铃增强'],
  ['星锚','00 10','暴伤','每邻接一件武器，额外增加 4 点攻击'],
  ['雷冠','00 10 20 11','雷击','每 3.6 秒落雷，每个相邻的不同装备都能增伤'],
];
const sets=[['灼浪','攻击 +15%','斩击与弩箭 +50%'],['月湾','生命 +20%','减伤 20%'],['极光','暴击 +12%','攻速 +30%']];
const grades=['精良','稀有','神器','史诗'];
const stats=['攻击','防御','生命','暴击','攻速','暴伤'];
const waves=['礁石哨卫','潮汐猎手','雾港骑士','熔岩母核','碎星巨像','潜渊之眼','霜棘守卫','黑曜鲸骨','极夜先锋','裂海巨兽','无光之心','深潮君主'];
const kinds=['巡刃','守卫','星术','游侠'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const count=x=>int(x,0,1e9);
const cells=(type,r)=>{
  let form=gear[type][1].split(' ').map(s=>[+s[0],+s[1]]);
  for(let i=0;i<r;i++){
    const high=Math.max(...form.map(([x,y])=>y));
    form=form.map(([x,y])=>[high-y,x]);
  }
  return form;
};
const placed=i=>i.x>=0;
// Existing saves used a grid. Until the first equipment change, take the best
// equipped piece of each kind. Never discard another copy or auto-consume it.
function outfit(p){
  if(p.outfit)return p.outfit;
  return gear.map((_,t)=>p.items.filter(i=>placed(i)&&i.t===t)
    .sort((a,b)=>b.plus-a.plus||b.q-a.q||a.id-b.id)[0]?.id||0);
}
const worn=(p,i)=>outfit(p)[i.t]===i.id;
const effects=['每 2.6 秒追加斩击','生命额外增加 22','提升暴击率','每 3 秒恢复生命','每 1.8 秒追加弩箭',
 '每次受击时反弹伤害','提高暴击伤害','每 3.6 秒落雷'];
const coords=i=>cells(i.t,i.r).map(([x,y])=>[x+i.x,y+i.y]);
function fits(p,item){
  const taken=new Set();
  for(const i of p.items)if(i.id!==item.id&&placed(i))for(const [x,y] of coords(i))taken.add(y*W+x);
  return coords(item).every(([x,y])=>int(x,0,W-1)&&int(y,0,H-1)&&!taken.has(y*W+x));
}
function firstFit(p,i){
  for(let a=0;a<4;a++)for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const v={...i,x,y,r:(i.r+a)%4};
    if(fits(p,v))return v;
  }
}
function start(){
  // id, silhouette, family, quality, affix, origin and orientation
  const items=[[0,0,1,0,0,0,0],[1,1,0,2,3,1,0],[2,0,0,3,2,1,0],[3,1,0,1,-1,-1,0],[4,2,1,4,-1,-1,0],
    [6,0,0,4,-1,-1,0],[5,1,0,2,-1,-1,0],[2,2,0,1,-1,-1,0]]
    .map(([t,s,q,m,x,y,r],n)=>({id:n+1,t,s,q,m,x,y,r,plus:0}));
  return {items,serial:items.length,peak:0,dust:36,train:[0,0,0],cleared:0,best:0,record:0,pity:0,rev:0};
}
function read(saved,id){
  const p=own(saved.tidepacks,id)?saved.tidepacks[id]:start();
  if(!p||!Array.isArray(p.items)||(p.peak!==undefined&&!gradeOK(p.peak))||!Array.isArray(p.train)||p.train.length!==3||
    !p.train.every(n=>int(n,0,30))||!int(p.cleared,0,waves.length)||![p.serial,p.dust,p.best,p.record,p.pity,p.rev].every(count)||
    p.items.some(i=>!i||!int(i.id,1,p.serial)||!int(i.t,0,7)||!int(i.s,0,2)||!int(i.q,0,3)||!int(i.m,0,5)||
    !gradeOK(i.plus)||!int(i.r,0,3)||!((i.x===-1&&i.y===-1)||(int(i.x,0,W-1)&&int(i.y,0,H-1))))||
    (p.offers!==undefined&&(!Array.isArray(p.offers)||p.offers.length!==3||
      p.offers.some(i=>!i||(i.plus!==undefined&&!gradeOK(i.plus))||!int(i.t,0,7)||!int(i.q,0,3)||!int(i.s,0,2)||!int(i.m,0,5))))||
    new Set(p.items.map(i=>i.id)).size!==p.items.length||p.items.some(i=>placed(i)&&!fits(p,i)))throw Error('Invalid loadout');
  if(p.harbor!==undefined&&!int(p.harbor,0,harbor.maxDepth))throw Error('Invalid harbor depth');
  if(p.patrol!==undefined&&!patrol.valid(p.patrol))throw Error('Invalid patrol progress');
  if(p.outfit!==undefined&&(!Array.isArray(p.outfit)||p.outfit.length!==gear.length||
    !p.outfit.every((id,t)=>id===0||p.items.some(i=>i.id===id&&i.t===t))))throw Error('Invalid expedition slots');
  return p;
}
function neighbors(p,i){
  if(!placed(i))return [];
  const a=coords(i);
  return p.items.filter(j=>placed(j)&&i.id!==j.id&&coords(j).some(([x,y])=>a.some(([u,v])=>Math.abs(x-u)+Math.abs(y-v)===1)));
}
const magnitude=i=>Math.round([11,6,8,14,15,72,32,28][i.t]*(1+i.q*.36+i.plus*.21));
const affix=i=>[2,1,11,2,3,6][i.m]*(i.q+1+Math.floor(i.plus/4));
const salvage=i=>6+5*i.q+3*i.plus;
const price=n=>1+Math.floor(n/5);
function build(p,id,fixed=false){
  let h=0;for(const ch of id)h=(h*31+ch.codePointAt(0))>>>0;
  const k=h%4;
  const a=[26+(h%5)+p.train[1]*3,7+((h>>>3)%4)+p.train[2]*2,238+h%24+p.train[0]*18,8,100,155];
  a[[0,2,3,4][k]]+=[5,45,10,14][k];
  const set=[0,0,0];
  let heal=0,blade=0,bolt=0,thorn=0,storm=0;
  const slots=fixed?outfit(p):null;
  for(const i of p.items.filter(item=>fixed?slots[item.t]===item.id:placed(item))){
    const adjacent=fixed?[]:neighbors(p,i), n=(...ts)=>adjacent.filter(j=>ts.includes(j.t)).length;
    const v=magnitude(i);
    set[i.s]++;a[i.m]+=affix(i);
    switch(i.t){
      case 0:a[0]+=v;blade+=v*2+12*n(2);break;
      case 1:a[1]+=v;a[2]+=22;break;
      case 2:a[3]+=v+5*n(0);break;
      case 3:heal+=v+8*n(1);break;
      case 4:a[4]+=v;bolt+=v+10*n(2);break;
      case 5:a[2]+=v;thorn+=Math.round(v/7)+6*n(3);break;
      case 6:a[5]+=v;a[0]+=4*n(0,4);break;
      case 7:storm+=v+adjacent.length*10;break;
    }
  }
  if(set[0]>=2)a[0]=Math.round(a[0]*1.15);
  if(set[0]>=4){blade=Math.round(blade*1.5);bolt=Math.round(bolt*1.5);}
  if(set[1]>=2)a[2]=Math.round(a[2]*1.2);
  if(set[2]>=2)a[3]+=12;
  if(set[2]>=4)a[4]+=30;
  a[3]=Math.min(95,a[3]);
  return {a,set,k,heal,blade,bolt,thorn,storm};
}
function enemy(n){
  const boss=n%4===0;
  return {name:waves[(n-1)%waves.length],hp:Math.round((156+54*n+6*n*n)*(boss?1.22:1)),
    atk:Math.round(17+4.25*n+n*n*.28),def:2+n*2,boss};
}
// Discrete-event simulation. The timing score uses fixed crit rolls for fair comparisons.
function battle(p,id,mode,floor,rng,fixed=false){
  const b=build(p,id,fixed),[atk,def,max,crit,speed,mult]=b.a;
  const trial=mode===0,endless=mode===1,dummy=mode===2;
  const ticks=dummy?200:endless?1800:400;
  const log=[];let total=0,hp=max,hits=0,kills=0,damageIn=0,healing=0,time=0;
  const foe=()=>dummy?{hp:1e8,atk:0,def:12,name:'回声标靶'}:enemy(trial?floor:kills+1);
  let mob=foe(),life=mob.hp,nextHit=11,swings=0;
  const spawn=()=>log.push({time,name:mob.name,max:mob.hp,hp,life,wave:kills+1});
  spawn();
  let mark=0;
  function strike(value,kind,canCrit=true){
    if(value<=0||life<=0)return;
    // Low discrepancy sequence keeps test scores deterministic and monotone in crit chance.
    const critical=canCrit&&(dummy?((mark++*37+43)%100)/100:rng())<crit/100;
    const dealt=Math.max(1,Math.round(value*(critical?mult/100:1)*80/(80+mob.def)));
    life=Math.max(0,life-dealt);total+=dealt;hits++;
    log.push({time,hp,life,dealt,kind,critical,total});
  }
  let charge=920;
  for(time=1;time<=ticks;time++){
    charge+=speed;
    if(charge>=1000){charge-=1000;strike(atk,'普攻');}
    if(time%26===0)strike(b.blade,'斩击');
    if(time%18===0)strike(b.bolt,'连弩');
    if(time%36===0)strike(b.storm,'落雷');
    if(time%30===0&&b.heal&&hp<max){
      const restore=Math.min(max-hp,b.heal);hp+=restore;healing+=restore;
      log.push({time,hp,life,restore});
    }
    if(life>0&&!dummy&&time>=nextHit){
      const heavy=mob.boss&&++swings%3===0;
      const taken=Math.max(1,Math.round(mob.atk*(heavy?1.45:1)*36/(36+def)*(b.set[1]>=4?.8:1)));
      hp=Math.max(0,hp-taken);damageIn+=taken;nextHit=time+12;
      log.push({time,hp,life,taken,heavy});
      if(!hp)break;
      strike(b.thorn,'反伤',false);
    }
    if(life<=0){
      kills++;
      if(!endless)break;
      mob=foe();life=mob.hp;nextHit=time+12;swings=0;spawn();
    }
  }
  const won=dummy||kills>0;
  const duration=Math.min(ticks,time);
  return {mode,floor,won,kills,log,total,hits,damageIn,healing,max,hp,duration};
}
// One quality roll, pity counter and enhancement ceiling across both expedition paths.
function offer(p,floor,first,it,rng,focus) {
  const pick=n=>Math.floor(rng()*n);
  const roll=rng()+floor*.021;
  const q=p.pity>=9||roll>.993?3:roll>.78?2:roll>.43||first?1:0;
  p.pity=q===3?0:p.pity+1;
  const pool=gear.map((_,n)=>n);
  p.offers=[p.peak,it?.plus||0,0].map((plus,i)=>{
    const pos=i===0&&focus!==undefined?focus:pick(pool.length);
    return {t:pool.splice(pos,1)[0],q,s:pick(3),m:pick(6),plus};
  });
}
function patrolBuild(p,id){return {...build(p,id,true),peak:peak(p)};}
// Both inventories use the same material check and one independent roll on the host.
function attempt(target,options,ids,rng){
  if(!Array.isArray(ids)||ids.length!==materials||new Set(ids).size!==materials)
    return {error:'请选择三件不同的同阶装备'};
  if(!ids.every(n=>options.some(i=>i.id===n)))
    return {error:'只能使用仓库中与主装备强化等级相同的其他装备'};
  return {success:rng()<chance,level:target.plus,target:{...target},consumed:ids.slice()};
}
function change(current,id,stock,cmd,rng=Math.random,now=Date.now()){
  const p={...current,peak:peak(current),train:current.train.slice(),items:current.items.map(i=>({...i}))};
  const error=message=>({error:message});
  if(!cmd||cmd.rev!==p.rev)return error('背包已变化，请重新操作');
  const {op,index}=cmd;
  const it=p.items.find(i=>i.id===index);
  let receipt=null,message='',drop=null,forge=null;
  if(op==='patrol'){
    if(!p.patrol)p.patrol=patrol.fresh(Math.floor(rng()*0x100000000));
    if(!Number.isSafeInteger(cmd.at)||cmd.at<0||cmd.at>now+2000)return error('请检查系统时间');
    const run=patrol.replay(patrolBuild(p,id),p.patrol,cmd.tape,cmd.dest,Math.min(cmd.at,now));
    if(!run)return error('巡潮记录无法复核，请重新进入');
    p.patrol=run.p;p.patrol.saved=now;
    p.dust+=run.dust;
    const bag=p.patrol;
    if(cmd.forgeId!==undefined){
      const target=patrol.find(bag,cmd.forgeId);
      if(!target)return error('找不到主武器');
      forge=attempt(target,patrol.eligible(bag,target),cmd.materials,rng);
      if(forge.error)return forge;
      patrol.forged(bag,forge);
      if(forge.success)p.peak=Math.max(p.peak,forge.level+1);
    }else if(cmd.supply===true){
      if(p.dust<supplyCost||bag.bag.length>=patrol.maxBag)return error('晶砂不足或武器库已满');
      p.dust-=supplyCost;
      patrol.weapon(bag,patrol.roll(bag,patrol.arms.length),patrol.roll(bag,4),0);
    }else if(cmd.recycle!==undefined){
      const old=patrol.find(bag,cmd.recycle);
      if(!old||bag.kit.includes(old.id))return error('只能分解备用武器');
      bag.bag=bag.bag.filter(w=>w!==old);p.dust+=2+3*old.q+old.plus;
    }
    receipt={mode:4,won:run.end==='clear',dust:run.dust};
  }else if(op==='harbor'){
    if(p.offers)return error('请先选择上次试炼的奖励');
    const {depth,focus,tape}=cmd;
    if(!int(depth,1,Math.min((p.harbor||0)+1,harbor.maxDepth))||!int(focus,0,7))
      return error('未解锁该难度或部位无效');
    const run=harbor.replay(build(p,id,true),depth,tape);
    if(!run||run.phase!=='won')return error('本局复核未通过，未改动存档');
    const first=depth>(p.harbor||0);
    const dust=10+depth*2+(first?10:0);
    p.harbor=Math.max(depth,p.harbor||0);
    p.dust+=dust;
    offer(p,Math.min(12,depth+2),first,it,rng,focus);
    receipt={mode:3,won:true,dust,first,depth,tick:run.tick,score:run.score,hp:run.hero.hp};
  }else if(op==='fight'){
    const {mode,floor}=cmd;
    if(!int(mode,0,2)||!int(floor,1,Math.min(waves.length,p.cleared+1)))return error('尚未解锁此关');
    if(p.offers)return error('请先选择上次试炼的奖励');
    receipt=battle(p,id,mode,floor,rng,true);
    const {kills,won,total}=receipt;
    let dust=0;
    if(mode===0&&won){
      const first=p.cleared<floor;
      p.cleared=Math.max(p.cleared,floor);
      dust=5+floor+(first?6:0);
      offer(p,floor,first,it,rng);
    }else if(mode===1){
      receipt.last=p.best;p.best=Math.max(p.best,kills);
      dust=kills*3+(p.best-receipt.last)*4;
    }else if(mode===2){
      receipt.last=p.record;p.record=Math.max(p.record,total);
    }
    receipt.dust=dust;
    p.dust+=dust;
  }else if(op==='take'){
    if(!p.offers||!int(index,0,2))return error('奖励不存在');
    drop={plus:0,...p.offers[index],id:++p.serial,x:-1,y:-1,r:0};
    p.items.push(drop);
    delete p.offers;
    message=sets[drop.s][0]+' · '+gear[drop.t][0]+' 已入库';
  }else if(op==='supply'){
    if(p.dust<supplyCost)return error('晶砂不足，挑战逐层试炼或守潮可获取');
    p.dust-=supplyCost;
    const pick=n=>Math.floor(rng()*n);
    const spare={id:++p.serial,t:pick(8),s:pick(3),m:pick(6),q:0,x:-1,y:-1,plus:0,r:0};
    p.items.push(spare);
    message=gear[spare.t][0]+' +0 已入库';
  }else if(op==='train'){
    if(!int(index,0,2)||p.train[index]>=30)return error('已达培养上限');
    const need=price(p.train[index]);
    if(stock[index]<need)return error('库存不足，去菜圃收获对应作物');
    stock[index]-=need;p.train[index]++;
    message=['生命 +18','攻击 +3','防御 +2'][index];
  }else if(!it)return error('找不到这件装备');
  else if(op==='wear'||op==='remove'){
    p.outfit=outfit(p).slice();
    if(op==='remove'&&!worn(p,it))return error('尚未穿戴此装备');
    p.outfit[it.t]=op==='wear'?it.id:0;
  }else if(op==='place'){
    const next={...it,x:cmd.x,y:cmd.y,r:cmd.r};
    if(!int(next.r,0,3)||!int(next.x,0,W-1)||!int(next.y,0,H-1)||!fits(p,next))return error('格子被占用或超出边界');
    Object.assign(it,next);
  }else if(op==='store'){it.x=it.y=-1;}
  else if(op==='spin'&&!placed(it)){it.r=(it.r+1)%4;}
  else if(op==='up'){
    forge=attempt(it,eligible(p,it),cmd.materials,rng);
    if(forge.error)return forge;
    const {success,consumed:ids,level}=forge;
    p.outfit=outfit(p).map(id=>id===it.id&&!success?0:id);
    p.items=p.items.filter(i=>!ids.includes(i.id)&&(success||i.id!==it.id));
    if(success){
      it.plus=level+1;
      p.peak=Math.max(p.peak,it.plus);
    }
  }else if(op==='break'){
    if(worn(p,it))return error('先将装备放回仓库');
    const n=salvage(it);p.dust+=n;
    p.items=p.items.filter(i=>i.id!==index);message='分解获得 '+n+' 晶砂';
  }else return error('未知操作');
  p.rev++;
  read({tidepacks:{[id]:p}},id);
  return {p,receipt,drop,message,forge};
}
module.exports={W,H,chance,materials,supplyCost,eligible,peak,gear,sets,grades,stats,waves,kinds,placed,coords,cells,fits,firstFit,read,neighbors,outfit,worn,effects,
  magnitude,affix,salvage,price,build,patrolBuild,enemy,battle,change};
