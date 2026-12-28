import { FLOOR_HEIGHT } from './constants';
import { resolveCirclePin, resolveCircleSegment } from './geometry';
import type { FloorDef, FloorRuntime, Marble, Pin, Segment, SimEvent, UpperTemplateId } from './types';
import type { GateContext, MarbleFloorStepResult } from './gates';

export const TRAP_NAMES = {
  switches: '双钥回路',
  polarity: '磁极互换',
  shutters: '交替拦截',
  fold: '回环传送',
} as const;

export const TRAP_HINTS = {
  switches:'在 6 秒内点亮左右两枚金色开关，打通中路并让底闸停机 3 秒。',
  polarity:'蓝色磁极吸球，红色磁极推球。极性会反转，重钢球更稳。',
  shutters:'蓝色虚线是通路，黄灯亮起即将换边。用时空缓滞延长窗口。',
  fold:'红环把球送回上层钉阵，蓝环直达下方。每颗球每层最多传送一次。',
};
export type TrapName = keyof typeof TRAP_NAMES;
export function isTrap(name:UpperTemplateId):name is TrapName {
  return name in TRAP_NAMES;
}

export function addTrapGeometry(name:TrapName,top:number,pins:Pin[],rails:Segment[]){
  const peg=(x:number,y:number,r=7,bumper=false)=>pins.push({x,y:y+top,r,kind:bumper?'bumper':'peg',restitution:bumper?0.94:0.72});
  const ramp=(x:number,y:number,x2:number,y2:number)=>rails.push({
    x1:x,y1:y+top,x2,y2:y2+top,kind:'chute',thickness:5,restitution:0.58,
  });
  for(const s of [-1,1]){
    const side=(x:number)=>240+s*x;
    peg(side(144),119);
    peg(side(67),145);
    if(name==='switches'){
      ramp(side(205),202,side(151),238);
      ramp(side(136),305,side(52),352);
      peg(side(61),233);
      peg(side(186),348,12,true);
    }else if(name==='shutters'){
      ramp(side(6),187,side(78),246);
      ramp(side(212),198,side(165),254);
      peg(side(41),303,12,true);
      ramp(side(192),347,side(106),388);
    }else if(name==='polarity'){
      peg(side(180),208);
      peg(side(42),231);
      ramp(side(207),327,side(156),368);
      peg(side(79),375,11,true);
    }else{
      ramp(side(22),189,side(93),231);
      peg(side(170),233,13,true);
      peg(side(54),301);
      ramp(side(196),335,side(111),372);
    }
  }
}

export const TRAP_Y=270;
export const SWITCH_TIME=6;
export const trapX=(i:number)=>i===0?120:360;
export function trapCycle(def:FloorDef){
  return Math.max(1.12,2.12-(def.floorIndex-6)*0.018)*(def.mutators.includes('fast_cycle')?0.85:1);
}
export function trapDisabled(rt:FloorRuntime,ctx:Pick<GateContext,'feverActive'|'demolitionActive'>){
  return rt.slotShutdownTimer>0 || rt.empStunTimer>0 || ctx.feverActive || ctx.demolitionActive;
}

// The V-shaped pocket has no other exit. Vent briefly at the end of a cycle
// even if the final ball is stranded and the second key can no longer be hit.
export const reliefOpen=(rt:FloorRuntime)=>rt.trapPhase>=1.82;

export function tickTrap(def:FloorDef,rt:FloorRuntime,ctx:GateContext,dt:number){
  if (rt.switchTimer>0) {
    rt.switchTimer=Math.max(0,rt.switchTimer-dt);
    if (rt.switchTimer===0) rt.switchMask=0;
  }
  if(trapDisabled(rt,ctx)) return;
  const speed = ctx.rootProtocol==='express'?0.55:ctx.rootProtocol==='fission'?1.2:1;
  rt.trapPhase=(rt.trapPhase+dt*(ctx.slowMoActive?0.4:1)*speed/trapCycle(def))%2;
}

function shutter(m:Marble,rt:FloorRuntime,y:number,x:number,radius:number,result:MarbleFloorStepResult) {
  if(Math.abs(m.x-x)>radius+m.r+6 || Math.abs(m.y-y)>m.r+6)return;
  if(m.type==='phase' && (!m.phaseUsedOnFloor || m.phasedObstacleId===31)) {
    m.phaseUsedOnFloor=true;
    m.phasedObstacleId=31;
    return;
  }
  const hit=resolveCircleSegment(m,{x1:x-radius,x2:x+radius,y1:y,y2:y,kind:'gate',thickness:5,restitution:0.66});
  if(!hit.hit || hit.impactSpeed<35) return;
  if(m.type==='emp')result.triggerEmp=true;
  result.tiltGain+=1;
  // Shed to the open lane even on an exactly vertical approach.
  m.vx+=x===240?(m.x<x?-95:95):(x<240?-125:125);
  if(rt.switchMask!==0 && x===240) m.vy=Math.min(m.vy,-210);
}

export function applyTrap(m:Marble,def:FloorDef,rt:FloorRuntime,ctx:GateContext,dt:number,result:MarbleFloorStepResult,events:SimEvent[]) {
  const top=(def.floorIndex-1)*FLOOR_HEIGHT;
  const y=top+TRAP_Y;
  if(Math.abs(m.y-y)>135 || trapDisabled(rt,ctx))return;
  const alt=rt.trapPhase>=1?1:0;
  const t=def.upperTemplate;
  if(t==='shutters'){
    shutter(m,rt,y,trapX(alt),48,result);
    return;
  }
  if(t==='switches'){
    if(!reliefOpen(rt)) shutter(m,rt,top+352,240,54,result);
    for(let i=0;i<2;i++){
      const x=trapX(i);
      const hit=resolveCirclePin(m,{x,y,r:18,kind:'peg',restitution:0.9});
      if(!hit.hit || (rt.switchMask & (1<<i)))continue;
      rt.switchTimer=SWITCH_TIME;
      rt.switchMask|=1<<i;
      const complete=rt.switchMask===3;
      if(complete){
        rt.slotShutdownTimer=3;
        rt.switchTimer=0;
        rt.switchMask=0;
      }
      result.skillCharge+=complete?4:1;
      result.creditUnits+=complete?0.8:0.1;
      events.push({type:'trap',floor:m.floor,x,y,action:complete?'unlocked':'key'});
    }
    return;
  }
  for(let i=0;i<2;i++){
    const x=trapX(i);
    const dx=m.x-x,dy=m.y-y;
    const d2=dx*dx+dy*dy;
    if(t==='polarity' && d2<108*108) {
      const d=Math.sqrt(d2)||1;
      const strength=(i===alt? -1370:1950)*(1-d/108)/m.mass;
      m.vx+=strength*dt*dx/d;
      m.vy+=strength*dt*dy/d*0.55;
      const hit=resolveCirclePin(m,{x,y,r:19,kind:'peg',restitution:0.93});
      if(hit.hit && hit.impactSpeed>30) {
        if(m.type==='emp')result.triggerEmp=true;
        m.vx+=(dx<0?-1:1)*95;
      }
    }
    if(t==='fold' && d2<31*31 && m.portalFloor!==m.floor){
      const loop=i===alt;
      m.portalFloor=m.floor;
      m.x=480-x;
      m.y=top+(loop?98:398);
      m.vy=loop?90:220;
      m.vx=(i===0?-1:1)*(loop?105:150);
      if(loop)result.tiltGain+=3;
      else result.skillCharge+=2;
      events.push({type:'trap',floor:m.floor,x,y,action:loop?'return':'skip'});
      return;
    }
  }
}

export function bossStage(rt:FloorRuntime) {
  if(rt.bossDefeated || rt.bossHp>rt.bossMaxHp*0.62) return 1;
  return rt.bossHp>rt.bossMaxHp*0.25?2:3;
}

export function armorSpeed(rt:FloorRuntime,ctx:GateContext) {
  const stage=bossStage(rt);
  const speed=rt.empStunTimer>0?0:ctx.slowMoActive?0.45:1;
  return {
    outer:speed*(stage===1?1.15:stage===2?-1.48:1.85),
    inner:speed*(stage===1?-1.65:stage===2?1.22:-2.08),
  };
}
