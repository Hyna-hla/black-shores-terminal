import {mission,phase} from '../campaign'
import {classes,troops} from '../catalog'
import {formation,tactic} from '../tactics'
import type {Arena,P} from '../maps/schema'
import {distance,Nav,Space} from '../space'

// Read-only preview. A tab changes the previewed phase, never the checkpoint.
export function briefing(map:Arena,m:ReturnType<typeof mission>,leg:number,patrol:boolean){
 const dialog=document.querySelector<HTMLDialogElement>('#briefing')!
 const [w,d]=map.size,plan=tactic(m.zone)
 const space=new Space(map),nav=new Nav(space),start=space.point(map.a[0])
 const icon=(p:P,ink:string,path:string)=>`<g transform="translate(${p.join(' ')})">
   <circle r="1.04" stroke="${ink}" fill="#051521" stroke-width=".12"/><path fill="${ink}" d="${path}"/></g>`
 const heal='M-.2-.64H.2V-.2H.64V.2H.2V.64H-.2V.2H-.64V-.2H-.2Z'
 const boost='M-.67-.13 0-.61 .67-.13V.25L0-.21-.67.25ZM-.67.37 0-.11 .67.37V.75L0 .29-.67.75Z'
 dialog.innerHTML=`<div class="panel-head"><h2>战术地图</h2><span>${m.code}　${m.name}　/　${map.name}</span><button data-close>关闭　×</button></div>
  <div class="brief-tabs">${m.plan.map((name,i)=>`<button data-leg="${i}"><small>0${i+1}</small> ${name}${i===leg?'<i>出击</i>':''}</button>`).join('')}</div>
  <div class="brief-layout"><div class="brief-plot">
    <svg role="img" aria-label="${map.name}地形与补给位置" viewBox="${-w/2-2} ${-d/2-2} ${w+4} ${d+4}">
      <defs><pattern id="plan-grid" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M3 0H0V3" stroke="#254359" stroke-width=".09" fill="none"/></pattern></defs>
      <rect x="${-w/2}" y="${-d/2}" width="${w}" height="${d}" fill="url(#plan-grid)" stroke="#567890" stroke-width=".16"/>
      ${map.blocks.map(b=>`<rect x="${b.x-b.w/2}" y="${b.z-b.d/2}" width="${b.w}" height="${b.d}"
        fill="${b.dir?'#40586c':b.h>1.9?'#577b94':'#2d4d63'}" fill-opacity="${b.base>1?.62:1}" stroke="#92b2c4" stroke-width=".08"/>`).join('')}
      <g id="plan-route"></g>
      ${map.pickups.map((p,i)=>icon(p,i%2?'#ffbf59':'#75ffdc',i%2?boost:heal)).join('')}
      ${(map.gates??[]).flat().map(p=>icon(p,'#df97ff','M-.64 0 0-.74 .64 0 0 .74Z')).join('')}
      ${icon(map.a[0],'#ddff43','M0-.76 .68.58 0 .29-.68.58Z')}
      <g id="plan-sites"></g>
    </svg>
    <div class="brief-key"><b>▲ 出发</b><b>✚ 修复</b><b>» 射速</b>${map.gates?.length?'<b>◆ 传送</b>':''}</div>
  </div><div class="brief-detail">
    <h3 id="plan-objective"></h3><div id="plan-tip"></div><div id="plan-units"></div>
    <h4>从出发点前往</h4>
    <div class="brief-sites">${map.sites.slice(0,3).map((_,i)=>`<button data-site="${i}">${'ABC'[i]} 点</button>`).join('')}</div>
    <div id="plan-range"></div>
    <h4>${plan.title}</h4><div>${map.tip}</div>
    <div class="brief-coach"></div>
  </div></div>`
 const find=(selector:string)=>dialog.querySelector<HTMLElement>(selector)!
 const tabs=dialog.querySelectorAll<HTMLButtonElement>('[data-leg]')
 const sites=dialog.querySelectorAll<HTMLButtonElement>('[data-site]')
 function route(i:number){
   sites.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===i)))
   const goal=space.point(map.sites[i])
   const path=[start,...nav.route(start,goal)]
   const linked=nav.canWalk(path.at(-1)!,goal)
   if(linked)path.push(goal)
   const meters=path.reduce((n,p,j)=>n+(j?distance(p,path[j-1]):0),0)
   find('#plan-route').innerHTML=linked?`<polyline points="${path.map(p=>p.x+','+p.z).join(' ')}" fill="none" stroke="#d7ff42" stroke-width=".29" stroke-linejoin="round" stroke-dasharray=".76 .34"/>`:''
   find('#plan-range').textContent=linked?'步行参考路线　约 '+Math.round(meters)+' m':'留意平台高差，未找到连续步行路线'
   find('#plan-sites').innerHTML=map.sites.slice(0,3).map(([x,z],j)=>`<g transform="translate(${x} ${z})">
    <circle r="1.45" stroke="#76edff" stroke-width=".16" fill="${j===i?'#76edff':'#0c2636'}"/>
    <text y=".62" text-anchor="middle" font-family="Arial" font-weight="900" font-size="1.81" fill="${j===i?'#081a22':'#b6edff'}">${'ABC'[j]}</text></g>`).join('')
 }
 function select(i:number){
   tabs.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===i)))
   const a=phase(m.index,i,patrol),q=a.quota
   const line=Array.from({length:3},(_,j)=>'ABC'[(a.site+j)%3]).join(' → ')
   const orders={s:'击杀 '+q+' 名机兵',p:'压制得分达到 '+q+' 分',h:'击破 '+q+' 个金色悬赏目标',
     k:'驻守 '+'ABC'[a.site]+' 点 '+q+' 秒',r:'依次接线　'+line,b:'击杀 '+q+' 名机兵后迎战首领'}
   const tip={s:'优先解决靠近你的机兵。',p:'普通击杀得 1 分，爆头或快杀得 2 分。',h:'只计入带金色标记的目标。',k:'在蓝圈内站稳，离开后保留驻守进度。',
     r:'每点需站稳 2 秒，离开后当次进度回退。',b:plan.boss+'。避开红区，进蓝圈破盾。'}
   find('#plan-objective').textContent=orders[a.kind]
   find('#plan-tip').textContent=tip[a.kind]+'击杀或占点传输信号，完成目标并充满信号后推进。'
   const squad=formation(m.zone,m.slot,i).slice(0,a.count).split('')
   find('.brief-coach').textContent=!m.index&&!i?'向前疾跑一米后按蹲下滑铲。换弹时等白线进入绿区，再按一次换弹键。':
     squad.includes('l')?'出现狙击预警时，打头可打断瞄准。红线锁定后，朝射线侧面横移。':
     '紫标发令前，打头、击杀或用干扰弹抢断，射速提升 25%，持续 5 秒。'
   find('#plan-units').innerHTML=[...new Set(squad)].map(k=>'<span>'+troops[classes[k]].name+' × '+squad.filter(v=>v===k).length+'</span>').join('')
   route(a.kind==='k'||a.kind==='r'?a.site:0)
 }
 sites.forEach((button,i)=>button.onclick=()=>route(i))
 tabs.forEach((button,i)=>button.onclick=()=>select(i))
 find('[data-close]').onclick=()=>dialog.close()
 dialog.onclose=()=>{dialog.replaceChildren();dialog.onclose=null}
 select(leg)
 dialog.showModal()
}
