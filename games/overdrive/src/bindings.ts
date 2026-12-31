// Physical inputs map to the same actions used by the simulation. The three
// optional holds narrow the purchased assists. They never grant a level.
export const actions={
 AimHead:['锁头',''],AimTrack:['自瞄',''],AutoTrigger:['自动扳机',''],
 Fire:['射击','Mouse0'],Aim:['开镜','Mouse2'],KeyR:['换弹','KeyR'],
 KeyV:['近战','KeyV'],KeyE:['子弹时间','KeyE'],ShiftLeft:['疾跑 / 推进','ShiftLeft'],
 Space:['跳跃','Space'],KeyC:['蹲下 / 滑铲','KeyC'],KeyQ:['传送','KeyQ'],
 KeyG:['投掷','KeyG'],KeyH:['更换投掷物','KeyH'],KeyF:['检视','KeyF'],
 KeyW:['前进','KeyW'],KeyS:['后退','KeyS'],KeyA:['左移','KeyA'],KeyD:['右移','KeyD']
} as const
export type Action=keyof typeof actions
export type Bindings=Record<Action,string>
export const actionIds=Object.keys(actions) as Action[]
export const validCode=(code:string)=>/^(Key[A-Z]|Control(Left|Right)|Shift(Left|Right)|Alt(Left|Right)|Mouse[0-4]|Space|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Numpad[0-9])$/.test(code)&&!['KeyB','KeyP','KeyT','KeyM'].includes(code)
export const defaultKeys=()=>Object.fromEntries(actionIds.map(id=>[id,actions[id][1]])) as Bindings
export function readKeys(v?:Partial<Bindings>){
 const result=defaultKeys()
 if(!v)return result
 const used=new Set<string>()
 let previousM:Action|undefined
 for(const id of actionIds){
   const code=v[id]??result[id]
   if(code==='KeyM'&&!previousM){previousM=id;continue}
   if(typeof code!=='string'||(!code&&actions[id][1])||code&&(!validCode(code)||used.has(code)))return defaultKeys()
   if(code)used.add(code)
   result[id]=code
 }
 // M used to be assignable. Recover just that action, preserving other
 // custom bindings even if they form a chain of swapped defaults.
 if(previousM){
   let free:string=actions[previousM][1]
   while(free&&used.has(free)){
     const owner=actionIds.find(a=>a!==previousM&&result[a]===free)!
     free=actions[owner][1]
   }
   if(!free&&actions[previousM][1])free=Array.from({length:26},(_,i)=>'Key'+String.fromCharCode(65+i)).find(code=>validCode(code)&&!used.has(code))!
   result[previousM]=free
 }
 return result
}
export function keyLabel(code:string){
 const labels:Record<string,string>={Mouse0:'鼠标左键',Mouse1:'鼠标中键',Mouse2:'鼠标右键',Mouse3:'鼠标侧键 4',Mouse4:'鼠标侧键 5',
   ControlLeft:'左 Ctrl',ControlRight:'右 Ctrl',ShiftLeft:'左 Shift',ShiftRight:'右 Shift',AltLeft:'左 Alt',AltRight:'右 Alt',Space:'空格',
   Backquote:'`',Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/'}
 return labels[code]??code.replace(/^Key/,'').replace('Numpad','数字区 ')
}
export function actionFor(bindings:Bindings,code:string){
 const id=actionIds.find(a=>bindings[a]===code)
 if(id)return id
 if((code==='ControlLeft'||code==='ControlRight')&&bindings.KeyC==='KeyC')return code
 if(code==='ShiftRight'&&bindings.ShiftLeft==='ShiftLeft')return code
 if(/^(Arrow(Up|Down|Right|Left)|Digit[0-9]|Enter|Tab|KeyT|KeyM)$/.test(code))return code
 return ''
}
export const hintFor=(keys:Bindings,id:Action)=>keyLabel(keys[id])||(id==='AimHead'?'跟随自瞄':'按等级触发')
export function remap(keys:Bindings,id:Action,code:string){
 if(!code&&!actions[id][1]){keys[id]='';return ''}
 if(!validCode(code))return '该键已保留，请换一个键'
 const conflict=actionIds.find(a=>keys[a]===code&&a!==id)
 if(conflict)return '已用于「'+actions[conflict][0]+'」，请先改绑该操作'
 keys[id]=code;return ''
}
