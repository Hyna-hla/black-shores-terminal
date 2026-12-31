import {PerspectiveCamera,Vector3} from 'three'
import type {BoneScanner} from '../sensors'
import type {ReloadCycle} from '../handling'
import {hintFor} from '../bindings'
import {drawSkeleton} from './skeleton'
import {boneTier,comboBonus,money,scanRangeAt,qualityGainAt,clockDurationAt,dashCooldownAt} from '../catalog'
import {upgradeGoal,type Profile,type Options} from '../profile'
import {aimPoint,type CoverReading,type Target} from '../ballistics'
import {type Vec,turn,clamp} from '../space'
import {$} from './lobby'

type Wound={el:HTMLElement;world:number;at:number;loss:number;duration:number}
type Blip=Target&{hp:number;body:Vec;color:number;quality:number}
import {reticle} from './aim'
export {reticle,reticles,tints} from './aim'
const xy=new Vector3(),foot=new Vector3(),point=new Vector3()
const scaleX=(ratio:number)=>`scaleX(${Math.max(0,Math.min(1,ratio))})`
export class HUD {
  private options?:Options
  private marker=$('cross').querySelector<HTMLElement>('.mark')!
  private started=-1
  private lethal=false
  private duration=0
  private life=document.createElement('span')
  private fill=document.createElement('i')
  configure(o:Options){this.options=o;reticle($('cross'),o)}
  spread(amount:number,fov:number){
    const gap=this.options?.dynamic===false?0:Math.min(26,amount*innerHeight*.5/Math.tan(fov*Math.PI/360))
    $('cross').style.setProperty('--gap',Math.round(gap)+'px')
  }
  private labels:HTMLElement[]=[]
  private poses:SVGPathElement[]=[]
  private radar=$<HTMLCanvasElement>('radar')
  private timing=$('load-timing')
  private loading?:ReloadCycle
  private confirmUntil=0
  private hitUntil=0
  private hurtUntil=0
  private arcs:Wound[]=[]
  private echo=0
  private woundedHp=100
  constructor(name:string,count:number,private profile:Profile){
    $('sector-name').textContent=name
    $('hud').classList.remove('hidden','hurt')
    $('cross').className='cross'
    const arcLayer=$('damage-arcs')
    arcLayer.replaceChildren()
    this.life.className='target-life';this.life.append(this.fill)
    this.miss(true)
    const layer=$('scan-layer'),ns='http://www.w3.org/2000/svg'
    const overlay=document.createElementNS(ns,'svg')
    overlay.setAttribute('aria-hidden','true')
    layer.replaceChildren(overlay)
    this.radar.hidden=true
    for(let i=0;i<count;i++){
      const box=document.createElement('div')
      box.className='scan-box';box.hidden=true
      box.innerHTML='<span></span>'
      layer.append(box)
      const path=document.createElementNS(ns,'path')
      path.id='bone-'+i
      const outline=document.createElementNS(ns,'use')
      outline.setAttribute('href','#'+path.id)
      overlay.append(outline,path)
      this.poses.push(path)
      this.labels.push(box)
    }
  }
  tally(streak:number,bank:number,combo=0){
    const badge=$('run-kills'),hot=streak>=3
    badge.classList.toggle('hot',hot)
    badge.textContent=hot
      ? streak+' 连杀 · +'+Math.round(comboBonus(streak,combo)*100)+'%'
      : '连杀 '+streak
    $('reward').textContent=money(bank)
    const pin=upgradeGoal(this.profile)
    if(pin)$('reward').dataset.goal=pin.name+' · '+(pin.need?'第 '+pin.need+' 关开放':pin.gap?'差 '+money(pin.gap):'赏金已够')
    else delete $('reward').dataset.goal
  }
  blocked(t:number){
    this.hitUntil=t+.35
    const impact=$('impact')
    impact.hidden=false;impact.className='plate';impact.textContent='护盾 · 进入蓝圈'
  }
  hit(t:number,head:boolean,damage:number,assisted:boolean,health?:number,through=0,retained=1,
      targets=1,kills=0,pellets=0,fired=0,headPellets=0){
    const kill=!!kills||health!==undefined&&health<=0
    this.hitUntil=t+(kill||targets>1?.38:.25)
    this.confirm(t,head,kill)
    const impact=$('impact')
    impact.hidden=false
    impact.className=head?'head':'body'
    impact.classList.toggle('kill-confirm',kill)
    const value=damage<10?+damage.toFixed(1):Math.round(damage)
    const title=targets>1?'命中 '+targets+' 人'+(kills?' · 击破 '+kills:'')+' · 总伤 ':
      kill?head?'爆头击破 ':'击破 ':head&&(!fired||headPellets===pellets)?'头部 ':'命中 '
    const detail=targets>1?'':through?' · 穿墙 '+Math.round(retained*100)+'%':assisted?' · 扩大':''
    const mix=headPellets>0&&headPellets<pellets?' · 头部 '+headPellets:''
    impact.textContent=this.options?.numbers===false?'':title+value+detail+(fired?' · 弹丸 '+pellets+'/'+fired+mix:'')
    if(targets===1&&health!==undefined&&health>0&&this.options?.numbers){
      this.fill.style.transform=scaleX(health);impact.append(this.life)
    }
  }
  private confirm(t:number,head:boolean,kill:boolean){
    if(!kill&&this.lethal&&t-this.started<.11)return
    this.lethal=kill;this.started=t;this.duration=kill?.29:.16
    this.marker.style.color=head?'#ffda70':kill?'#d4ff36':'#fff'
    this.marker.style.opacity='1'
  }
  kill(head:boolean,t:number){this.confirm(t,head,true)}
  loaded(t:number,saved:number){
    this.confirmUntil=t+.72
    this.timing.dataset.state='done'
    this.timing.querySelector('span')!.textContent='精准换弹　−'+saved.toFixed(2)+' s'
  }
  reload(t:number,cycle:ReloadCycle|undefined,hidden:boolean){
    const el=this.timing
    if(this.loading!==cycle){
      this.loading=cycle
      if(cycle?.timed){
        el.style.setProperty('--open',100*(cycle.open-cycle.start)/cycle.duration+'%')
        el.style.setProperty('--span',100*(cycle.close-cycle.open)/cycle.duration+'%')
        delete el.dataset.state
      }
    }
    if(hidden||cycle)this.confirmUntil=0
    el.hidden=hidden||(cycle?!cycle.timed:t>=this.confirmUntil)
    if(el.hidden||!cycle)return
    const key=el.querySelector('kbd')!,label=hintFor(this.profile.bindings,'KeyR')
    if(key.textContent!==label)key.textContent=label
    const state=cycle.state(t)
    if(el.dataset.state!==state){
      el.dataset.state=state
      el.querySelector('span')!.textContent={
        wait:'进入绿区再按',ready:'现在按',early:'偏早 · 正常装填',late:'正常装填',snap:'精准换弹'
      }[state]
    }
    el.style.setProperty('--cursor',100*cycle.progress(t)+'%')
  }
  dispose(){this.marker.style.opacity='0';this.timing.hidden=true;$('scan-layer').replaceChildren()}
  // Bearings belong to the shot at impact. Turning moves the arc, but it
  // never tracks where an attacker subsequently moves behind cover.
  damageDirection(t:number,source:Vec,camera:PerspectiveCamera,yaw:number,juice:boolean,loss:number){
    const world=Math.atan2(source.x-camera.position.x,-(source.z-camera.position.z))
    const index=this.arcs.findIndex(a=>t-a.at<a.duration&&Math.abs(turn(a.world,world))<.44)
    let arc:Wound
    if(index<0){
      const el=document.createElement('i')
      el.append(document.createElement('b'))
      arc={el,world,loss:0,at:t,duration:0}
      if(this.arcs.length>=5)this.arcs.shift()!.el.remove()
      $('damage-arcs').append(el)
    }else arc=this.arcs.splice(index,1)[0]
    arc.loss=(t-arc.at<.38?arc.loss:0)+loss
    arc.world=world;arc.at=t
    const weight=Math.min(1,arc.loss/28)
    arc.duration=.72+weight*.22
    arc.el.className='damage-arc'+(juice&&this.options?.flash?'':' quiet')
    arc.el.style.setProperty('--weight',String(weight))
    arc.el.firstElementChild!.textContent=this.options?.numbers===false?'':'−'+Math.round(arc.loss)
    this.arcs.push(arc)
    this.refreshArc(arc,yaw,t)
  }
  private refreshArc(arc:Wound,yaw:number,t:number){
    const angle=arc.world+yaw,age=(t-arc.at)/arc.duration
    const style=arc.el.style
    style.setProperty('--angle',angle+'rad')
    style.opacity=String(clamp((1-age)*2.25,0,1))
  }
  miss(clear=false){
    // Clear shot detail immediately. A kill has its own short confirmation.
    if(clear||!this.lethal){this.started=-1;this.marker.style.opacity='0'}
    this.hitUntil=0
    const impact=$('impact')
    impact.hidden=true;impact.textContent=''
  }
  hurt(t:number,before:number,after:number){
    this.echo=t<this.hurtUntil&&before<=this.woundedHp?Math.max(before,this.echo):before
    this.woundedHp=after
    this.hurtUntil=t+.19
  }
  readout(stance:string,fraction:number,loading:boolean){
    const label=$('stance')
    if(label.textContent!==stance)label.textContent=stance
    const bar=$('rounds-fill'),scale=scaleX(fraction)
    if(bar.style.transform!==scale)bar.style.transform=scale
    bar.classList.toggle('refilling',loading)
  }
  update(t:number,hp:number,ammo:string,ads:boolean,juice:boolean,yaw=0){
    $('cross').classList.toggle('ads',ads)
    $('hud').classList.toggle('hurt',juice&&this.hurtUntil>t)
    $('impact').hidden=this.hitUntil<=t
    if(this.started>=0){
      const age=(t-this.started)/this.duration
      const size=(this.lethal?1.26:.94)*(juice&&this.options?.motion?1+.18*Math.max(0,1-age*4):1)
      this.marker.style.transform='rotate(45deg) scale('+size+')'
      this.marker.style.opacity=String(Math.min(1,Math.max(0,(1-age)*1.8)))
      if(age>=1)this.started=-1
    }
    const health=$('hp')
    const text='HP '+Math.ceil(hp)+'/100'
    if(health.textContent!==text)health.textContent=text
    health.classList.toggle('danger',hp<=30)
    if(hp>this.woundedHp||this.options?.motion===false)this.echo=hp
    const lag=clamp(1-(t-this.hurtUntil)/.34,0,1)
    $('hp-echo').style.transform=scaleX((hp+Math.max(0,this.echo-hp)*lag*lag)/100)
    $('hp-fill').style.transform=scaleX(hp/100)
    if($('ammo').textContent!==ammo)$('ammo').textContent=ammo
    for(let i=this.arcs.length-1;i>=0;i--){
      const arc=this.arcs[i]
      if(t-arc.at>=arc.duration){arc.el.remove();this.arcs.splice(i,1)}
      else this.refreshArc(arc,yaw,t)
    }
  }
  tactical(t:number,dashLevel:number,clockLevel:number,dashReady:number,dashUntil:number,slowReady:number,slowUntil:number,juice:boolean){
    const group=$('tactical'),dash=$('dash-capsule'),clock=$('clock-capsule')
    group.hidden=dashLevel<=0&&clockLevel<=0
    if(dashLevel>0){
      dash.hidden=false
      const remain=Math.max(0,dashReady-t),active=dashUntil>t
      dash.classList.toggle('active',active);dash.classList.toggle('cooldown',!active&&remain>0)
      $('dash-state').textContent=active?'推进中':remain>0?`${remain.toFixed(1)}s`:(dashLevel>=2?'就绪 · 二段跳':'就绪')
      $('dash-fill').style.transform=scaleX(active?1:1-remain/dashCooldownAt(dashLevel))
    }else dash.hidden=true
    if(clockLevel>0){
      clock.hidden=false
      const remain=Math.max(0,slowReady-t),active=slowUntil>t
      clock.classList.toggle('active',active);clock.classList.toggle('cooldown',!active&&remain>0)
      $('clock-state').textContent=active?`超频中 ${(slowUntil-t).toFixed(1)}s`:remain?`${remain.toFixed(1)}s`:'就绪'
      const baseSlow=clockDurationAt(clockLevel)
      $('clock-fill').style.transform=scaleX(active?(slowUntil-t)/baseSlow:1-remain/22)
    }else clock.hidden=true
    $('overclock-vignette').classList.toggle('active',juice&&slowUntil>t)
  }
  scan(camera:PerspectiveCamera,enemies:Blip[],level:number,yaw:number,writer:number,scanner:BoneScanner,time:number,locked?:Target,leader?:number,markTop=Infinity,reading?:CoverReading){
    const radar=this.radar
    const candidates:{tag:HTMLElement;left:number;top:number;width:number;score:number;lift:number}[]=[]
    const cx=innerWidth*.5,cy=innerHeight*.5
    radar.hidden=level<5||this.options?.radar===false
    const ctx=radar.hidden?null:radar.getContext('2d')
    if(ctx){
      ctx.clearRect(0,0,152,152)
      ctx.strokeStyle='#b1d7e04d'
      ctx.beginPath();ctx.arc(76,76,37,0,Math.PI*2);ctx.stroke()
      ctx.fillStyle='#d4ff36'
      ctx.beginPath();ctx.moveTo(76,69);ctx.lineTo(71,81);ctx.lineTo(81,81);ctx.fill()
    }
    for(const [i,e] of enemies.entries()){
      const el=this.labels[i],path=this.poses[i]
      const hide=()=>{
        if(!path.hasAttribute('d'))return
        scanner.forget(e);path.removeAttribute('d');path.removeAttribute('data-contact');path.removeAttribute('data-stage')
      }
      if(!e.alive||!e.model.root.visible||e.model.root.parent?.visible===false||!level){el.hidden=true;hide();continue}
      const dist=camera.position.distanceTo(aimPoint(e,true,point))
      if(ctx){
        const dx=e.body.x-camera.position.x,dz=e.body.z-camera.position.z
        const scale=Math.min(2.9,68/Math.max(.1,Math.hypot(dx,dz)))
        const x=(dx*Math.cos(yaw)-dz*Math.sin(yaw))*scale
        const y=(dx*Math.sin(yaw)+dz*Math.cos(yaw))*scale
        ctx.fillStyle=e.quality?'#'+e.color.toString(16).padStart(6,'0'):'#ff654f'
        ctx.beginPath();ctx.arc(76+x,76+y,3,0,Math.PI*2);ctx.fill()
      }
      if(dist>scanRangeAt(level)){el.hidden=true;hide();continue}
      const kind=level>=boneTier&&drawSkeleton(path,e,camera,level>=5,innerWidth,innerHeight,i)
      if(kind){
        const ready=scanner.presented(e,kind,time)
        const state=!ready?'scanning':locked===e&&kind==='body'?'locked':'ready'
        if(path.dataset.contact!==kind)path.dataset.contact=kind
        if(path.dataset.stage!==state)path.dataset.stage=state
      }else hide()
      if(kind==='edge'){el.hidden=true;continue}
      xy.copy(point);xy.y+=.25;xy.project(camera)
      if(xy.z>=1||xy.z<=-1||Math.abs(xy.x)>1.2){el.hidden=true;continue}
      foot.set(e.body.x,e.body.y,e.body.z).project(camera)
      const height=Math.min(innerHeight*2,Math.abs(xy.y-foot.y)*innerHeight*.5)
      el.hidden=false
      el.style.height=height+'px';el.style.width=height*.46+'px'
      const left=((xy.x+foot.x)*.25+.5)*innerWidth,top=(.5-xy.y*.5)*innerHeight
      el.style.left=left+'px';el.style.top=top+'px'
      el.style.color='#'+e.color.toString(16).padStart(6,'0')
      const tag=el.firstElementChild as HTMLElement
      const focused=reading?.target===e&&kind==='body'&&path.dataset.stage!=='scanning'&&
        Math.abs(left-cx)<height*.3+4&&top<cy&&top+height>cy
      const plate=focused?'遮挡 '+(reading.depth*100).toFixed(1)+' cm · '+(reading.power?'保伤 '+Math.round(reading.power*100)+'%':'无法穿透'):''
      const info=[e.quality?'×'+qualityGainAt(e.quality).toFixed(1):'',level>=2?Math.round(dist)+' m':'',level>=4?Math.ceil(e.hp)+' HP':'',plate].filter(Boolean).join(' · ')
      el.classList.toggle('tracking',locked===e)
      tag.classList.toggle('blocked',!!focused&&!reading?.power)
      tag.classList.toggle('perforated',!!focused&&!!reading?.power)
      if(tag.textContent!==info)tag.textContent=info
      tag.hidden=true
      if(info&&i+1!==writer&&left>=0&&left<=innerWidth&&top<innerHeight-65){
        const width=(e.quality?34:0)+(level>=2?42:0)+(level>=4?61:0)+8+(focused?171:0)
        const lift=i+1===leader?Math.max(4,top-markTop+6):4
        candidates.push({tag,left,top,width,lift,score:focused?-1:Math.hypot(left-cx,top+height*.45-cy)+dist*.5})
      }
    }
    // Prefer the target under the reticle. Crowded sightlines keep their
    // boxes and skeletons. Text only occupies a free lane, never the sights.
    const used:{left:number;right:number;bottom:number}[]=[]
    const sniper=!$('sniper-alert').hidden
    for(const n of candidates.sort((a,b)=>a.score-b.score)){
      const mid=Math.max(n.width/2+4,Math.min(innerWidth-4-n.width/2,n.left))
      const left=mid-n.width/2,right=mid+n.width/2
      for(let lane=0;lane<3;lane++){
        const lift=n.lift+lane*22,bottom=n.top-lift
        if(bottom<77||bottom<154&&Math.abs(mid-cx)<190)break
        if(sniper&&Math.abs(mid-cx)<200&&bottom<Math.max(154,innerHeight*.20+60))break
        if(bottom<229&&right>innerWidth-201&&!radar.hidden)continue
        if(Math.abs(mid-cx)<n.width/2+30&&bottom>cy-26&&bottom<cy+50)continue
        if(used.some(r=>Math.abs(bottom-r.bottom)<21&&r.left<right+3&&left<r.right+3))continue
        n.tag.style.bottom='calc(100% + '+lift+'px)'
        n.tag.style.marginLeft=(mid-n.left)+'px'
        n.tag.hidden=false;used.push({left,right,bottom})
        break
      }
    }
  }
}
