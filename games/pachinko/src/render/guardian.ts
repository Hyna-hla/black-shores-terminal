import { formatNumber } from '../ui/format';
import type { FloorRuntime } from '../sim/types';

type Context = CanvasRenderingContext2D;
const TAU = 2*Math.PI;

// A two-piece lacquer mask. Its silhouette is contained by the physical core.
// Reuse the stamped details at every zoom level and animate the face lights only.
const faces = new Map<number, HTMLCanvasElement>();
function mask(stage:number) {
  const cached=faces.get(stage);
  if(cached)return cached;
  const plate=document.createElement('canvas');
  plate.width=plate.height=352;
  const c=plate.getContext('2d')!;
  c.scale(3,3);
  c.translate(176/3,176/3);
  const shape=(d:string,fill:string,outline?:string,line=1)=>{
    const p=new Path2D(d);
    c.fillStyle=fill;
    c.fill(p);
    if(outline){
      c.strokeStyle=outline;
      c.lineWidth=line;
      c.stroke(p);
    }
  };
  const bright=stage===3?'#ffbe4c':stage===2?'#ff637c':'#fb4559';
  const metal=stage===3?'#f0b246':stage===2?'#ff835c':'#ffe6bd';
  const base=c.createRadialGradient(0,-10,0,0,0,54);
  base.addColorStop(0,'#91213b');base.addColorStop(.78,'#220f24');base.addColorStop(1,'#080e23');
  c.beginPath();c.arc(0,0,54,0,TAU);
  c.fillStyle=base;c.fill();
  c.lineWidth=2;c.strokeStyle=bright;c.stroke();
  c.lineWidth=1;c.strokeStyle='#ffc985';
  c.beginPath();c.arc(0,0,50,0,TAU);c.stroke();
  for(let n=0;n<24;n++){
    c.rotate(TAU/24);
    c.fillStyle=n%3?'#f87c5e88':'#ffe5ae';
    c.fillRect(-.8,44,1.6,n%3?3:5);
  }
  c.lineJoin='round';
  for(const sign of [-1,1]){
    c.save();c.scale(sign,1);
    // Ears, brow and cheek guards.
    shape('M0 -31 L13 -26 Q24 -31 31 -43 Q38 -32 34 -12 L42 4 L32 13 L35 20 L16 26 L0 38Z',
      '#771633','#ffc572',1.3);
    shape('M16 -21 L30 -38 L30 -13 L22 -18Z','#241329');
    shape('M21 -22 L29 -33 L27 -19Z',bright);
    shape('M0 -29 L13 -23 L26 -11 L20 -12 L35 -3 L29 11 L16 17 L0 36Z',metal);
    shape('M0 -27 L12 -21 L23 -10 L0 -17Z','#fff6d3');
    shape('M0 -12 L8 -16 L21 -10 L12 -11 L4 -6 L0 7Z',bright);
    shape('M2 5 L17 -5 L37 -7 L31 6 L18 11 L7 9 L2 15Z','#301225');
    shape('M10 13 L25 10 L12 20 L18 13Z','#bb203f');
    shape('M36 4 L47 -4 L42 11 L30 16Z','#c22437','#ffd580',1.2);
    shape('M10 24 L23 17 L32 18 L25 25 L9 30Z','#500e26','#fda74b',1.2);
    shape('M0 7 L7 15 L10 23 L0 32Z','#fff2cb');
    c.restore();
  }
  shape('M0 -36 L7 -23 L0 -14 L-7 -23Z','#b81634','#ffcd6c',1.5);
  shape('M0 -30 L3 -23 L0 -19 L-3 -23Z','#fff8cb');
  shape('M-6 18 Q0 15 6 18 L0 24Z','#36122a');
  faces.set(stage,plate);
  return plate;
}

export function drawGuardian(c:Context,rt:FloorRuntime,stage:number,cx:number,cy:number,warning:boolean){
  c.save();
  c.translate(cx,cy);
  const pulse=(Math.sin(rt.phaseTime*4)+1)*.5;
  const aura=c.createRadialGradient(0,0,48,0,0,79);
  aura.addColorStop(0,warning?'#ffba54c0':'#ff245588');
  aura.addColorStop(1,'#ff254d00');
  c.fillStyle=aura;c.fillRect(-80,-80,160,160);
  c.drawImage(mask(stage),-176/3,-176/3,352/3,352/3);
  for(const side of [-1,1]){
    c.save();
    c.scale(side,1);
    c.fillStyle=warning?'#fff4c5':'#ffcf46';
    c.shadowColor=warning?'#ffb81e':'#ff2147';
    c.shadowBlur=4+4*pulse;
    c.beginPath();c.moveTo(8,4);c.lineTo(30,-3);c.quadraticCurveTo(23,10,8,4);c.fill();
    c.fillStyle='#fff';c.fillRect(17,1,4,3);c.restore();
  }
  const fraction=rt.bossHp/Math.max(1,rt.bossMaxHp);
  const segments=Math.min(24,rt.bossMaxHp);
  c.lineWidth=5;c.lineCap='butt';
  for(let i=0;i<segments;i++){
    const angle=i*TAU/segments-Math.PI*.5;
    c.strokeStyle=i<fraction*segments?(stage===3?'#ff6070':'#ffdb79'):'#50213b';
    c.beginPath();c.arc(0,0,61,angle+.026,angle+TAU/segments-.026);c.stroke();
  }
  c.fillStyle='#130e21';c.strokeStyle='#f4b557';c.lineWidth=1.2;
  c.beginPath();c.roundRect(-32,31,64,19,5);c.fill();c.stroke();
  c.fillStyle='#fff2c5';c.textAlign='center';c.font='bold 14px Consolas, monospace';
  c.fillText('HP '+formatNumber(Math.ceil(rt.bossHp)),0,45,58);
  c.restore();
}
