import { paintEmblem } from './emblem';
import { FLOOR_HEIGHT, SHAFT_WIDTH } from '../sim/constants';
import type { FloorDef, FloorRuntime } from '../sim/types';

type Ctx = CanvasRenderingContext2D;

export function beam(ctx: Ctx, x1:number, y1:number, x2:number, y2:number, color:string, size:number) {
  ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(x1,y1);
  ctx.lineTo(x2,y2);
  ctx.lineWidth = size + 7;
  ctx.strokeStyle = color+'21';
  ctx.stroke();
  ctx.lineWidth = size + 2;
  ctx.strokeStyle = '#070b23';
  ctx.stroke();
  ctx.lineWidth = size;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = size*0.4;
  ctx.strokeStyle = '#ffffffaa';
  ctx.stroke();
}

function outline(ctx: Ctx, points:number[], color:string, width:number) {
  ctx.beginPath();
  ctx.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2) ctx.lineTo(points[i],points[i+1]);
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.stroke();
}

function light(ctx:Ctx,x:number,y:number,r:number,color:string) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,color.slice(0,7)+'00');
  ctx.fillStyle=g;
  ctx.fillRect(x-r,y-r,r*2,r*2);
}

// Machine artwork has no effect on collision geometry. Cache per palette, not per floor.
export class Cabinet {
  private marks = new Map<boolean, HTMLCanvasElement>();
  private print = new Image();
  public illustrated=true;
  constructor(){
    this.print.src='/prints.webp';
  }
  private skins = new Map<string,HTMLCanvasElement>();

  public paint(ctx: Ctx, def: FloorDef, y: number, fever:boolean, selected:boolean) {
    const accent = fever ? '#ffbf56' : def.biome.primary;
    let skin = this.skins.get(accent);
    if (!skin) {
      skin = document.createElement('canvas');
      skin.width=(SHAFT_WIDTH+100)*2;
      skin.height=FLOOR_HEIGHT*2;
      const painter=skin.getContext('2d')!;
      painter.scale(2,2);
      painter.translate(50,0);
      this.drawSkin(painter,accent,fever?'#ff4b91':def.biome.secondary);
      this.skins.set(accent,skin);
    }
    ctx.drawImage(skin,-50,y,SHAFT_WIDTH+100,FLOOR_HEIGHT);
    if(this.illustrated && this.print.complete && this.print.naturalWidth){
      const idx=(def.floorIndex-1)%4;
      const w=this.print.naturalWidth/2,h=this.print.naturalHeight/2;
      ctx.globalAlpha=def.kind==='boss'?0.17:def.gateType==='slide_gate'?0.58:0.38;
      ctx.drawImage(this.print,(idx%2)*w+4,Math.floor(idx/2)*h+4,w-8,h-8,4,y+6,472,628);
      ctx.globalAlpha=1;
    } else if (def.kind==='normal' && (def.gateType==='slide_gate' || def.gateType==='vortex_holes')) {
      const variant=def.gateType==='vortex_holes';
      let mark=this.marks.get(variant);
      if(!mark) {
        mark=document.createElement('canvas');
        mark.width=960;mark.height=354;
        const layer=mark.getContext('2d')!;
        layer.scale(2,2);layer.translate(0,-377);
        paintEmblem(layer,variant);
        this.marks.set(variant,mark);
      }
      ctx.globalAlpha=0.52;
      ctx.drawImage(mark,0,y+377,480,177);
      ctx.globalAlpha=1;
    }
    if (selected) {
      for (const x of [-19,499]) {
        ctx.fillStyle=accent;
        ctx.fillRect(x-2,y+263,4,110);
        ctx.fillStyle='#fff';
        ctx.fillRect(x-1,y+268,2,100);
      }
    }
  }

  private drawSkin(ctx: Ctx, primary:string, secondary:string) {
    const glass=ctx.createLinearGradient(0,0,0,640);
    glass.addColorStop(0,'#0c1835');
    glass.addColorStop(0.32,'#101335');
    glass.addColorStop(0.67,'#0a0e25');
    glass.addColorStop(1,'#121332');
    ctx.fillStyle=glass;
    ctx.fillRect(0,0,480,640);
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,480,640);ctx.clip();
    light(ctx,240,96,300,primary+'14');
    light(ctx,240,620,250,secondary+'14');
    for(let x=0;x<480;x+=24) {
      for(let y=0;y<640;y+=24) {
        ctx.fillStyle=(x%48===0 && y%48===0)?'#98bcff33':'#a3ceff12';
        ctx.fillRect(x-0.6,y-0.6,1.3,1.3);
      }
    }
    for (let i=0;i<=480;i+=48) outline(ctx,[i,0,i,640],'#869cef0c',1);
    for (let j=0;j<=640;j+=48) outline(ctx,[0,j,480,j],'#889cec0b',1);
    for (const y of [110,410]) {
      ctx.fillStyle='#7a98e708';
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(480,y-165);
      ctx.lineTo(480,y-83);ctx.lineTo(0,y+82);ctx.fill();
    }
    ctx.restore();
    for(const mirror of [false,true]) {
      ctx.save();
      if(mirror) {ctx.translate(480,0);ctx.scale(-1,1);}
      const wall=ctx.createLinearGradient(-45,0,0,0);
      wall.addColorStop(0,'#00000000');
      wall.addColorStop(0.47,'#000519ac');
      wall.addColorStop(0.6,'#080e24');
      wall.addColorStop(0.74,'#2c3560');
      wall.addColorStop(0.89,'#0b112c');
      wall.addColorStop(1,'#202849');
      ctx.fillStyle=wall;
      ctx.fillRect(-45,0,45,640);
      outline(ctx,[-16,0,-16,640],'#7781bd',1);
      outline(ctx,[-8,0,-8,640],'#04091c',4);
      ctx.shadowColor=primary;
      ctx.shadowBlur=17;
      outline(ctx,[-1,0,-1,640],primary,2);
      ctx.shadowBlur=0;
      outline(ctx,[2,0,2,640],primary+'55',1.25);
      for (const y of [13,110,346,608]) {
        light(ctx,-6,y,38,primary+'44');
      }
      for(let y=0;y<640;y+=32) {
        ctx.fillStyle=primary+'50';
        ctx.fillRect(5,y,y%128===0?12:5,1.2);
      }
      for (const flip of [false,true]) {
        ctx.save();
        if(flip){ctx.translate(0,640);ctx.scale(1,-1);}
        outline(ctx,[-19,0,-19,67,-12,75,-12,200,-20,208,-20,262],'#05091c',11);
        outline(ctx,[-19,0,-19,67,-12,75,-12,200,-20,208,-20,262],'#657099',1.4);
        ctx.shadowColor=primary;
        ctx.shadowBlur=12;
        outline(ctx,[-12,86,-12,183],primary,3);
        ctx.shadowBlur=0;
        for(let j=0;j<5;j++) outline(ctx,[-23,219+j*7,-15,215+j*7],primary+'99',2.3);
        outline(ctx,[-10,3,46,3,57,9,137,9,143,3,240,3],'#263362',4);
        outline(ctx,[-10,3,46,3,57,9,137,9,143,3,240,3],'#6879a3',1);
        outline(ctx,[58,8,134,8],primary+'c9',2);
        for(let i=0;i<4;i++){
          outline(ctx,[14+i*8,10,19+i*8,17],primary+'66',3);
        }
        ctx.fillStyle='#0c1332';
        ctx.fillRect(-16,29,11,23);
        ctx.fillStyle=secondary;
        ctx.fillRect(-12,32,3,16);
        ctx.restore();
      }
      for (let i=0;i<3;i++) {
        outline(ctx,[5,372+i*23,29+i*12,396+i*23,29+i*12,507,58+i*12,536,58+i*12,564],primary+'24',1.2);
        ctx.fillStyle=primary+'40';
        ctx.fillRect(56+i*12,562,5,5);
      }
      ctx.restore();
    }
  }
}

export function drawReels(ctx: Ctx, def: FloorDef, rt: FloorRuntime, y:number) {
  const glow=rt.slotShutdownTimer>0?'#ffcc5d':rt.slotTrollTimer>0?'#ff4074':'#a389ff';
  ctx.save();
  ctx.translate(0,y);
  const trim = ctx.createLinearGradient(0,50,0,98);
  trim.addColorStop(0,'#6772ab');
  trim.addColorStop(0.2,'#273361');
  trim.addColorStop(1,'#1b1a40');
  ctx.fillStyle=trim;
  ctx.beginPath();ctx.roundRect(169,49,142,46,9);ctx.fill();
  ctx.strokeStyle=glow+'9a';ctx.lineWidth=1.5;ctx.stroke();
  ctx.textAlign='center';
  ctx.font='italic 900 26px Arial';
  for(let i=0;i<3;i++) {
    const x=197+i*43;
    const symbol=(rt.revealTimer > 0 ? rt.revealedReels : rt.slotReels)[i];
    const color=symbol==='7'?'#ffda67':symbol==='bolt'?'#5cfaff':symbol==='skull'?'#ff4d83':'#6974ab';
    ctx.fillStyle='#080d23';
    ctx.beginPath();ctx.roundRect(x-20,53,40,38,5);ctx.fill();
    ctx.strokeStyle=symbol?color+'8f':'#4e5a88';ctx.stroke();
    ctx.fillStyle='#9ecbff0f';
    ctx.fillRect(x-18,55,36,15);
    ctx.fillStyle=color;
    if(symbol) {ctx.shadowColor=color;ctx.shadowBlur=9;}
    ctx.fillText(symbol==='bolt'?'ϟ':symbol==='skull'?'☠':symbol?'7':'–',x,81);
    ctx.shadowBlur=0;
    const s = def.slotSensors[i];
    const active = rt.slotSensorCooldown[i] > 0;
    const tint = active ? '#ffd576' : '#ad89ff';
    light(ctx,s.x,s.y-y,s.r*1.4,tint+(active?'5f':'30'));
    ctx.lineWidth=1;
    ctx.strokeStyle=tint+'88';
    ctx.beginPath(); ctx.arc(s.x,s.y-y,s.r-3,0,Math.PI*2);ctx.stroke();
    ctx.lineWidth=2.2;
    ctx.strokeStyle=tint;
    for (let j=0;j<3;j++){
      const a=rt.phaseTime*0.8+j*2.094;
      ctx.beginPath();ctx.arc(s.x,s.y-y,s.r,a,a+1.28);ctx.stroke();
    }
    ctx.save();
    ctx.font='italic 900 16px Arial';
    ctx.fillStyle=tint;
    ctx.fillText(String(i+1),s.x,s.y-y+6);
    ctx.restore();
  }
  for (const x of [161,319]) {
    for (let n=0;n<3;n++) {
      ctx.fillStyle=glow;
      ctx.fillRect(x-2,61+n*9,4,4);
    }
  }
  ctx.restore();
}
