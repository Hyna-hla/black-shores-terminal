import type {Calibration} from '../calibration'
import {guns,type WeaponId} from '../catalog'

export function comparison(bench:Calibration,gun:WeaponId){
  const rows=[false,true].map(fitted=>{
    const sample=bench.sample(gun,fitted)
    return {fitted,sample,...sample.plot()}
  })
  // Both plots use the same angular scale, even when the fitted gun's
  // grouping is a single point. The centre is the first projectile.
  const far=Math.max(4,...rows.flatMap(row=>row.points.map(p=>Math.hypot(p.x,p.y))))
  const step=[1,2,5,10,20,50,100,200].find(v=>v*4>=far)??200
  const coord=(n:number)=>(n*12/step).toFixed(2)
  const panels=rows.map(({fitted,sample,rounds,points,diameter})=>{
    const rank=fitted?bench.fittedRank:bench.rank
    const title=fitted?'当前配装':'基础枪械'
    const mark=points.map(p=>`<circle cx="${coord(p.x)}" cy="${coord(p.y)}" r="${p.latest?2.4:1.6}" class="${p.latest?'new':'old'}"/>`).join('')
    const group=points.length>1?diameter.toFixed(1)+' cm':'—'
    return `<section class="sample ${fitted?'fitted':''} ${bench.fitted===fitted?'selected':''}">
      <header><b>${title}</b><span>穿墙 Lv.${rank}</span></header>
      <div class="sample-data"><svg viewBox="-55 -55 110 110" aria-label="${title}弹着图">
        <g fill="none" stroke="#466478" stroke-width=".65">
          <path d="M-52,0H52 M0,-52V52"/>
          <circle r="12"/><circle r="24"/><circle r="36"/><circle r="48"/>
        </g>${mark}</svg>
        <div><span>最近 ${rounds} 发 · 弹群直径</span><strong>${group}</strong>
         <span>命中 ${sample.hits} / ${sample.shots}</span>
         <span>每发伤害 ${sample.shots?(sample.damage/sample.shots).toFixed(1):'—'}</span></div>
      </div></section>`
  }).join('')
  return `<div class="sample-key"><b>${guns[gun].code}　/　${guns[gun].name}</b><span>投影距离 10 m　·　每环 ${step} cm　·　橙点为最近一发</span></div>
    <div class="samples">${panels}</div>`
}
