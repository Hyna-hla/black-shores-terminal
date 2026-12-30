import {initialSight,type Options} from '../profile'

export const tints=['#d4ff36','#6dffff','#ffffff','#ff87d3','#ffb337','#ff515b']
export const reticles=['标准','中心点','细十字','开口环','宽十字','自定义']
const custom=5
const params=[
  ['aimLength','线长',0,24],['aimWeight','粗细',1,6],['aimGap','间隙',0,20],
  ['aimDot','中心点',0,8],['aimEdge','描边',0,2],['aimAlpha','透明度',2,10]
] as const
type Tuning=Pick<Options,typeof params[number][0]|'aimStyle'>
const classic:Tuning={aimLength:6,aimWeight:2,aimGap:6,aimDot:2,aimEdge:0,aimAlpha:10,aimStyle:0}
const presets:Tuning[]=[
  classic,{...classic,aimLength:0,aimDot:5},{...classic,aimWeight:1,aimLength:10,aimGap:2},
  {...classic,aimGap:6,aimStyle:2},{...classic,aimLength:12,aimGap:10,aimDot:0,aimEdge:1}
]
const tune=(o:Options):Tuning=>presets[o.cross]??o
const tint=(o:Options)=>o.aimColor||tints[o.tint]||tints[0]
// The four original shapes keep their CSS geometry, including the ADS variant.
// Only the custom reticle and the wide preset need pixel-sized variables.
export function reticle(el:HTMLElement,o:Options){
  el.dataset.shape=String(o.cross);el.style.setProperty('--reticle',tint(o))
  if(o.cross<4)return
  const p=tune(o)
  el.dataset.kind=String(p.aimStyle)
  el.style.setProperty('--aim-length',p.aimLength+'px')
  el.style.setProperty('--aim-weight',p.aimWeight+'px')
  el.style.setProperty('--aim-gap',p.aimGap+'px')
  el.style.setProperty('--aim-dot',p.aimDot+'px')
  el.style.setProperty('--aim-edge',p.aimEdge+'px')
  el.style.setProperty('--aim-alpha',String(p.aimAlpha/10))
  el.toggleAttribute('data-no-dot',!p.aimDot)
  el.toggleAttribute('data-no-arms',!p.aimLength||p.aimStyle===2)
}

const cross=(id='')=>`<span class="cross" ${id?'id="'+id+'"':''}><i></i><i></i><i></i><i></i></span>`
// Original vector sight picture. The reticle itself is layered at native HUD size.
const backdrop=`<svg viewBox="0 0 360 176" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<rect width="360" height="176" fill="var(--sky)"/>
<circle cx="282" cy="34" r="19" fill="var(--sun)"/>
<path d="M0 82 43 34 63 52 97 32 169 90 222 46 243 58 279 25 360 86V156H0Z" fill="var(--ridge)"/>
<path d="M50 67 97 32 117 49 102 44 98 50 90 46ZM253 51 279 25 305 45 279 36 275 43 271 39Z" fill="var(--sun)" opacity=".63"/>
<path d="M0 105 94 84 141 91 238 74 360 84V162H0Z" fill="var(--shade)" opacity=".42"/>
<path d="M99 67H264V118H99Z" fill="var(--wall)"/>
<path d="M99 70H264V76H99ZM153 85H208V118H153Z" fill="var(--shade)"/>
<path d="M0 118H360V176H0Z" fill="var(--floor)"/>
<path d="M0 157H360M0 132H360M53 176 138 118M329 176 222 118" stroke="var(--shade)" stroke-width="1.4" opacity=".55"/>
<path d="M130 176 163 118M230 176 197 118" stroke="var(--stripe)" stroke-width="3"/>
<path d="M0 25 119 59V131L0 171Z" fill="var(--front)"/>
<path d="M0 41 119 69V77L0 54Z" fill="var(--stripe)"/>
<path d="M0 65 119 84M0 157 119 125M45 35V157M103 53V136" fill="none" stroke="var(--shade)" stroke-width="4" opacity=".7"/>
<path d="M241 83 360 49V176L241 132Z" fill="var(--side)"/>
<path d="M260 78V139M275 73V145M293 68V152M314 62V160M339 55V169" stroke="var(--shade)" stroke-width="5" opacity=".52"/>
<path d="M240 84 360 50M240 131 360 175" stroke="var(--stripe)" stroke-width="4"/>
<g fill="var(--target)" stroke="var(--shade)" stroke-width="1.4">
<path d="M171 86 174 81H186L189 86V93L184 98H176L171 93Z"/><path d="M165 100 174 97H186L195 100 200 113 193 116 191 123H169L167 116 160 113Z"/></g>
<path d="M173 87H187V91H173ZM174 103H186L180 112Z" fill="var(--visor)"/>
</svg>`

const controls=`<div class="aim-stage">
 <div class="sight-lab">
  <div id="aim-scene" data-scene="0">${backdrop}
   <button id="aim-fire" aria-label="预览射击时的扩散" title="点击预览扩散">${cross('sample-cross')}</button>
   <div class="aim-scenes">${['日照','夜幕','雪地'].map((name,i)=>`<button data-scene-key="${i}" aria-pressed="${!i}">${name}</button>`).join('')}</div>
   <button id="aim-zoom" title="切换实际大小与放大预览" aria-label="放大预览" aria-pressed="false">1×</button>
   <span id="aim-shot-label">点击试射</span>
  </div>
  <div class="aim-presets">${reticles.map((name,i)=>`<button data-shape="${i}"><span>${cross()}</span>${name}</button>`).join('')}</div>
  <div class="aim-colors">${tints.map((c,i)=>`<button data-color="${i}" style="--c:${c}" aria-label="${['黄绿','青','白','粉','橙','红'][i]}色"></button>`).join('')}
   <label class="aim-picker" title="选择任意颜色"><input type="color" id="aim-color" aria-label="自选颜色"><span>自选</span></label>
   <input id="aim-code" aria-label="十六进制颜色" type="text" spellcheck="false" maxlength="7" placeholder="#D4FF36">
  </div>
 </div>
 <div class="sight-tune">
  <div class="aim-kinds">${['十字','T 形','圆环'].map((name,i)=>`<button data-kind-key="${i}">${name}</button>`).join('')}</div>
  <div class="aim-tuning">${params.map(([k,name,min,max])=>`<label><span>${name}</span><input type="range" min="${min}" max="${max}" data-aim="${k}"><output></output></label>`).join('')}</div>
  <label class="aim-dynamic"><input type="checkbox" data-opt="dynamic">动态准星<small>随武器散布变化</small></label>
  <small class="aim-explain">调节形状或参数后，结果保存到「自定义」。</small>
 </div></div>`

export function mountSight(root:HTMLElement,o:Options){
 root.innerHTML=controls
 const one=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!
 const all=(s:string)=>root.querySelectorAll<HTMLButtonElement>(s)
 const scene=one('#aim-scene'),sample=one('#sample-cross')
 const picker=one<HTMLInputElement>('#aim-color'),code=one<HTMLInputElement>('#aim-code')
 const dynamic=one<HTMLInputElement>('[data-opt="dynamic"]')
 function edit(){
  if(o.cross!==custom){Object.assign(o,tune(o));o.cross=custom}
 }
 function sync(){
  const v=tune(o),ring=v.aimStyle===2
  reticle(sample,o)
  dynamic.checked=o.dynamic
  for(const button of all('button[data-shape]')){
    const shape=Number(button.dataset.shape)
    button.setAttribute('aria-pressed',String(shape===o.cross))
    reticle(button.querySelector<HTMLElement>('.cross')!,{...o,cross:shape})
  }
  for(const b of all('[data-kind-key]'))b.setAttribute('aria-pressed',String(v.aimStyle===Number(b.dataset.kindKey)))
  for(const b of all('[data-color]'))b.setAttribute('aria-pressed',String(!o.aimColor&&o.tint===Number(b.dataset.color)))
  picker.value=tint(o);picker.parentElement!.classList.toggle('manual',!!o.aimColor)
  if(document.activeElement!==code)code.value=picker.value.toUpperCase()
  for(const [k,name] of params){
    const input=one<HTMLInputElement>('[data-aim="'+k+'"]')
    input.value=String(v[k]);input.disabled=(k==='aimLength'&&ring)
    input.previousElementSibling!.textContent=k==='aimGap'&&ring?'内半径':name
    input.nextElementSibling!.textContent=input.disabled?'—':k==='aimAlpha'?v[k]*10+'%':!v[k]&&(k==='aimDot'||k==='aimEdge')?'关':v[k]+' px'
  }
  one('#aim-shot-label').textContent=!o.dynamic?'固定准星':!v.aimLength&&!ring?'中心点固定':'点击试射'
 }
 for(const b of all('button[data-shape]'))b.onclick=()=>{o.cross=Number(b.dataset.shape);sync()}
 for(const b of all('[data-kind-key]'))b.onclick=()=>{
   edit();o.aimStyle=Number(b.dataset.kindKey)
   if(o.aimStyle!==2&&!o.aimLength)o.aimLength=6
   sync()
 }
 for(const [k] of params){
   const input=one<HTMLInputElement>('[data-aim="'+k+'"]')
   input.oninput=()=>{
     edit();o[k]=input.valueAsNumber
     // Keep the sight visible when the player drags both sizes to zero.
     if(o.aimStyle!==2&&!o.aimDot&&!o.aimLength){
       if(k==='aimDot')o.aimLength=6
       else o.aimDot=2
     }
     sync()
   }
 }
 for(const b of all('[data-color]'))b.onclick=()=>{o.tint=Number(b.dataset.color);o.aimColor='';sync()}
 picker.oninput=()=>{o.aimColor=picker.value;sync()}
 code.oninput=()=>{
   const rgb=code.value.trim().replace(/^#/,'')
   if(/^[a-f\d]{6}$/i.test(rgb)){o.aimColor='#'+rgb.toLowerCase();sync()}
 }
 code.onblur=()=>{code.value=tint(o).toUpperCase()}
 code.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();code.blur()}}
 for(const b of all('[data-scene-key]'))b.onclick=()=>{
   scene.dataset.scene=b.dataset.sceneKey
   for(const other of all('[data-scene-key]'))other.setAttribute('aria-pressed',String(b===other))
 }
 const zoom=one('#aim-zoom')
 zoom.onclick=()=>{
   const large=scene.classList.toggle('enlarged')
   zoom.setAttribute('aria-pressed',String(large));zoom.textContent=large?'2×':'1×'
 }
 let shot=0
 function cancel(){
   cancelAnimationFrame(shot);sample.style.removeProperty('--gap')
 }
 dynamic.onchange=()=>{cancel();o.dynamic=dynamic.checked;sync()}
 one('#aim-fire').onclick=()=>{
   cancel()
   if(!o.dynamic)return
   const start=performance.now()
   function animate(now:number){
     const t=Math.max(0,(now-start)/520)
     if(t>=1||!sample.isConnected){cancel();return}
     sample.style.setProperty('--gap',Math.round(13*Math.min(1,t*12)*Math.pow(1-t,2))+'px')
     shot=requestAnimationFrame(animate)
   }
   shot=requestAnimationFrame(animate)
 }
 sync()
 return {dispose:cancel,reset:()=>{cancel();Object.assign(o,initialSight);sync()}}
}
