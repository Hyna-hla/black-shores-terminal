import type {Arena} from '../maps/schema'
import {flatDist,type Vec} from '../space'
import {restock,type Station} from '../art/supplies'
import {hintFor,type Bindings} from '../bindings'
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
  private layer?:SVGGElement
  private sheet?:HTMLElement
  private time=0
  private player!:Vec
  private yaw=0
  private stations?:Station[]
  private contacts:Vec[]=[]
  private inside=false
  constructor(private map:Arena,private guide:Guidance){}
  refresh(t:number,player:Vec,yaw:number,inside:boolean,stations:Station[]|undefined,contacts:Vec[]){
    this.time=t;this.player=player;this.yaw=yaw;this.inside=inside
    this.stations=stations;this.contacts=contacts
  }
  render(op:Operation){
    if(!this.sheet){
      this.sheet=document.createElement('section')
      this.sheet.className='field-map'
      this.sheet.innerHTML=base(this.map)+'<b class="north">↑ N</b><small>每格 5 m</small>'
      this.layer=this.sheet.querySelector<SVGGElement>('.live-track')!
    }
    const {player,yaw,guide,stations,time,map}=this
    const site=guide.target
    const lines=guide.path?.points.map(p=>coord(p)).join(' ')
    const path=lines?`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="${lines}" stroke="#092d3a" stroke-width=".59"/><polyline points="${lines}" stroke="#76fff4" stroke-width=".31" stroke-dasharray=".68 .45"/></g>`:''
    const stores=(stations??[]).map(({pos,ready,heal})=>{
      const color=heal?'#68f9d4':'#ffb254'
      if(time>=ready)return icon(pos.x,pos.z,heal?'heal':'boost',color)
      return `<g transform="translate(${coord(pos)})"><circle r=".9" fill="#081925" stroke="#678293" stroke-width=".11"/>
        <circle r=".9" fill="none" stroke="${color}" stroke-width=".15" pathLength="${restock}" stroke-dasharray="${restock-ready+time} ${restock}" transform="rotate(-90)"/>
        <text y=".37" font-size="1.08" fill="#b6d7db">${Math.ceil(ready-time)}</text></g>`
    }).join('')
    const pins=op.mode==='siege'?'':map.sites.slice(0,3).map(([x,z],i)=>{
      if(site&&flatDist({x,y:0,z},site)<.01)return ''
      return `<g transform="translate(${x} ${z})"><circle r="1.14" fill="#092533" stroke="#6694ab" stroke-width=".1"/><text y=".55" font-size="1.5" fill="#a4c8da">${'ABC'[i]}</text></g>`
    }).join('')
    const color=op.writer&&!op.contested?'#ff9d72':'#73fff8'
    const focus=site?`<g transform="translate(${coord(site)})">
      <circle r="${siteRadius}" fill="${color}" fill-opacity=".13" stroke="${color}" stroke-width=".14" stroke-dasharray=".53 .22"/>
      <circle r="1.38" fill="${color}"/><text y=".65" font-size="1.87" fill="#061c2b">${guide.label.length>1?'◆':guide.label}</text></g>`:''
    const enemy=this.contacts.map(p=>`<circle cx="${p.x}" cy="${p.z}" r=".51" stroke="#3a1720" stroke-width=".12" fill="#ff896e"/>`).join('')
    this.layer!.innerHTML=path+pins+stores+focus+enemy+`<g transform="translate(${coord(player)}) rotate(${-yaw*180/Math.PI})">
      <path d="M0 0L-3.7-5.2Q0-7.5 3.7-5.2Z" fill="#d4ff36" opacity=".21"/>
      <circle r="1.54" fill="none" stroke="#e1ff79" stroke-width=".09"/>
      <path d="M0-1.48 1.08 1.1 0 .64-1.08 1.1Z" fill="#ddff3f" stroke="#071822" stroke-width=".18"/></g>`
    return this.sheet
  }
  notes(keys:Bindings){
    const {target,path,destination}=this.guide
    const info=!target?'':this.inside?'已进入 '+destination:path?'前往 '+destination+'　约 '+Math.round(path.metres)+' m':'前往 '+destination+'　留意高差'
    const key=['<i>▲ 自己</i>']
    if(target)key.push('<i class="target">◉ 目标</i>')
    if(this.stations)key.push('<i class="repair">✚ 修复</i>','<i class="rapid">» 射速</i>')
    if(this.map.gates?.length)key.push('<i class="gate">◆ 传送 '+hintFor(keys,'KeyQ')+'</i>')
    if(this.map.pads?.length)key.push('<i class="pad"><svg viewBox="-.82 -.82 1.64 1.64" width="15" height="15"><path fill="currentColor" d="'+symbols.rest+'"/></svg> 架枪 '+hintFor(keys,'KeyC')+'</i>')
    if(this.contacts.length)key.push('<i class="return">● 已扫描</i>')
    return `<div class="map-route">${info||'当前位置与周边地形'}<small>${path?'松开 Tab 后沿青色箭头行进，指引持续 5 秒':'战斗仍在继续'}</small></div><div class="field-key">${key.join('')}</div>`
  }
}
