import * as THREE from 'three'
import {Forge,meshOf,child,smooth,paint,clearModel} from './actorForge'
import {assemble,specs,finish,type WeaponId} from './actorGuns'

export type ViewState = {
  dt:number; time:number; move:number; phase:number; ads:number; kick:number
  reload:number; swap:number; swayX:number; swayY:number; air:number
  serial?: number; cycle?:number; roll?:number; slide?:number; cover?:number
}
const {void:gap,black,rubber,dark,ink,silver,porcelain:white}=finish
const zaxis = new THREE.Vector3(0,0,1)
const mix=(a:number,b:number,t:number)=>a+(b-a)*t

// The view rig owns the front half of the depth range. This preserves
// occlusion between fingers, receiver, bolt and sights without a second
// scene render, while solid world geometry can no longer bisect the gun.
function foreground(mat:THREE.MeshPhongMaterial){
  const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'/view'
  mat.onBeforeCompile=(shader,renderer)=>{
    compile.call(mat,shader,renderer)
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n gl_Position.z = .5 * (gl_Position.z - gl_Position.w);')
  }
}

/** A separate cuff joint keeps the arm connected when the support hand leaves the forend. */
function sleeve(s:number,c:number) {
  const f=new Forge()
  f.hull('z',[[-11,65,63,0,0,18],[43,82,75,0,0,19],[147,99,96,0,0,23],[310,122,112,0,0,28]],black)
  for(let k=0;k<4;k++) {
    const z=12+8*k
    f.hull('z',[[z,82+k,76+k,0,0,18],[z+4,84+k,78+k,0,0,18]],k===3?c:dark)
  }
  f.hull('z',[[46,93,87,0,0,18],[59,98,92,0,0,21],[96,101,93,0,0,22],[108,92,87,0,0,20]],white)
  f.hull('z',[[57,100,94,0,0,19],[75,101,96,0,0,19]],gap)
  f.hull('z',[[62,101,95,0,0,19],[69,102,97,0,0,19]],c,.08)
  f.box(0,46,76,56,12,47,black,4)
  f.box(0,53,76,43,4,30,dark,1)
  for(let k=0;k<3;k++) f.box(-12+12*k,55,76,6,2,18,c,.6,0,-.26,0,.4)
  f.hull('z',[[104,93,83,0,3,17],[127,113,102,0,3,22],[237,127,111,0,4,25],[275,125,113,0,4,26],[292,111,96,0,4,24]],white)
  f.panel('y',59,7,[[-32,145],[-15,126],[26,127],[35,235],[14,258],[-30,242]],silver)
  f.panel('y',64,5,[[-18,146],[-1,136],[17,143],[20,224],[0,239],[-18,224]],dark)
  f.box(0,67,186,7,2,70,c,.5)
  for(let k=0;k<3;k++) f.box(s*50,12,143+20*k,12,61,9,black,2,.32)
  f.hull('z',[[246,129,116,0,4,25],[257,129,116,0,4,25]],c)
  f.hull('z',[[292,120,112,0,4,23],[362,129,121,0,4,26]],rubber)
  return f
}

/** Strong hand wraps the grip; the index is separate inside the trigger guard. */
function strongHand(c:number) {
  const f=new Forge()
  f.hull('y',[[-149,59,57,34,40,15],[-122,59,79,35,26,18],[-80,58,84,35,14,17],[-54,41,65,42,11,15]],rubber)
  f.rod([38,-100,39],[39,-119,85],36,black,10,34)
  f.box(58,-100,18,21,64,64,dark,8,-.19)
  f.box(66,-97,15,12,49,43,silver,5,-.21)
  f.box(72,-99,15,4,32,8,c,1,-.18)
  f.box(38,-112,67,48,39,20,dark,7,.16,-.2,-.05)
  f.box(39,-112,76,32,22,7,black,2,.16,-.2,-.05)
  for(let k=0;k<2;k++) f.box(33+10*k,-111,81+k*1.6,5,12,3,c,1,.16,-.2,-.32)
  for(let k=0;k<3;k++){
    const y=-81-21*k,z=-25+5*k
    f.rod([44,y,z+13],[25,y,z-7],12.5,black,8,11)
    f.rod([24,y,z-7],[-8,y,z-8],11.7,rubber,8,10.4)
    f.rod([-4,y,z-8],[-21,y,z],10.5,dark,8,9.8)
    f.box(42,y,z+4,14,15,19,ink,3,0,.55)
  }
  f.rod([45,-59,3],[40,-54,-30],13,black,9,11)
  f.rod([40,-54,-30],[23,-54,-47],11,rubber,8,10)
  f.rod([23,-54,-47],[5,-54,-46],10,dark,8,8)
  f.rod([32,-91,56],[-12,-73,50],16,black,9,14)
  f.rod([-12,-73,50],[-28,-59,5],14,ink,9,12)
  f.rod([-28,-59,5],[-27,-54,-18],12,rubber,9,10)
  return f
}

/** Palm and curled fingers are built around the actual section of each handguard. */
function supportHand(id:WeaponId,c:number) {
  const f=new Forge()
  const pistol=id==='pistol'
  if(pistol) {
    f.rod([-55,-127,12],[-41,-97,-27],33,black,9,35)
    f.hull('y',[[-148,58,60,-36,-7,16],[-115,65,77,-39,-13,17],[-78,48,72,-45,-18,15]],rubber)
    f.box(-65,-111,-18,19,58,59,dark,7,-.17)
    f.box(-53,-120,28,32,30,16,ink,4,.28,.48,-.07)
    f.box(-49,-119,36,19,9,4,c,1,.28,.48,-.07)
    f.box(-73,-111,-16,8,40,38,ink,3,-.14)
    for(let i=0;i<3;i++){
      const y=-82-i*20,z=-48+i*5
      f.rod([-42,y,z+9],[-19,y,z-9],12.4,black,8,11.3)
      f.rod([-20,y,z-8],[14,y,z-8],11.3,rubber,8,11)
      f.rod([14,y,z-8],[40,y,z+6],11,dark,8,9.6)
      f.box(-40,y,z+4,15,15,19,ink,2.5,0,-.6)
    }
    f.rod([-48,-95,9],[-39,-72,-31],15,dark,8,13)
    f.rod([-39,-72,-31],[-28,-58,-60],13,rubber,8,10.5)
    f.box(-76,-111,-15,3,7,28,c,.7,.25)
    return f
  }
  const width=id==='lmg'?50:id==='shotgun'||id==='rail'||id==='burst'?43:36
  const h=id==='shotgun'?69:id==='lmg'?69:id==='rail'?47:id==='burst'?82:id==='smg'?59:53
  f.hull('x',[[-90,59,59,38,-h-44,13],[-63,82,74,19,-h-27,15],[-31,88,61,5,-h-20,14],[0,78,37,0,-h-17,12]],rubber)
  f.rod([-73,-h-40,34],[-39,-h-6,11],31,black,10,30)
  f.box(-66,-h-26,1,34,47,79,dark,8,.05,-.1,.21)
  f.box(-80,-h-23,1,12,33,54,ink,4,0,-.1,.21)
  f.box(-86,-h-23,5,4,9,36,c,1,0,-.1,.21)
  for(let i=0;i<4;i++){
    const z=-33+i*21
    const k=3*Math.abs(i-1.5)
    f.rod([-27,-h-15,z],[18,-h-18+k,z+1],12,black,9,11)
    f.rod([17,-h-18+k,z+1],[width+7,-h+2,z+3],11.3,rubber,9,10.8)
    f.rod([width+7,-h+2,z+3],[width+8,-h+29-k,z+1],11,dark,8,9.8)
    f.rod([width+8,-h+29-k,z+1],[width-1,-h+43-k,z],10.3,black,8,9)
    f.box(width+16,-h+11,z+2,7,16,12,ink,2)
  }
  // Thumb rides under the side rail rather than occluding the optics.
  f.rod([-width-22,-h-16,23],[-width-15,-h+5,-12],16,ink,9,13.5)
  f.rod([-width-15,-h+5,-12],[-width-12,-h+24,-42],14,dark,9,12.1)
  f.rod([-width-12,-h+24,-42],[-width-9,-h+28,-63],12.4,rubber,9,10.3)
  f.box(-width-25,-h+20,-36,7,14,21,ink,2,.49)
  return f
}

/** A compact rescue blade for the free hand. Connected at the wrist like
 * the rifle, with separate draw, contact and recovery arcs. */
export function createBlade(accent:number){
  const root=new THREE.Group(),hand=child(root),f=new Forge(),mat=paint()
  foreground(mat)
  const wrist=new THREE.Vector3(),axis=new THREE.Vector3()
  const arm=meshOf(sleeve(1,accent),mat)
  root.add(arm);hand.add(meshOf(strongHand(accent),mat))
  f.hull('y',[[-166,29,44,0,12],[-155,39,51,0,10],[-48,33,46,0,4],[-33,38,46,0,4]],dark)
  f.box(0,-159,10,42,12,55,ink,4)
  f.box(0,-150,10,40,5,53,accent,1)
  f.box(0,-33,1,51,13,93,black,5)
  f.box(0,-30,-39,27,13,17,accent,3)
  f.hull('y',[[-28,16,56,0,0,2],[13,14,54,0,0,2],[129,11,42,0,-5,2],[173,8,26,0,-12,2],[217,1,1,0,-24,.1]],silver)
  f.hull('y',[[-22,17,37,0,4,2],[14,16,37,0,4,2],[124,13,26,0,1,2],[190,3,3,0,-15,.5]],ink)
  for(const s of [-1,1]){
    f.panel('x',s*8.65,1.2,[[-10,-22],[13,-22],[13,80],[4,112],[-9,119]],dark)
    f.panel('x',s*9.45,1,[[2,-8],[7,-8],[7,82],[2,95]],accent,.38)
    for(let i=0;i<3;i++)f.box(s*10,6+12*i,-5,1.1,4,10,white,.3,.34)
  }
  hand.add(meshOf(f,mat));root.visible=false
  function update(p:{wind:number;drive:number;recover:number;heavy:boolean}){
    const ready=smooth(0,1,p.wind),cut=smooth(0,1,p.drive),back=smooth(0,1,p.recover)
    const reach=Math.sin(cut*Math.PI*.87)*(1-back)
    const fade=ready*(1-back)
    root.visible=fade>.001
    hand.position.set((p.heavy?.235-.185*cut:.242-.427*cut)+.11*back,
      -.53+.488*fade+(p.heavy?-.01:.032*reach)-.074*cut,-.269-.052*fade-(p.heavy?.295:.143)*reach)
    hand.rotation.set(-.53-(p.heavy?1.04:.52)*cut,.34+.68*cut,-.36+(p.heavy?.32:1.11)*cut,'YXZ')
    wrist.set(.039,-.119,.08).applyQuaternion(hand.quaternion).add(hand.position)
    arm.position.copy(wrist);axis.set(.326,-.396,-.098).sub(wrist)
    arm.scale.z=axis.length()/.324;arm.quaternion.setFromUnitVectors(zaxis,axis.normalize())
    return fade
  }
  return {root,update,dispose:()=>clearModel(root,mat)}
}

/** Detached cases fly in camera space so recoil never pulls them back into the action. */
function ejection(id:WeaponId,root:THREE.Group,mat:THREE.Material) {
  const pump=id==='shotgun',small=id==='pistol'||id==='smg'
  const r=pump?10:small?5.5:6.8,len=pump?57:small?19:34
  const f=new Forge()
  f.rod([0,0,-len*.48],[0,0,len*.5],r,pump?finish.red:finish.brass,10)
  f.rod([0,0,len*.2],[0,0,len*.54],r+.35,finish.copper,10)
  f.rod([0,0,len*.44],[0,0,len*.57],r+.95,finish.brass,10)
  f.rod([0,0,len*.57],[0,0,len*.60],r*.46,dark,8)
  f.rod([0,0,-len*.55],[0,0,-len*.47],r*.87,gap,10)
  f.ring(0,0,-len*.54,1.4,r,r*.8,pump?finish.red:finish.brass,gap,10)
  const geom=f.geometry()
  const cases=Array.from({length:3},()=>{
    const model=new THREE.Mesh(geom,mat)
    model.visible=false
    root.add(model)
    return {model,pos:new THREE.Vector3(),vel:new THREE.Vector3(),age:0,spin:0}
  })
  let index=0,prev=0,serial=0
  const rotation=new THREE.Quaternion(),angles=new THREE.Euler()
  return (s:ViewState,inverse:THREE.Quaternion)=>{
    const k=s.kick
    const fired=s.serial===undefined?k>.25&&k-prev>.12:s.serial!==serial&&s.serial>0
    serial=s.serial??0
    if(s.reload<=0&&s.swap<.1&&fired) {
      const next=cases[index%cases.length]
      index++
      const vary=Math.sin(index*2.35)
      next.model.visible=true
      next.pos.set(small?.024:.035,small?.012:.024,id==='pistol'?-.045:-.088).applyQuaternion(root.quaternion).add(root.position)
      next.vel.set(1.44+vary*.26+(pump?.29:0),1.37+vary*.36,.39+vary*.16)
      next.spin=23+8*vary
      next.age=0
    }
    prev=k
    for(const item of cases) {
      if(!item.model.visible) continue
      const dt=Math.min(.05,s.dt)
      item.age+=dt
      if(item.age>.37||s.swap>.6||item.pos.z>-.05) {item.model.visible=false;continue}
      item.pos.addScaledVector(item.vel,dt)
      item.vel.y-=9.81*dt
      item.model.position.copy(item.pos).sub(root.position).applyQuaternion(inverse)
      const spin=item.age*item.spin
      rotation.setFromEuler(angles.set(spin*.76,spin,spin*1.55))
      item.model.quaternion.copy(inverse).multiply(rotation)
    }
  }
}

export function createViewWeapon(id:WeaponId,accent:number,camo?:import('./actorGuns').Camo) {
  const gun=assemble(id,accent,true,camo)
  const {root,muzzle,mat}=gun,p=specs[id]
  foreground(mat)
  const pistol=id==='pistol',bull=id==='burst',pump=id==='shotgun'
  const heavy=id==='lmg'||id==='cannon'
  const left=child(root),right=child(root)
  right.add(meshOf(strongHand(accent),mat))
  left.add(meshOf(supportHand(id,accent),mat))
  const lArm=meshOf(sleeve(-1,accent),mat),rArm=meshOf(sleeve(1,accent),mat)
  root.add(lArm,rArm)
  const shells=id==='rail'?null:ejection(id,root,mat)
  const wrist=pistol?new THREE.Vector3(-.054,-.126,.011):new THREE.Vector3(-.072,id==='rail'?-.09:heavy||pump||bull?-.117:-.097,.035)
  const hand=pistol?0:-p.hand*.001
  const chest=new THREE.Vector3(),delta=new THREE.Vector3()
  const inverse=new THREE.Quaternion()
  const clipShift=new THREE.Vector3()
  const baseX=pistol?.143:heavy?.189:.176
  const baseY=pistol?-.128:id==='rail'?-.194:heavy?-.196:-.166
  const aimHeight=p.sight*.001
  const hold=(mesh:THREE.Mesh,origin:THREE.Vector3,x:number,y:number,z:number)=>{
    // Elbows remain below the camera even as the gun pitches, rolls and swaps.
    delta.set(x,y,z).sub(root.position).applyQuaternion(inverse).sub(origin)
    mesh.position.copy(origin)
    mesh.scale.z=Math.max(.45,delta.length()/.329)
    mesh.quaternion.setFromUnitVectors(zaxis,delta.normalize())
  }
  function update(s:ViewState) {
    const a=s.ads, hip=1-a, m=s.move, t=s.time,k=s.kick,phase=s.phase
    const r=s.reload, rise=smooth(0,.23,r)-smooth(.77,1,r), exit=smooth(.13,.41,r)-smooth(.48,.72,r)
    const fresh=smooth(.42,.53,r)
    const handIn=smooth(.025,.2,r)-smooth(.73,.94,r)
    const slap=smooth(.675,.728,r)-smooth(.728,.81,r)
    const rack=smooth(.735,.793,r)-smooth(.793,.85,r)
    const ease=hip+.043*a
    const bob=Math.sin(phase),lift=Math.cos(2*phase)
    const b=m*ease,drift=(1-m*.6)*ease
    const up=rise+.09*slap,air=s.air*ease,slide=s.slide??0
    const rollR=pistol?-.68:bull?-.72:-.76
    root.position.set(
      baseX*hip + (.0032*b*bob+.0005*drift*Math.sin(1.95*t)) + .007*ease*s.swayX - .014*up + s.swap*.045 - slide*.024,
      mix(baseY,-aimHeight,a) - .0028*b*lift + .0005*drift*Math.cos(t*2.21) - .005*ease*s.swayY + (pistol?.036:.045)*up + .007*slap - s.swap*.306 - .027*air + .006*k*hip - (pistol?.005:pump?.010:0)*k*a,
      -.001*p.hs + a*(pistol?.052:.008) + .0032*b*Math.cos(phase) + .0006*drift*Math.sin(t*2.4)
       + (.046/p.mass**.18)*k - (bull?.093:.012)*up + .014*air + .073*s.swap + slide*.020
    )
    root.rotation.order='YXZ'
    root.rotation.set(
      .026*hip+(.0045*b*lift+.007*air) + ease*.014*s.swayY + k*(pistol?.209:heavy?.069:.093)*mix(1,pistol||pump?.19:.38,a) +
       (pistol?.32:.18)*up - .052*slap - .68*s.swap,
      .069*hip - .007*b*bob - .021*ease*s.swayX + (.31+(bull?.08:0))*up + .012*k + .12*s.swap,
      -.047*hip - .008*b*bob + .009*ease*s.swayX + rollR*up + .03*slap - .04*k*hip - .22*s.swap + (s.roll??0)*.5
    )
    // Bring the stock back and cant the muzzle inwards on approach. The
    // wrist solver below then reconnects the sleeves to the moved hands.
    const tuck=(s.cover??0)*hip*hip*(1-up)*(1-s.swap)
    if(tuck>0){
      root.position.x+=tuck*.018;root.position.y-=tuck*.009;root.position.z+=tuck*.026
      root.rotation.y+=tuck*(pistol?.10:.188)
      root.rotation.x-=tuck*(pistol?.118:.086)
      root.rotation.z-=tuck*.162
    }
    const cycle=s.cycle??k
    gun.bolt.position.z=Math.max(cycle*(pistol?.044:.036),rack*(pistol?.045:.064))
    const pumpWave=pump?(Math.sin(Math.min(1,cycle*1.22)*Math.PI)**2)*.097:0
    gun.fore.position.z=pumpWave
    // The outgoing magazine crosses the crop before the new one enters from the support side.
    clipShift.set(-(.075+.07*fresh)*exit*exit,-(.43+.035*fresh)*exit+.008*slap,(pistol?.018:bull?-.09:-.044)*exit)
    gun.clip.position.copy(clipShift)
    gun.clip.rotation.set(exit*.12,exit*-.12,exit*-.28)
    const magZ=p.mag*.001
    const targetY=pistol?-.057:heavy?-.033:-.027
    left.position.set(
      handIn*(pistol?-.018:-.014) + clipShift.x - .039*Math.sin(handIn*Math.PI),
      handIn*targetY + clipShift.y - .061*Math.sin(handIn*Math.PI),
      mix(hand+pumpWave,magZ+(pistol?0:.011),handIn)+clipShift.z
    )
    left.rotation.set(-.12*handIn+exit*.17,-.29*handIn+exit*.24,-.19*handIn-.22*exit)
    inverse.copy(root.quaternion).invert()
    shells?.(s,inverse)
    chest.copy(wrist).applyQuaternion(left.quaternion).add(left.position)
    hold(lArm,chest,-.196-.026*up,-.445,-.156)
    chest.set(.039,-.119,.08)
    hold(rArm,chest,.291,-.38,-.127)
  }
  update({dt:0,time:0,move:0,phase:0,ads:0,kick:0,reload:0,swap:0,swayX:0,swayY:0,air:0})
  return {root,muzzle,update,dispose:gun.dispose}
}
