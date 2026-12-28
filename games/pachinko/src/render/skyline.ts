import { createRng } from '../sim/prng';

// Paint the skyline once at the display resolution, behind the transparent game layer.
// Its own seed keeps resizes, graphics settings and gameplay randomness independent.
export function paintSkyline(canvas: HTMLCanvasElement): void {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const dpr = Math.min(2, devicePixelRatio, 2400 / w);
  if (canvas.width === Math.round(w*dpr) && canvas.height === Math.round(h*dpr)) return;
  canvas.width = Math.round(w*dpr);
  canvas.height = Math.round(h*dpr);
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.scale(dpr, dpr);
  const rand = createRng(7027);
  const pick = (n: number) => Math.floor(n * rand());
  const horizon = h * 0.785;
  const unit = Math.min(h / 780, w / 800);
  const line = (x: number, y: number, dx: number, dy: number, color: string, lw = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x + dx,y + dy);
    ctx.stroke();
  };
  const rect = (x: number, y: number, width: number, height: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,width,height);
  };
  const wash = (y: number, length: number, stops: string[]) => {
    const grad = ctx.createLinearGradient(0,y,0,y+length);
    stops.forEach((c,i) => grad.addColorStop(i/(stops.length - 1),c));
    return grad;
  };
  const glow = (x: number, y: number, r: number, color: string) => {
    const grad = ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color.slice(0,7) + '00');
    rect(x-r,y-r,r*2,r*2,grad);
  };

  rect(0,0,w,h,wash(0,horizon,['#080d26','#111542','#322066','#82387f','#fa7798']));
  const sx = w * (w < 740 ? 0.94 : 0.888);
  const sy = h * 0.423;
  const sr = Math.min(w*0.086, h*0.135);
  glow(sx,sy,sr*3.35,'#fb377a88');
  glow(w*0.27,h*0.4,w*0.46,'#2558e07a');
  for (let i = 0; i < 620; i++) {
    const x = rand()*w, y = rand()*h*0.6;
    const size = rand() ** 4 * 1.6 + 0.45;
    rect(x,y,size,size,'#e0ebff88');
    if (size > 1.96) {
      glow(x,y,7,'#c8c6ff72');
      line(x-3,y,6,0,'#eceaffaa',0.7);
      line(x,y-4,0,8,'#ffffffbb',0.7);
    }
  }
  for (const [x, y, len] of [[0.79,0.21,0.12],[0.93,0.12,0.055],[0.22,0.38,0.073],[0.06,0.5,0.05]]) {
    const m = ctx.createLinearGradient(w*x,h*y,w*(x+len),h*y-h*len*0.46);
    m.addColorStop(0,'#ffcbffca');
    m.addColorStop(1,'#acb3ff00');
    ctx.fillStyle = m;
    ctx.beginPath();
    ctx.moveTo(w*x,h*y);
    ctx.lineTo(w*(x+len),h*y-h*len*0.46);
    ctx.lineTo(w*x+3,h*y+1);
    ctx.fill();
    glow(w*x,h*y,6,'#ffefffc0');
  }

  // A striped setting sun. Gaps widen toward the horizon.
  glow(sx,sy,sr*1.6,'#ff516ad0');
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx,sy,sr,0,Math.PI*2);
  ctx.clip();
  const sun = wash(sy-sr,sr*2,['#ffedaa','#ff9b89','#ff517d','#f63391','#e829c4']);
  rect(sx-sr,sy-sr,sr*2,sr*0.81,sun);
  for (let i = 0; i < 11; i++) {
    rect(sx-sr,sy + sr*(-0.18+i*0.112),sr*2,sr*(0.1-i*0.008),sun);
  }
  ctx.restore();
  // Wind-swept banks of clouds with rim lighting
  for (let i = 0; i < 52; i++) {
    const x = rand()*w, y = h*(0.26+rand()*0.36);
    const width = w*(0.018+rand()*0.116);
    for (let k = 0; k < 10; k++) {
      const cx = x + rand()*width, cy = y - Math.sin((cx-x)/width*Math.PI)*rand()*width*0.13;
      const len = rand()*width*0.8;
      rect(cx,cy,len,Math.max(1,y-cy),'#40206c39');
      rect(cx,cy+0.8,len,0.7,'#ffa6d932');
    }
    line(x-width*0.5,y,width*2.4,0,'#ffafd848');
  }

  // Staggered towers, rooftop machinery and window strips. The lit side faces the sun.
  function tower(x: number, top: number, bw: number, base: number, layer: number) {
    const face = ['#753473','#51246a','#291c55','#101634','#090f26'][layer];
    const side = ['#ab487b','#762b73','#44236b','#262052','#15163e'][layer];
    const led = ['#f588ae','#d47aff','#8eb7ff','#6cf9ff','#ff5bba'][pick(5)];
    const cut = bw * (0.12 + rand()*0.26);
    const sideX = x < sx ? x+bw-cut : x;
    const wallX = x < sx ? x : x+cut;
    const height = base-top;
    rect(x,top,bw,height,face);
    rect(sideX,top,cut,height,side);
    rect(x,top,bw,1,'#ffc0e660');
    const roof = bw * (0.13+rand()*0.27);
    rect(x+bw*0.16,top-roof,bw*0.48,roof,face);
    rect(x+bw*0.64,top-roof,bw*0.08,roof,side);
    if (rand() > 0.38) {
      const mast = bw * (0.4 + rand()*1.3);
      line(x+bw*0.4,top-roof,0,-mast,face,Math.max(1,bw*0.035));
      line(x+bw*0.4,top-roof,0,-mast*0.58,face,bw*0.1);
      line(x+bw*0.53,top-roof,0,-mast*0.54,side);
      const tip = top-roof-mast;
      glow(x+bw*0.4,tip,6,'#ff295cdd');
      rect(x+bw*0.4-1,tip-1,2,2,'#ffd3eb');
    }
    const pitch = Math.max(3.5,bw/(4+pick(7)));
    const dy = pitch * (0.6+rand()*0.6);
    const windowColor = rand() > 0.5 ? led : '#fa95b2';
    const fringe = rand() > 0.45;
    for (let y = top+4; y < base; y += dy) {
      if(fringe) rect(sideX,y,cut,1,face);
      if(rand() < 0.27) continue;
      for(let xx=wallX+2; xx<wallX+bw-cut-pitch*0.9; xx+=pitch) {
        if (rand()<0.55) continue;
        rect(xx,y,pitch*0.56,Math.max(1,dy*0.38),windowColor + (rand()>0.8 ? 'b0' : '4a'));
      }
    }
    if (layer >= 2) {
      rect(sideX,top,1.5,height*0.64,led+'a0');
      for (let j=0; j<3; j++) rect(wallX,top+6+j*4,bw-cut-1,1.4,led+'a0');
      if (rand()>0.6) {
        rect(x-1,top+height*0.45,bw+2,6,face);
        rect(x-1,top+height*0.45,bw+2,1.8,led);
        glow(x+bw*0.5,top+height*0.45,bw*0.82, led+'48');
      }
    }
  }

  for (let layer=0; layer<4; layer++) {
    for(let x = -12; x<w;) {
      const width = Math.max(5,(9+rand()*17)*(1+layer*0.63)*unit);
      const top = horizon - h * (0.06 + rand()*(0.14+layer*0.035)) + layer*0.012*h;
      tower(x,top,width,horizon,layer);
      x += width + pick(4);
    }
    rect(0,horizon-h*0.2,w,h*0.2,wash(horizon-h*0.2,h*0.2,['#ea5dcb00',layer<2?'#ef68ad65':'#643cb846']));
  }
  tower(w*0.755, h*0.48, 45*unit,horizon,3);
  tower(w*0.941, h*0.49, 41*unit,horizon,3);
  tower(w*0.211, h*0.39, 52*unit,horizon,3);
  tower(w*0.275, h*0.534, 44*unit,horizon,3);
  // The canal is made from short, increasingly dispersed reflections.
  rect(0,horizon,w,h-horizon,wash(horizon,h-horizon,['#55307b','#1a1952','#090d28']));
  for (let i=0; i<170; i++) {
    const x = rand()*w;
    const col = ['#6292ff','#ff52ba','#4dd7ff','#ff91bc'][pick(4)];
    for(let j=0; j<24; j++) {
      const distance = rand()**2;
      rect(x+(rand()-0.5)*(4+distance*30),horizon+distance*h*0.22,rand()*16+2,0.6+rand(),col+'4d');
    }
  }
  // Lit bridge and nearest roofs, with suspended service cables in silhouette.
  for(const x of [0.15,0.275,0.76,0.96]) {
    rect(w*x,horizon-28*unit,5*unit,34*unit,'#0e1230');
    for (let i=0; i<6; i++) {
      line(w*x+2,horizon-(28-i*3)*unit,(22+i*4)*unit,(21-i*3)*unit,'#13102f');
    }
  }
  rect(0,horizon-8*unit,w,6*unit,'#0a1024');
  line(0,horizon-9*unit,w,0,'#ff8bcc',1.2);
  for (let x=0; x<w; x+=13) rect(x,horizon-6*unit,6,1,'#32dfff');
  for(const side of [-1,1]) {
    ctx.save();
    if(side===1) {ctx.translate(w,0); ctx.scale(-1,1);}
    tower(-18*unit,h*0.404,60*unit,h,4);
    tower(24*unit,h*0.67,45*unit,h,4);
    for(let i=0; i<6; i++) {
      const y = h*(0.42+i*0.042);
      ctx.beginPath();
      ctx.moveTo(0,y);
      ctx.quadraticCurveTo(w*0.125,y+(60+rand()*120)*unit,w*0.36,y-20);
      ctx.strokeStyle = '#100d2db5';
      ctx.lineWidth = i%3===0?2:0.8;
      ctx.stroke();
    }
    for(let i=0; i<6; i++) tower(i*56*unit,h*(0.86+rand()*0.1),60*unit,h,4);
    ctx.restore();
  }
  const vignette = ctx.createLinearGradient(0,0,w,0);
  for (const [offset,col] of [[0,'#05091bef'],[0.21,'#070e2b66'],[0.54,'#08102d33'],[0.9,'#0a082000'],[1,'#05081d58']] as const) {
    vignette.addColorStop(offset,col);
  }
  rect(0,0,w,h,vignette);
  rect(0,h*0.72,w,h*0.28,wash(h*0.72,h*0.28,['#06081b00','#070b1d55','#06091bec']));
}
