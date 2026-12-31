import type {Arena} from '../maps/schema'
import {distance,flatDist,relativeBearing,type Vec} from '../space'
import {nearestSupply,restock,type Station} from '../art/supplies'
import {hintFor} from '../bindings'
import {$} from './lobby'
import type {Guidance} from '../guidance'
import {siteRadius,type Operation} from '../operations'

const coord=(p:Vec)=>p.x.toFixed(2)+' '+p.z.toFixed(2)
const symbols={
  heal:'M-.2-.64H.2V-.2H.64V.2H.2V.64H-.2V.2H-.64V-.2H-.2Z',
  boost:'M-.65-.05 0-.65 .65-.05V.3L0-.22-.65.3ZM-.65.43 0-.09 .65.43V.78L0 .36-.65.78Z',
  gate:'M-.69 0 0-.76 .69 0 0 .76Z',
  rest:'M-.67-.57H.67V-.27H.26L.73.57H.33L0-.03-.33.57H-.73L-.26-.27H-.67Z'
}
const icon=(x:number,z:number,kind:keyof typeof symbols,color:string)=>
  `<g transform="translate(${x} ${z})"><circle r=".98" fill="#071a29" stroke="${color}" stroke-width=".12"/><path fill="${color}" d="${symbols[kind]}"/></g>`

const bearings=['↑ 正前','↗ 右前','→ 右侧','↘ 右后','↓ 身后','↙ 左后','← 左侧','↖ 左前']
function nearby(item:Station,player:Vec,yaw:number,time:number){
  const {heal,ready,pos}=item
  const dir=bearings[(Math.round(relativeBearing(pos,player,yaw)*4/Math.PI)+8)%8]
  const where=flatDist(pos,player)<1.19?Math.abs(pos.y-player.y)<1.1?'脚下':pos.y>player.y?'上方':'下方':dir
  const status=ready>time?Math.ceil(ready-time)+' 秒刷新':where+'　'+Math.round(distance(pos,player))+' m'
  return `<div class="${heal?'repair':'rapid'}"><b>${heal?'✚ 修复':'» 射速'}</b><span>${status}</span></div>`
}

function base(map:Arena){
  const [w,h]=map.size
  const walls=map.blocks.map(b=>{
    const fill=b.dir?'url(#tac-stairs)':b.h<1.87?'#274358':'#50768b'
    return `<rect x="${b.x-b.w/2}" y="${b.z-b.d/2}" width="${b.w}" height="${b.d}" fill="${fill}" stroke="#9bc0d3" stroke-width=".066" opacity="${b.base>1?.7:1}"/>`
  }).join('')
  return `<svg viewBox="${-w/2-2.5} ${-h/2-2.5} ${w+5} ${h+5}" aria-label="${map.name}实时位置与通路">
    <defs>
      <pattern id="tac-grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="#345164" stroke-width=".082"/></pattern>
      <pattern id="tac-stairs" width=".68" height=".68" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><rect width=".68" height=".68" fill="#305367"/><rect width=".26" height=".68" fill="#6a93ae"/></pattern>
    </defs>
    <rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="url(#tac-grid)" shape-rendering="geometricPrecision" stroke="#69a0b3" stroke-width=".15"/>
    ${walls}
    ${(map.gates??[]).flat().map(([x,z])=>icon(x,z,'gate','#dfa4ff')).join('')}
    ${(map.pads??[]).map(([x,z])=>icon(x,z,'rest','#e7dddd')).join('')}
    <g class="live-track"></g>
  </svg>`
}

export class FieldMap {
  private panel=$('field-map-panel')
  private layer?:SVGGElement
  private brief?:HTMLElement
  private next=0
  private lastDetail=''
  constructor(private map:Arena,private guide?:Guidance){}
  hide(){this.panel.hidden=true}
  dispose(){this.hide();this.panel.replaceChildren()}
  due(t:number){return this.panel.hidden||t>=this.next}
  show(op:Operation,time:number,player:Vec,yaw:number,inside:boolean,stations:Station[]|undefined,contacts:Vec[]){
    this.next=time+.1
    const {map,guide}=this
    if(!this.layer){
      this.panel.innerHTML=`<div class="with-map">
        <div class="table-head"><h2>战术地图　<span>${map.name}</span></h2><span><kbd>M</kbd> 收起地图</span></div>
        <div class="field-columns"><section class="field-map">${base(map)}<b class="north">↑ N</b><small>每格 5 m</small></section>
          <section class="field-brief"></section></div></div>`
      this.layer=this.panel.querySelector<SVGGElement>('.live-track')!
      this.brief=this.panel.querySelector<HTMLElement>('.field-brief')!
    }
    const site=guide?.target
    const lines=guide?.path?.points.map(p=>coord(p)).join(' ')
    const path=lines?`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="${lines}" stroke="#092d3a" stroke-width=".59"/><polyline points="${lines}" stroke="#76fff4" stroke-width=".31" stroke-dasharray=".68 .45"/></g>`:''
    const nearest=stations?[true,false].map(heal=>nearestSupply(stations,player,time,heal)).filter((v):v is Station=>!!v):[]
    const supplies=nearest.length?`<div class="map-supplies">${nearest.map(item=>nearby(item,player,yaw,time)).join('')}</div>`:''
    const stores=(stations??[]).map(item=>{
      const {pos,ready,heal}=item
      const color=heal?'#68f9d4':'#ffb254'
      const ring=nearest.includes(item)?`<circle cx="${pos.x}" cy="${pos.z}" r="1.34" fill="none" stroke="${color}" stroke-width=".1" opacity=".8"/>`:''
      if(time>=ready)return ring+icon(pos.x,pos.z,heal?'heal':'boost',color)
      return ring+`<g transform="translate(${coord(pos)})"><circle r=".9" fill="#081925" stroke="#678293" stroke-width=".11"/>
        <circle r=".9" fill="none" stroke="${color}" stroke-width=".15" pathLength="${restock}" stroke-dasharray="${restock-ready+time} ${restock}" transform="rotate(-90)"/>
        <text y=".37" font-size="1.08" fill="#b6d7db">${Math.ceil(ready-time)}</text></g>`
    }).join('')
    const pins=!guide||op.mode==='siege'?'':map.sites.slice(0,3).map(([x,z],i)=>{
      if(site&&flatDist({x,y:0,z},site)<.01)return ''
      return `<g transform="translate(${x} ${z})"><circle r="1.14" fill="#092533" stroke="#6694ab" stroke-width=".1"/><text y=".55" font-size="1.5" fill="#a4c8da">${'ABC'[i]}</text></g>`
    }).join('')
    const color=op.writer&&!op.contested?'#ff9d72':'#73fff8'
    const focus=site&&guide?`<g transform="translate(${coord(site)})">
      <circle r="${siteRadius}" fill="${color}" fill-opacity=".13" stroke="${color}" stroke-width=".14" stroke-dasharray=".53 .22"/>
      <circle r="1.38" fill="${color}"/><text y=".65" font-size="1.87" fill="#061c2b">${guide.label.length>1?'◆':guide.label}</text></g>`:''
    const enemy=contacts.map(p=>`<circle cx="${p.x}" cy="${p.z}" r=".51" stroke="#3a1720" stroke-width=".12" fill="#ff896e"/>`).join('')
    this.layer.innerHTML=path+pins+stores+focus+enemy+`<g transform="translate(${coord(player)}) rotate(${-yaw*180/Math.PI})">
      <path d="M0 0L-3.7-5.2Q0-7.5 3.7-5.2Z" fill="#d4ff36" opacity=".21"/>
      <circle r="1.54" fill="none" stroke="#e1ff79" stroke-width=".09"/>
      <path d="M0-1.48 1.08 1.1 0 .64-1.08 1.1Z" fill="#ddff3f" stroke="#071822" stroke-width=".18"/></g>`
    const {campaign:c,profile:{bindings:keys}}=op
    const route=guide?.path,destination=guide?.destination
    const info=!site?'':inside?'已进入 '+destination:route?'前往 '+destination+'　步行约 '+Math.round(route.metres)+' m':'前往 '+destination+'　留意高差'
    const key=['<i>▲ 自己</i>']
    if(site)key.push('<i class="target">◉ 目标</i>')
    if(this.map.gates?.length)key.push('<i class="gate">◆ 传送 '+hintFor(keys,'KeyQ')+'</i>')
    if(this.map.pads?.length)key.push('<i class="pad"><svg viewBox="-.82 -.82 1.64 1.64" width="15" height="15"><path fill="currentColor" d="'+symbols.rest+'"/></svg> 架枪 '+hintFor(keys,'KeyC')+'</i>')
    if(contacts.length)key.push('<i class="return">● 已扫描</i>')
    const heading=Math.round((-yaw*180/Math.PI+360)%360)%360
    const compass=['北','东北','东','东南','南','西南','西','西北'][Math.round(heading/45)%8]
    const objective=c?c.objective:op.mode==='guard'?(op.contested?'争夺中':op.writer?'敌方正在写入':'防守 '+('ABC'[op.round-1]??'')+' 点'):
      op.mode==='siege'?(op.run.locked?'进入蓝圈破盾':op.run.wave.name):op.spec.name
    const detail=`<div class="map-heading">${c?c.spec.code+'　'+c.spec.name:op.spec.short}　/　朝向 ${compass} ${heading}°</div>
      <b class="mission-line">${objective}</b>
      ${info?`<div class="map-route">${info}${route?'<small>收起地图后，青色箭头会指路 5 秒</small>':''}</div>`:''}
      ${supplies}
      <div class="field-key">${key.join('')}</div>
      <p>${supplies?'双圈对应上方补给。箭头以你的朝向为准，距离按直线计算。':'斜线表示坡道。'+map.tip}</p>
      <small class="map-live">战斗进行中　·　按住 Tab 查看计分板</small>`
    if(this.lastDetail!==detail){this.brief!.innerHTML=detail;this.lastDetail=detail}
    this.panel.hidden=false
  }
}
