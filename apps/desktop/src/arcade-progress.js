'use strict';
(function(root){
  const goals={
    tavern:{title:'酒馆印记',target:2,points:{seat:1,win:2},hint:'完成一席得 1 枚，赢得一席得 2 枚。单席小酌与三席连宴均计。'},
    drill:{title:'勘探印记',target:5,points:{depth:1,seam:1},hint:'每次飞行抵达 10%、25%、50%、75% 和星核各记一次。一次采到 3 颗蓝晶再记一次。'},
    mint:{title:'工厂印记',target:5,points:{merge:1,stamp:1},hint:'手动合成一次得 1 枚。完成冲压挑战，每命中 8 枚硬币再得 1 枚。'},
    blackice:{title:'手动完局',target:5,points:{hand:1},hint:'手动完成 5 手，输赢都算。弃牌与托管不计。'},
    pachinko:{title:'投珠积分',target:120,points:{drop:1,skill:12,assist:18},hint:'手动投珠每次 1 分，释放技能 12 分，拍台后两秒内穿洞 18 分。'},
    overdrive:{title:'战斗积分',target:5,points:{kill:1,head:2},hint:'普通击杀 1 分，爆头击杀 2 分。跨战区累计。'}
  };
  const number=v=>Number.isSafeInteger(v)&&v>=0?v:0;
  function contribution(game,action,previous){
    const g=goals[game];
    if(!Object.hasOwn(goals,game)||!Object.hasOwn(g.points,action))return null;
    const total=number(previous)%g.target+g.points[action];
    return {earned:total>=g.target,progress:total%g.target};
  }
  function result(previous,score,combo,won,best){
    const value=number(score),oldBest=number(best),oldCombo=number(previous?.combo);
    const plays=number(previous?.plays)+1,wins=number(previous?.wins)+Number(!!won);
    const record=Math.max(value,oldBest),peak=Math.max(number(combo),oldCombo);
    const newBest=value>oldBest,first=!oldBest&&plays===1;
    const goal=record<800?800:record<2000?(Math.floor(record/200)+1)*200:
      Math.ceil(record*1.05/100)*100;
    const lead=first?'首局记录':newBest?'新纪录　+'+(value-oldBest)+' 分':value===record?'追平最佳':'距最佳还差 '+(record-value)+' 分';
    const detail=peak>oldCombo&&oldCombo?'连击纪录 +'+(peak-oldCombo):peak?'最高连击 '+peak:'胜场 '+wins;
    return {history:{plays,wins,combo:peak,last:value},record,lead,detail,goal,
      pct:Math.max(0,Math.min(100,100*value/goal)),newBest};
  }
  // An early delay of 2 / 4 / 6 shards at levels 3 / 4 / 5. Later costs rejoin the old curve.
  const shardNeed=(level,previous)=>[4,8,11,15,19][level-1]??Math.round(previous*1.45);
  const api={goals,contribution,result,shardNeed};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ArcadeProgress=api;
})(globalThis);
