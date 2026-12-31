import {colors,guns,money,playTime,weapons} from '../catalog'
import {initialOptions,stats,type Options,type Profile} from '../profile'
import {caseLimit,modeIds,modes,skins,unseal} from '../operations'
import {clockLabel,stageCount} from '../campaign'
import {mountSight} from './aim'
import {bindingPanel} from './bindings'
import {preview,detachPreview} from './viewer'
import {$} from './lobby'
export const hex=(n:number)=>'#'+n.toString(16).padStart(6,'0')
const header=(label:string)=>`<div class="panel-head"><h2>${label}</h2><button data-dismiss>关闭　×</button></div>`
const close=(dlg:HTMLDialogElement)=>{dlg.querySelector<HTMLButtonElement>('[data-dismiss]')!.onclick=()=>dlg.close()}
export function options(p:Profile,save:()=>void){
 const dlg=$<HTMLDialogElement>('settings'),o=p.opts
 const sliders:[keyof Options,string,number,number,number][]=[
  ['sensitivity','鼠标灵敏度',.2,3.5,.05],['fov','视野角度',60,105,1],['shake','受击震动',0,1,.05],['volume','战场音量',0,1,.01]
 ]
 const flags:[keyof Options,string][]=[['numbers','伤害数字'],['motion','镜头晃动'],['flash','受击闪光'],['invert','反转纵轴'],['autoReload','空匣换弹'],['radar','满级雷达'],['toggleAim','切换瞄准'],['chat','机兵通讯'],['weather','环境粒子'],['fps','显示帧率']]
 function format(id:keyof Options){return id==='fov'?o.fov+'°':id==='sensitivity'?o.sensitivity.toFixed(2):Math.round(Number(o[id])*100)+'%'}
 dlg.innerHTML=header('作战设置')+`<div class="aim-tabs">
    <button id="aim-sight-tab" aria-controls="aim-lab">准星调校</button>
    <button id="aim-controls-tab" aria-controls="aim-controls">操作与画面</button>
    <button id="aim-keys-tab" aria-controls="aim-keys">按键绑定</button></div>
    <div id="aim-lab"></div>
    <div id="aim-keys" hidden></div>
    <div id="aim-controls" hidden>
      <div class="sliders">${sliders.map(([id,label,min,max,step])=>`<label>${label}<output>${format(id)}</output><input type="range" data-slider="${id}" min="${min}" max="${max}" step="${step}" value="${o[id]}"></label>`).join('')}</div>
      <div class="switch-list">${flags.map(([id,label])=>`<label><input type="checkbox" data-opt="${id}" ${o[id]?'checked':''}>${label}</label>`).join('')}</div>
      <div class="comfort-bar"><button type="button" id="comfort-mode" class="secondary">防眩晕舒适模式</button><span id="comfort-note">宽视野 84°，关闭镜头晃动、受击震动/闪光与环境粒子</span></div>
      <div class="key-hints">疾跑后按蹲下滑铲，跳跃或后退可中断。换弹条进入绿区时再按换弹键可加速，每次装填有一次机会。按住近战重击，背刺伤害 ×3。<br>数字键 / 滚轮切枪　按住 Tab 查看计分板　M 开关地图　B 强化　P 暂停　远征和突围按 1–3 选强化</div>
    </div>
    <div class="panel-actions"><button id="defaults"></button><button id="done-settings" class="primary">完成</button></div>`
 close(dlg)
 const lab=mountSight($('aim-lab'),o),controls=$('aim-controls')
 const keys=$('aim-keys'),bindings=bindingPanel(keys,p.bindings,save)
 function switchTab(sight:boolean,binding=false){
   bindings.cancel()
   $('aim-lab').hidden=!sight;controls.hidden=sight||binding;keys.hidden=!binding
   $('aim-sight-tab').setAttribute('aria-pressed',String(sight))
   $('aim-controls-tab').setAttribute('aria-pressed',String(!sight&&!binding))
   $('aim-keys-tab').setAttribute('aria-pressed',String(binding))
   $('defaults').textContent=binding?'重置按键':sight?'重置准星':'重置操作与画面'
 }
 $('aim-sight-tab').onclick=()=>switchTab(true)
 $('aim-controls-tab').onclick=()=>switchTab(false)
 $('aim-keys-tab').onclick=()=>switchTab(false,true)
 $('defaults').onclick=()=>{
   if(!keys.hidden){bindings.reset();return}
   if(controls.hidden){lab.reset();return}
   for(const input of controls.querySelectorAll<HTMLInputElement>('[data-opt],[data-slider]')){
     const id=(input.dataset.opt??input.dataset.slider) as keyof Options
     Object.assign(o,{[id]:initialOptions[id]})
     if(input.dataset.opt)input.checked=Boolean(o[id])
     else{input.value=String(o[id]);input.previousElementSibling!.textContent=format(id)}
   }
 }
 $('done-settings').onclick=()=>dlg.close()
 $('comfort-mode').onclick=()=>{
   Object.assign(o,{fov:84,motion:false,shake:0,flash:false,weather:false,aimDot:Math.max(2,o.aimDot)})
   for(const input of controls.querySelectorAll<HTMLInputElement>('[data-opt],[data-slider]')){
     const id=(input.dataset.opt??input.dataset.slider) as keyof Options
     if(input.dataset.opt)input.checked=Boolean(o[id])
     else{input.value=String(o[id]);input.previousElementSibling!.textContent=format(id)}
   }
   $('comfort-note').textContent='已启用防眩晕：宽视野 84°、关闭晃动/震动/闪光/粒子'
   save()
 }
 for(const el of controls.querySelectorAll<HTMLInputElement>('[data-slider]'))el.oninput=()=>{
   const id=el.dataset.slider as keyof Options
   Object.assign(o,{[id]:Number(el.value)});el.previousElementSibling!.textContent=format(id)
 }
 for(const el of controls.querySelectorAll<HTMLInputElement>('[data-opt]'))el.onchange=()=>Object.assign(o,{[el.dataset.opt!]:el.checked})
 switchTab(true);dlg.onclose=()=>{bindings.dispose();lab.dispose();save()};dlg.showModal()
}
export function profilePanel(p:Profile){
 const dlg=$<HTMLDialogElement>('profile-panel'),h=stats(p)
 $('career-stats').innerHTML=`<div class="profile-meta"><strong>${h.kills} 击杀</strong><span>${h.headshots} 爆头　·　最高 ${h.best} 连杀</span><span>累计赏金　${money(p.earned)}</span><span>实战　${playTime(h.seconds)}</span></div>
 <div class="profile-record labels"><b>模式</b><span>完赛</span><span>胜场</span><span>最高击杀</span><span>最高收入</span></div>
 ${modeIds.filter(id=>id!=='range').map(id=>{const r=p.ops.records[id];return `<div class="profile-record"><b>${modes[id].name}</b><span>${r?.plays??0}</span><span>${id==='endless'?'—':r?.wins??0}</span><span>${r?.best??0}</span><span>${money(r?.bestPay??0)}</span></div>`}).join('')}
 <p>武器击杀　${weapons.filter(id=>p.owned.includes(id)||p.weaponKills[id]).map(id=>guns[id].code+' ×'+(p.weaponKills[id]??0)).join('　')}　近战 ×${p.ops.blade}　战术配合 ×${p.ops.field.explosive}</p>
 <p>接力最快　${p.ops.field.bestRelay?(p.ops.field.bestRelay/1000).toFixed(1)+' 秒':'—'}　　突围最快　${p.ops.field.bestSiege?(p.ops.field.bestSiege/1000).toFixed(1)+' 秒':'—'}　　击破首领并通关　${p.ops.field.cleared} 次</p>
 <p>战区远征　${p.campaign.cleared} / ${stageCount} 关　·　S 级 ${p.campaign.ratings.filter(s=>s===3).length} 关　·　${p.campaign.first?'首次全通':'主线作战'} ${clockLabel(p.campaign.first||p.campaign.seconds)}</p>
 <small>主线每段自动保存。重打保留最高评级，不覆盖主线检查点。${p.campaign.first?'已完成巡猎 '+p.campaign.patrols+' 次。':''}</small>`
 close(dlg);dlg.showModal()
}
export function cases(p:Profile,save:()=>void){
 const dlg=$<HTMLDialogElement>('cases'),c=p.ops
 let chosen=c.paint>=0?c.paint:c.skins.at(-1)??0
 let received:number[]=[]
 function draw(){
  const skin=skins[chosen],owned=c.skins.includes(chosen)
  const complete=c.skins.length===skins.length
  dlg.innerHTML=header('涂装补给')+`<div class="case-body"><div class="case-meta"><span>已收藏　<b>${c.skins.length} / ${skins.length}</b></span><span>库存　<strong>${c.cases} 箱</strong></span></div>
  <div id="case-preview" class="turntable" style="--accent:${hex(skin.accent)}"><small>${guns[p.gun].code}　/　拖动旋转</small><b>${skin.name}</b></div>
  <div class="case-choice">${skins.map((s,i)=>`<button data-paint="${i}" aria-pressed="${chosen===i}" class="${c.skins.includes(i)?'found':''} ${received.includes(i)?'new-paint':''}" style="--plate:${hex(s.plate)};--accent:${hex(s.accent)};--ink:${hex(s.ink)}"><i></i><b>${s.name}</b><small>${c.paint===i?'已装备':received.includes(i)?'新获得':c.skins.includes(i)?'已拥有':'预览'}</small></button>`).join('')}</div>
  <div class="case-note">${received.length?'获得　'+received.map(i=>skins[i].name).join('、'):complete?'已集齐本系列涂装。':c.skins.length+c.cases>=skins.length?'开启库存即可集齐本系列。':!c.first?'首次打完一场有击杀的正式对局，必得 1 箱。':'正式击杀有 6.5% 概率掉落，最迟再击杀 '+(caseLimit-c.dry)+' 人获得。'}　开箱不重复，涂装适用于全部枪械。</div>
  <div class="panel-actions"><button class="secondary" id="wear" ${!owned||c.paint===chosen?'disabled':''}>${c.paint===chosen?'已装备':owned?'装备此涂装':'尚未获得'}</button><button id="case-all" ${c.cases<2?'hidden':''}>全部开启</button>
  <button class="primary" id="case-open" ${c.cases?'':'disabled'}>${complete?'已集齐':c.cases?'开启 1 箱':'暂无涂装箱'}</button></div></div>`
  close(dlg)
  if(!dlg.open)dlg.showModal()
  preview($('case-preview'),p.gun,skin.accent,skin)
  for(const b of dlg.querySelectorAll<HTMLButtonElement>('[data-paint]'))b.onclick=()=>{chosen=Number(b.dataset.paint);draw()}
  $('wear').onclick=()=>{if(owned){delete p.livery;c.paint=chosen;received=[];save();draw()}}
  function open(n:number){
   received=[]
   for(let j=0;j<n;j++){
     const id=unseal(c);if(id===undefined)break
     chosen=id;received.push(id)
   }
   save();draw()
   if(p.opts.motion)$('case-preview').animate([{opacity:.35,transform:'scale(.96)'},{opacity:1,transform:'scale(1)'}],{duration:350,easing:'ease-out'})
  }
  $('case-open').onclick=()=>open(1);$('case-all').onclick=()=>open(c.cases)
 }
 dlg.onclose=()=>{detachPreview();save()}
 draw()
}
