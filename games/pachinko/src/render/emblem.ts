// Faceted fox mask printed beneath the glass. Draw once into the cabinet cache.
export function paintEmblem(ctx:CanvasRenderingContext2D,variant:boolean){
  ctx.save();
  ctx.translate(240,465);
  ctx.scale(0.93,0.93);
  const polygon=(points:number[],fill:string|CanvasGradient,stroke?:string,width=1)=>{
    ctx.beginPath();
    ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
  };
  const centerGlow=ctx.createRadialGradient(0,0,0,0,0,155);
  centerGlow.addColorStop(0,'#75298263');
  centerGlow.addColorStop(1,'#5028ed00');
  ctx.fillStyle=centerGlow;ctx.fillRect(-155,-155,310,310);
  ctx.lineJoin='round';
  ctx.lineCap='round';
  for(const dir of [1,-1]){
    ctx.save();
    ctx.scale(dir,1);
    const blue=dir===(variant?1:-1);
    const edge=blue?'#3892c4':'#be4b9a';
    const mid=blue?'#335699':'#703578';
    const base=blue?'#222c62':'#482354';
    const tip=blue?'#62c0e3':'#f175bc';
    const glare=blue?'#9de6ff':'#ffadc6';
    const dark='#101332';
    const sweep=ctx.createLinearGradient(62,0,190,0);
    sweep.addColorStop(0,edge+'8c');sweep.addColorStop(1,edge+'05');
    polygon([60,-12,191,-30,122,-14,152,-14,81,1],sweep);
    polygon([68,3,174,-9,88,10],sweep);
    polygon([53,25,155,8,141,14,89,20,102,23,72,28],sweep);
    for(let i=0;i<3;i++){
      ctx.beginPath();
      ctx.strokeStyle=i===1?edge+'98':mid+'7a';
      ctx.lineWidth=i===1?2.6:1;
      ctx.arc(0,0,72+i*5,0.1,1.22+i*0.07);ctx.stroke();
      ctx.beginPath();ctx.arc(0,0,72+i*5,-1.54,-0.5-i*0.05);ctx.stroke();
    }
    for(let i=0;i<6;i++) {
      const x=82+i*7;
      polygon([x,26-i,x+4,25-i,x+1,31-i,x-3,32-i],edge+'75');
    }
    // Ears, cheek plates, swept brows and layered jaw
    polygon([0,-48,22,-39,57,-76,59,-27,50,-9,65,6,49,6,61,19,41,19,49,36,25,32,0,66],dark,edge,1.8);
    polygon([20,-31,57,-76,51,-28,39,-14],mid);
    polygon([26,-32,54,-65,41,-27],dark);
    polygon([39,-32,52,-59,45,-26],edge);
    polygon([48,-15,58,-44,55,-23],tip);
    polygon([0,-50,35,-34,53,-8,23,-12,0,40],base);
    polygon([0,-49,37,-31,16,-25,0,5],mid);
    polygon([0,-48,27,-36,16,-37,0,-27],edge);
    polygon([0,-23,14,-33,4,-13,0,0],dark);
    polygon([0,-31,7,-40,0,-49],tip);
    polygon([4,12,19,-23,45,-27,40,-19,13,7],mid);
    polygon([12,-6,22,-21,41,-24,32,-20],edge);
    polygon([4,15,26,-9,65,-20,49,1,31,18,17,23],dark,mid,1);
    polygon([8,12,29,-4,50,-9,29,9,18,10],edge);
    polygon([10,11,32,-2,43,-5,28,6],glare);
    polygon([19,16,47,4,34,21,50,24,17,37,9,30],base);
    polygon([21,22,51,5,36,21,61,19,25,30,39,25],mid);
    polygon([50,8,60,13,42,14],edge);
    polygon([53,-2,70,-4,61,0,41,6],mid);
    polygon([0,4,10,19,21,30,13,46,0,56],mid);
    polygon([0,4,8,22,0,30],edge);
    polygon([8,28,16,26,8,39,0,44,0,38],base);
    polygon([0,39,13,36,6,43,0,45],dark);
    polygon([0,51,15,42,28,32,18,47,0,63],base);
    polygon([0,60,15,48,0,65],edge);
    polygon([3,25,6,23,0,13,0,17],tip);
    ctx.restore();
  }
  ctx.restore();
}
