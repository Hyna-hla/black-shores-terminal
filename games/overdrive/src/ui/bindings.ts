import {actions,actionIds,defaultKeys,hintFor,remap,type Action,type Bindings} from '../bindings'

export function bindingPanel(root:HTMLElement,keys:Bindings,save:()=>void){
 const life=new AbortController(),events={capture:true,signal:life.signal}
 let wanted:Action|undefined
 const normal='点击要更改的操作，再按键盘或鼠标键。Esc 取消，退格键恢复该项默认。'
 root.innerHTML='<div class="bind-help" role="status"></div><div class="bind-list"></div>'+
  '<p>锁头键会同时请求自瞄。单独绑定后按住才生效，松开恢复普通瞄准。仍需购买并启用对应强化。</p>'+
  '<p>向前疾跑后按蹲下滑铲，跳跃或后退可中断。默认 Ctrl 也可蹲下。B 打开强化中心，靶场内按 B 轮换联动。P 暂停，Tab 战报。</p>'
 const message=root.querySelector<HTMLElement>('.bind-help')!
 const list=root.querySelector<HTMLElement>('.bind-list')!
 const buttons=actionIds.map(id=>{
   const b=document.createElement('button')
   b.dataset.bind=id
   b.innerHTML='<span>'+actions[id][0]+'</span><kbd></kbd>'
   b.onclick=()=>{wanted=id;render('正在绑定「'+actions[id][0]+'」　按下新键，或 Esc 取消')}
   list.append(b);return b
 })
 function render(note=normal){
   message.textContent=note
   for(const [i,b] of buttons.entries()){
     const id=actionIds[i],on=id===wanted
     b.setAttribute('aria-pressed',String(on))
     b.querySelector('kbd')!.textContent=on?'等待输入…':hintFor(keys,id)
   }
 }
 function capture(e:KeyboardEvent|MouseEvent){
   if(!wanted||root.hidden)return
   e.preventDefault();e.stopImmediatePropagation()
   if(e instanceof KeyboardEvent&&(e.repeat||e.isComposing))return
   const code=e instanceof KeyboardEvent?e.code:'Mouse'+e.button
   if(code==='Escape'){wanted=undefined;render();return}
   const error=remap(keys,wanted,code==='Backspace'?actions[wanted][1]:code)
   if(error){render(error+'　·　Esc 取消');return}
   const note=actions[wanted][0]+'　→　'+hintFor(keys,wanted)+'　·　已保存'
   wanted=undefined;render(note);save()
 }
 // Consume the click following a captured mouse down, even when it lands
 // on another control. Pointer navigation must not dismiss the dialog.
 let captured=false
 window.addEventListener('keydown',capture,events)
 window.addEventListener('mousedown',e=>{
   captured=!!wanted&&!root.hidden
   if(captured)capture(e)
 },events)
 for(const name of ['mouseup','auxclick','click','contextmenu'] as const){
   window.addEventListener(name,e=>{
     if(captured){e.preventDefault();e.stopImmediatePropagation()}
   },events)
 }
 render()
 return {cancel(){wanted=undefined;render()},reset(){Object.assign(keys,defaultKeys());wanted=undefined;render('已恢复默认按键');save()},dispose(){life.abort()}}
}
