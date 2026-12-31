import type {WeaponId} from './catalog'

// Each shot is synthesized once, then replayed with a small variation. Even at
// maximum fire rate an automatic weapon needs only one source per round.
const report={
  // body frequency (Hz), noise cutoff (Hz), decay (s), snap, bolt delay (s), trim
  pistol:  [112,2850,.041,.59,.053,.76],
  smg:     [151,4150,.023,.47,.027,.59],
  rifle:   [ 88,2380,.048,.68,.041,.82],
  shotgun: [ 66,1370,.089,.87,.183,.95],
  burst:   [128,3150,.031,.39,.036,.70],
  rail:    [ 72,4630,.084,.74,.126,.86],
  lmg:     [ 79,1550,.053,.53,.052,.79],
  cannon:  [ 96,3290,.057,.78,.069,.86]
} as const satisfies Record<WeaponId,readonly number[]>
type Report=keyof typeof report
const tau=2*Math.PI
function randomSource(seed:number){
  // Audio variations must never change hit, drop or AI random decisions.
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
}

function makeReport(ctx:AudioContext,id:Report){
  const [bass,cut,decay,snap,bolt,trim]=report[id]
  const rate=32000,seconds=decay*5.4
  const buffer=ctx.createBuffer(1,Math.ceil(rate*seconds),rate),data=buffer.getChannelData(0)
  const noise=randomSource(5309+cut),diffuse=1-Math.exp(-tau*cut/rate)
  const pump=id==='shotgun'
  let band=0,low=0,dc=0,phase=0,sweep=0
  const early=Math.round(rate*.038),late=Math.round(rate*.067)
  for(let i=0;i<data.length;i++){
    const t=i/rate,n=noise()
    band+=diffuse*(n-band)
    low+=.081*(band-low)
    dc+=.006*(low-dc)
    const air=band-low,rumble=low-dc,env=Math.exp(-t/decay)
    // A pitched pressure wave, a short bright crack and a wider tail.
    phase+=tau*bass*(1+2.1*Math.exp(-t/(decay*.22)))/rate
    let x=(Math.sin(phase)*.54+Math.sin(phase*1.78)*.15)*env
    x+=snap*(n-band)*Math.exp(-t/(decay*.19))
    x+=(2.4*rumble+air*(pump?1.9:1.16))*env
    if(id==='rail'||id==='burst'){
      // The magnetic rail whistles down, the burst rifle has a shorter, higher chirp.
      sweep+=tau*(id==='rail'?305+3850*Math.exp(-t/.048):880+1010*Math.exp(-t/.009))/rate
      x+=Math.sin(sweep)*env*(id==='rail'?.33:.19)
    }
    const tick=t-bolt
    if(bolt&&tick>=0&&tick<.11){
      x+=(n*.21+Math.sin(tick*tau*1860)*.13)*Math.exp(-tick/.006)
      if(pump&&tick>.039)x+=air*.9*Math.exp(-(((tick-.053)/.017)**2))
    }
    // Two damped early reflections, with a longer gap after heavy ordnance.
    if(i>=early)x+=data[i-early]*(pump?.24:.125)
    if(i>=late)x-=data[i-late]*.082
    data[i]=trim*Math.tanh(x*1.18)*Math.min(1,t*3300,(seconds-t)*150)
  }
  return buffer
}

// A smooth knee catches coincident hits without the latency of a lookahead compressor.
const ceiling=Float32Array.from({length:2049},(_,i)=>{
  const v=i/1024-1,m=Math.abs(v)
  return m<.54?v:Math.sign(v)*(.54+.395*Math.tanh((m-.54)/.395))
})

export class AudioBus {
  private context?:AudioContext
  private master?:GainNode
  private noise?:AudioBuffer
  private reports=new Map<Report,AudioBuffer>()
  private variation=randomSource(48157)
  private lastReport=-1
  private markerReady=0
  private lastDryCue=-1
  private lastSurface=-1
  private enabled=true
  private level=.48

  volume(v:number){
    this.level=Number.isFinite(v)?Math.max(0,Math.min(1,v)):0
    if(this.master)this.master.gain.value=this.enabled?this.level*.63:0
  }
  private stepIndex=0

  setEnabled(value:boolean){
    if(this.enabled===value)return
    this.enabled=value
    this.volume(this.level)
  }

  unlock(){
    if(!this.enabled)return
    try{
      if(!this.context){
        const Ctx=globalThis.AudioContext??(globalThis as typeof globalThis & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext
        if(!Ctx)return
        this.context=new Ctx()
        this.master=this.context.createGain()
        this.volume(this.level)
        if(this.context.createWaveShaper){
          const limiter=this.context.createWaveShaper()
          limiter.curve=ceiling
          this.master.connect(limiter);limiter.connect(this.context.destination)
        }else this.master.connect(this.context.destination)
      }
      if(this.context.state==='suspended')void this.context.resume()
    }catch{ /* Audio is optional on browsers without a usable context. */ }
  }

  private output(){
    if(!this.enabled||!this.level)return undefined
    this.unlock()
    if(!this.context||!this.master)return undefined
    return this.context
  }

  private noiseBuffer(ctx:AudioContext){
    if(this.noise)return this.noise
    const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.36),ctx.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=this.variation()*(.9-i/data.length*.45)
    this.noise=buffer
    return buffer
  }

  private cue({duration=.08,volume=.5,filter=1100,attack=.002,delay=0,detune=0,pan=0}:{duration?:number;volume?:number;filter?:number;attack?:number;delay?:number;detune?:number;pan?:number}={}){
    const ctx=this.output()
    if(!ctx||!this.master)return undefined
    const now=ctx.currentTime+delay
    const source=ctx.createBufferSource(),band=ctx.createBiquadFilter(),gain=ctx.createGain()
    source.buffer=this.noiseBuffer(ctx);band.type='bandpass';band.frequency.value=filter;band.Q.value=.7
    gain.gain.setValueAtTime(.0001,now)
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),now+attack)
    gain.gain.exponentialRampToValueAtTime(.0001,now+Math.max(attack+.01,duration))
    source.detune.value=detune;source.connect(band);band.connect(gain)
    if(pan&&ctx.createStereoPanner){
      const side=ctx.createStereoPanner()
      side.pan.value=Math.min(1,Math.max(-1,pan));gain.connect(side);side.connect(this.master)
    }else gain.connect(this.master)
    source.start(now);source.stop(now+Math.max(.04,duration+.02))
    return {ctx,now}
  }

  private tone(frequency:number,duration:number,volume:number,type:OscillatorType='sine',detune=0){
    const ctx=this.output()
    if(!ctx||!this.master)return
    const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.type=type;osc.frequency.setValueAtTime(frequency,now);osc.detune.value=detune
    gain.gain.setValueAtTime(.0001,now)
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),now+.004)
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
    osc.connect(gain);gain.connect(this.master);osc.start(now);osc.stop(now+duration+.02)
  }

  private playReport(id:Report,scale=1,pan=0,pitch=1){
    if(!(scale>0))return
    const ctx=this.output()
    if(!ctx||!this.master)return
    let buffer=this.reports.get(id)
    if(!buffer){buffer=makeReport(ctx,id);this.reports.set(id,buffer)}
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.playbackRate.value=pitch*(1+this.variation()*.028)
    let out:AudioNode=source
    if(scale!==1){
      const gain=ctx.createGain()
      gain.gain.value=Math.min(1.25,scale)
      out.connect(gain);out=gain
    }
    if(pan&&ctx.createStereoPanner){
      const side=ctx.createStereoPanner()
      side.pan.value=Math.min(1,Math.max(-1,pan))
      out.connect(side);out=side
    }
    out.connect(this.master);source.start(ctx.currentTime)
  }

  playerShot(gun:WeaponId,low=false){
    const ctx=this.output()
    if(!ctx)return
    const t=ctx.currentTime
    // Keep a clean first transient. Trim overlap during overclocked bursts
    // so incoming fire, a low magazine and critical hits stay distinguishable.
    this.playReport(gun,Math.sqrt(Math.max(.16,Math.min(1,(t-this.lastReport)/.064))))
    this.lastReport=t
    if(low&&t-this.lastDryCue>.085){
      this.lastDryCue=t
      this.cue({filter:4400,volume:.26,attack:.001,duration:.045,delay:.034})
      this.tone(2330,.044,.056,'triangle')
    }
  }
  impact(style:import('./maps/schema').Finish,distance:number,through:boolean){
    if(distance>32)return
    const ctx=this.output()
    if(!ctx||ctx.currentTime-this.lastSurface<.064)return
    this.lastSurface=ctx.currentTime
    const metal=style==='metal'||style==='cargo'||style==='panel'||style==='plain'
    const volume=(through?.15:.27)/(1+distance*.065),delay=.014+distance/343
    this.cue({filter:metal?3320:style==='glass'?4720:1250,volume,delay,duration:metal?.073:.058,attack:.001,detune:this.variation()*135})
    if(!through)this.cue({filter:metal?1070:565,volume:volume*.67,delay:delay+.012,duration:.085})
  }
  enemyShot(kind:string,scale=1,pan=0){
    const sound=kind==='sniper'?'rail':kind==='heavy'?'lmg':kind==='scout'?'smg':'rifle'
    this.playReport(sound,scale*(kind==='sniper'?.32:.23),pan,.82)
  }
  throwDevice(){
    this.cue({filter:3670,duration:.054,volume:.36})
    this.tone(1670,.063,.085,'triangle')
    this.cue({filter:690,attack:.06,delay:.025,duration:.22,volume:.45,detune:-130})
  }
  deploy(){this.cue({filter:2850,duration:.04,volume:.22});this.tone(920,.045,.055,'triangle')}
  promotion(){
    const ctx=this.output()
    if(!ctx||!this.master)return
    const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain()
    // One brief upward scanner sweep, distinct from the round and sniper alerts.
    osc.type='triangle';osc.frequency.setValueAtTime(360,now)
    osc.frequency.exponentialRampToValueAtTime(1560,now+.105)
    gain.gain.setValueAtTime(.0001,now)
    gain.gain.exponentialRampToValueAtTime(.17,now+.018)
    gain.gain.exponentialRampToValueAtTime(.0001,now+.265)
    osc.connect(gain);gain.connect(this.master);osc.start(now);osc.stop(now+.27)
    this.cue({filter:2620,attack:.013,delay:.087,duration:.18,volume:.3})
  }

  warning(urgent:boolean){this.tone(urgent?1220:810,.088,urgent?.125:.066,'triangle')}
  blade(contact:boolean,heavy:boolean){
    this.cue({duration:heavy?.16:.108,volume:contact?.52:.24,filter:contact?1450:790,attack:contact?.002:.033,detune:heavy?-180:140})
    if(contact){this.tone(heavy?74:103,.118,.26,'triangle');this.tone(1760,.049,.052,'sine')}
  }
  shift(){this.cue({duration:.13,volume:.22,filter:1730,detune:930});this.tone(310,.17,.09,'sine',460)}
 slide(){
   this.cue({duration:.09,volume:.21,filter:460,detune:-170})
   this.cue({duration:.38,volume:.19,filter:1380,attack:.046,detune:-330})
   this.cue({duration:.25,volume:.12,filter:730,delay:.12,attack:.033,detune:-610})
 }
  dash(){
    this.cue({duration:.18,volume:.31,filter:850,attack:.028,detune:-210})
    this.cue({duration:.105,volume:.16,filter:2920,attack:.015,delay:.042})
  }
  round(win:boolean){
    this.tone(win?730:143,.27,.14,'triangle',win?80:-75)
    this.cue({filter:win?1840:350,volume:.2,duration:.125})
  }

  sniperLock(){
    this.tone(1480,.065,.055,'square',-40)
    this.tone(2120,.045,.04,'sine',80)
  }
  orderCall(pan:number){
    this.cue({filter:2380,volume:.23,duration:.085,pan})
    this.cue({filter:1520,volume:.24,duration:.12,delay:.12,pan})
    this.tone(510,.19,.07,'triangle',330)
  }

  hitMarker(head=false){
    const ctx=this.output()
    if(!ctx||(!head&&ctx.currentTime<this.markerReady))return
    this.markerReady=ctx.currentTime+.04
    if(head){this.tone(1180,.09,.12,'triangle',60);this.tone(1780,.07,.06,'sine',120)}
    else this.tone(760,.055,.07,'square',-20)
  }

  step(crouched=false){
    const index=this.stepIndex++
    this.cue({filter:crouched?420:700,volume:crouched?.075:.13,duration:.045,detune:(index&1)?-80:40,pan:(index&1)?-.13:.13})
    this.tone(crouched?74:92,.045,crouched?.035:.065,'triangle',(index&1)?-12:12)
  }

  jump(){this.cue({filter:1150,volume:.12,duration:.08,detune:260});this.tone(190,.12,.06,'sine',120)}
  land(){this.cue({filter:360,volume:.2,duration:.12,detune:-80});this.tone(58,.1,.1,'sine')}
  reloadStart(){this.cue({filter:1650,volume:.12,duration:.06,detune:180})}
  snapLoad(){
    this.cue({filter:3790,volume:.22,duration:.043,detune:250})
    this.cue({filter:1820,volume:.17,duration:.052,delay:.036,detune:-160})
  }
  reloadEnd(){this.tone(640,.09,.08,'square');this.cue({filter:2100,volume:.1,duration:.05,detune:240})}
  hurt(pan=0){
    this.cue({filter:430,volume:.26,duration:.11,detune:-260,pan:pan*.72})
    this.cue({filter:1820,volume:.15,duration:.053,pan})
  }
  kill(head=false){
    this.tone(head?680:420,.1,.08,'triangle',head?80:0)
    this.cue({filter:head?2940:1550,attack:.001,delay:.024,duration:.086,volume:head?.24:.16})
  }
  streak(count:number){
    if(count<3)return
    const base=Math.min(980,520+count*42)
    this.tone(base,.08,.075,'square',count*8)
    this.tone(base*1.5,.12,.06,'triangle',count*5)
  }

  dispose(){
    try{void this.context?.close()}catch{}
    this.context=undefined;this.master=undefined;this.noise=undefined;this.reports.clear()
  }
}
