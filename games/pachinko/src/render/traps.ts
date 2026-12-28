import { reliefOpen, trapDisabled, trapX, TRAP_Y, TRAP_NAMES, isTrap } from '../sim/traps';
import type { FloorDef, FloorRuntime } from '../sim/types';
import { beam } from './cabinet';

export function paintTrap(c:CanvasRenderingContext2D,def:FloorDef,rt:FloorRuntime,top:number,feverActive:boolean,demolitionActive:boolean) {
  const kind=def.upperTemplate;
  if(!isTrap(kind))return;
  const off=trapDisabled(rt,{feverActive,demolitionActive});
  const phase=rt.trapPhase%1;
  const side=rt.trapPhase<1?0:1;
  c.save();
  c.translate(0,top);
  c.textAlign='center';
  c.font='bold 13px "Microsoft YaHei"';
  c.fillStyle=off?'#56ffad':'#f8d28b';
  c.fillText(off?'机关停机':TRAP_NAMES[kind],240,114);
  const bar=(x:number,y:number,half:number,open:boolean)=>{
    if(open){
      c.setLineDash([6,6]);
      c.strokeStyle='#52e6ff';c.lineWidth=2;
      c.beginPath();c.moveTo(x-half,y);c.lineTo(x+half,y);c.stroke();
      c.setLineDash([]);
    }else beam(c,x-half,y,x+half,y,'#ff4269',10);
  };
  if(kind==='switches'){
    bar(240,352,54,off || reliefOpen(rt));
    if(!off) {
      c.fillStyle=reliefOpen(rt)?'#58ffcb':'#ffcc82';
      c.fillRect(186,366,108*Math.min(1,rt.trapPhase/1.82),2);
    }
  }
  if(off){c.restore();return;}
  for(let i=0;i<2;i++){
    const x=trapX(i);
    const alt=side===i;
    let radius=23, color=alt?'#ff5272':'#51dafa',label='';
    if(kind==='shutters') {
      bar(x,TRAP_Y,48,!alt);
      label=alt?'×':'↓';
    }else if(kind==='switches'){
      const on=Boolean(rt.switchMask&(1<<i));
      color=on?'#64ffc1':'#ffcb56';
      radius=18;
      label=on?'✓':(i===0?'L':'R');
    }else if(kind==='polarity'){
      color=alt?'#5dc1ff':'#ff507a';
      radius=19;
      label=alt?'−':'+';
    }else{
      label=alt?'↑':'↓';
      radius=31;
    }
    c.save();
    c.translate(x,kind==='shutters'?TRAP_Y+33:TRAP_Y);
    const halo=c.createRadialGradient(0,0,4,0,0,2*radius);
    halo.addColorStop(0,color+'80');halo.addColorStop(1,color+'00');
    c.fillStyle=halo;
    c.fillRect(-radius*2,-radius*2,radius*4,radius*4);
    c.strokeStyle=color;
    c.lineWidth=2;
    c.fillStyle='#091326';
    c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();c.stroke();
    if(kind!=='switches'||rt.switchTimer>0) {
      const left=kind==='switches'?rt.switchTimer/6:1-phase;
      c.strokeStyle=left<0.2?'#ffcd64':color;
      c.lineWidth=3;
      c.beginPath();c.arc(0,0,radius+6,-Math.PI*.5,-Math.PI*.5+Math.PI*2*left);c.stroke();
    }
    c.fillStyle=color;
    c.font='900 22px Arial, sans-serif';
    c.fillText(label,0,7);
    if(kind==='polarity'||kind==='fold'){
      const reach=kind==='polarity'?108:56;
      for(let j=0;j<3;j++){
        const p=(phase*1.65+j/3)%1;
        const rad=radius+9+(reach-radius-9)*(alt?1-p:p);
        c.globalAlpha=0.5*(1-(rad-radius)/reach);
        c.lineWidth=1.8;
        c.beginPath();c.arc(0,0,rad,0,Math.PI*2);c.stroke();
      }
    }
    c.restore();
  }
  c.restore();
}
