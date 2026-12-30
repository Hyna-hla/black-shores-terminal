// Daybreak over the observatory. Work in a 1000-high viewport, in seconds. The wordmark now rests before docking.
// The pier, beacon and particle origins all share the original architecture's coordinates.
export const DAWN_DURATION = 4.55;
export const DOCK_START = 3.95;

const { sin, cos, exp, PI } = Math;
const lerp = (a, b, f) => a + (b - a) * f;
export const smooth = (a, b, t) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - x * 2);
};

// Match the final fog bank to the interface so the mark docks without a white flash.
const PALETTES = {
  soft: {
    sky: ['#618fbf', '#94b9db', '#c9d8e3', '#e4d7c2', '#b8cee0'],
    water: ['#87a9c8', '#b6ccdb', '#98b6d3', '#4e7da8'],
    fog: ['#9fbdd8', '#d2dfe9', '#a5bfdb'],
    beam: .72,
  },
  low: {
    sky: ['#375e87', '#658bae', '#a4b5c1', '#c7b69d', '#92a9c0'],
    water: ['#6c8da9', '#97adbd', '#7997b3', '#385d81'],
    fog: ['#7797b8', '#a9bfce', '#7899b6'],
    beam: .54,
  },
  bright: {
    sky: ['#80b5eb', '#c4e2ff', '#f1f8ff', '#fff4dc', '#e4f1fb'],
    water: ['#a8cbed', '#deedfc', '#bfdcf9', '#6da4df'],
    fog: ['#d3e8ff', '#fbfdff', '#cce3ff'],
    beam: 1,
  },
};

export function createDawn({ out: c, rock, house, paths, layer, rand, fb, dispose, tone }) {
  const palette = PALETTES[tone] ?? PALETTES.soft;
  const { sky: air, water: sea, fog, beam } = palette;
  const canvas = c.canvas;
  const coast = layer(1920, 700);
  const sky = layer(1440, 600);
  const water = layer(1440, 225);
  const horizon = 692, lightX = 1304, lightY = 362;
  let width, scale;

  function gradient(ctx, x0, y0, x1, y1, ...stops) {
    const fill = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [p, color] of stops) fill.addColorStop(p, color);
    return fill;
  }

  // Map the classic cliff/glass layers onto five pigment stops only once.
  // Continue the foundations under the waterline, including the gaps once concealed by flowers.
  coast.fillStyle = gradient(coast,0,408,0,626,[0,'#48324c'],[1,'#928fa5']);
  coast.beginPath();
  coast.moveTo(478,630);
  for (let x=478; x<=1688; x+=9) {
    const edge = Math.abs(x-1083)/605;
    coast.lineTo(x,484 + 134*edge**5 + 34*fb(x/64,4));
  }
  coast.lineTo(1696,640);
  coast.fill();
  coast.drawImage(rock.canvas, 0, -240);
  coast.drawImage(house.canvas, 0, -240);
  const pixels = coast.getImageData(0, 0, 1920, 700);
  const data = pixels.data;
  const ink = [[14,39,83], [43,90,154], [108,158,211], [184,216,246], [255,252,238]];
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const value = Math.min(3.999, (data[i] * .26 + data[i + 1] * .6 + data[i + 2] * .14) / 52);
    const index = Math.floor(value);
    for (let k = 0; k < 3; k++) data[i + k] = lerp(ink[index][k], ink[index + 1][k], value - index);
  }
  coast.putImageData(pixels, 0, 0);
  coast.globalCompositeOperation='source-atop';
  coast.fillStyle=gradient(coast,0,423,0,630,[0,'#f5fbff00'],[1,'#c1dbf4c2']);
  coast.fillRect(0,420,1920,230);
  rock.canvas.width = house.canvas.width = 1;

  // A deep zenith, sunlit horizon and three layers of distant, eroded headlands.
  sky.fillStyle = gradient(sky, 0, 0, 0, 600,
    [0,air[0]], [.39,air[1]], [.75,air[2]], [.95,air[3]], [1,air[4]]);
  sky.fillRect(0, 0, 1440, 600);
  for (let i = 0; i < 140; i++) {
    const x = rand() * 1560 - 60, y = 60 + rand() * 440;
    sky.save();
    sky.translate(x,y);
    sky.rotate(-.07);
    sky.scale(1,.03 + rand() * .13);
    const mist = sky.createRadialGradient(0,0,0,0,0,50 + rand() * 250);
    mist.addColorStop(0, 'rgba(255,255,255,' + (.19 * beam) + ')');
    mist.addColorStop(1, '#ffffff00');
    sky.fillStyle = mist;
    sky.fillRect(-320,-320,640,640);
    sky.restore();
  }
  for (let j = 0; j < 3; j++) {
    sky.fillStyle = gradient(sky, 0, 410, 0, 608, [0,['#acc7e7','#7fa7d6','#5786bd'][j]], [1,air[4]]);
    sky.beginPath();
    sky.moveTo(0,600);
    for (let x = 0; x <= 1440; x += 2) {
      const relief = 122 + fb(x/145, j*13) * 128 + fb(x/37, j*16) * 28;
      const edge = .24 + Math.abs(x/720 - 1) ** 1.4;
      sky.lineTo(x, 604 - relief * edge * (1 - j * .21));
    }
    sky.lineTo(1440,600);
    sky.fill();
  }
  water.fillStyle = gradient(water,0,0,0,225,[0,sea[0]],[.07,sea[1]],[.36,sea[2]],[1,sea[3]]);
  water.fillRect(0,0,1440,225);
  water.globalAlpha = beam;
  for (let i = 0; i < 4600; i++) {
    const d = rand() ** 2;
    water.fillStyle = rand() < .43 ? '#497fb71e' : '#ffffff54';
    water.fillRect(rand()*1440, 225*d, (.3+d) * (rand()**3 * 48 + 3), .38+d);
  }
  const motes = paths.filter((_,i)=> i % 2 === 0).map(([x,y,u,v]) => {
    const p = rand();
    return [lerp(x,u,p),lerp(y,v,p),rand(),rand()*2*PI,rand()**3 * 1.7 + .55];
  });
  const flecks = Array.from({length:300},()=>[rand(),rand(),rand()*PI*2,rand()**3]);
  function resize() {
    const ratio = Math.min(2, Math.max(1.25,devicePixelRatio), 2400 / innerWidth, 1550 / innerHeight);
    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);
    scale = canvas.height / 1000;
    width = canvas.width / scale;
    c.setTransform(scale,0,0,scale,canvas.width/2,0);
  }
  resize();

  function shine(x, y, r, intensity) {
    c.save();
    c.globalAlpha *= intensity * beam;
    const light = c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,'#fff');
    light.addColorStop(.07,'#fffce6f7');
    light.addColorStop(.24,'#ffe2a977');
    light.addColorStop(1,'#ffda8100');
    c.fillStyle = light;
    c.fillRect(x-r,y-r,2*r,2*r);
    c.fillStyle = gradient(c,x-2*r,y,x+2*r,y,[0,'#fff0'],[.5,'#fff'],[1,'#fff0']);
    c.fillRect(x-2*r,y-1,4*r,2);
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const size = (i % 2 ? .02 : i % 4 ? .21 : .49) * r;
      c.lineTo(x+cos(i*PI/4)*size,y+sin(i*PI/4)*size);
    }
    c.fill();
    c.restore();
  }

  function seascape(t, zoom, strength) {
    const w = Math.max(1820,width*1.1), sun = Math.min(width*.24, 402);
    c.drawImage(sky.canvas, -w/2-7*t, 0,w+48,horizon+1);
    c.drawImage(water.canvas,-w/2,horizon,w,1000-horizon);
    shine(sun,horizon-90,328,.84);
    // Each reflected band samples a different height with perspective-dependent displacement.
    c.save();
    c.globalAlpha = strength * .32;
    for (let y = 0; y < 310; y+=3) {
      const u = y / 310;
      const drift = sin(y*1.71+t*1.8)*(.8+u*14) + cos(y*.32-t*2.5)*u*27;
      const sourceY = 620 - y * 1.42 / zoom + 5 * sin(y*.29+t);
      if (sourceY < 0) break;
      c.drawImage(coast.canvas,0,sourceY,1920,5,-lightX*zoom+drift,horizon+y,1920*zoom,3.2);
    }
    c.restore();
    for(const [u,v,p,r] of flecks) {
      const x = sun + (u-.5)*(100+v*600);
      c.globalAlpha = beam * (.5+.5*sin(p+t*3))*(1-v*.55);
      c.fillStyle = '#fffdf2';
      c.fillRect(x,horizon+300*v*v,1+r*34,1+v*.75);
    }
    c.globalAlpha = 1;
    for (let i=0; i<8; i++) {
      const x=width*.36-78*t-i*25, y=245+sin(i*1.4)*24+i*6-7*t, a=sin(t*4.5+i)*6;
      c.strokeStyle='#38639794';c.lineWidth=1.5;c.beginPath();
      c.moveTo(x-10,y-a);c.quadraticCurveTo(x-4,y-3,x,y+2);
      c.quadraticCurveTo(x+3,y-3,x+10,y-a*.8);c.stroke();
    }
  }

  function beacon(t, zoom, strength, haze) {
    c.save();
    c.translate(-lightX*zoom,horizon-860*zoom);
    c.scale(zoom,zoom);
    c.beginPath();c.rect(-width/zoom,-260,width*3/zoom,1120);c.clip();
    c.globalAlpha = strength;
    if(strength>0) c.drawImage(coast.canvas,0,240);
    const sketch = (1-.86*strength)*(1-haze);
    if (sketch>.025) {
      c.lineCap = 'round';
      for(const [x,y,u,v,w,a,start,duration,tier] of paths) {
        const q = smooth(start*.47, start*.47+duration*.59,t);
        if(!q)continue;
        c.globalAlpha=sketch*a;
        c.strokeStyle = tier===0?'#12549b':tier===1?'#1a59a2':'#497fc4';
        c.lineWidth = w + .65;
        c.beginPath();c.moveTo(x,y);c.lineTo(lerp(x,u,q),lerp(y,v,q));c.stroke();
        if(q<1){c.fillStyle='#fffcde';c.fillRect(lerp(x,u,q)-2,lerp(y,v,q)-2,4,4)}
      }
    }
    c.globalAlpha=1;
    if(strength>.01) {
      for(const [x,y] of [[1413,501],[1553,549],[1056,495],[1237,765],[934,837],[1563,655],[790,646]]) shine(x,y,32,strength);
    }
    const ray=sin((t-1.48)*1.94), reach=ray*1850;
    c.globalAlpha=beam*(1-haze)*smooth(.21,.98,t)*.74*smooth(0,.21,Math.abs(ray));
    c.fillStyle=gradient(c,lightX,lightY,lightX+reach,lightY,[0,'#ffffff'],[.68,'#fff9e962'],[1,'#fff5db00']);
    c.beginPath();c.moveTo(lightX,lightY);
    c.lineTo(lightX+reach,lightY-260);c.lineTo(lightX+reach,lightY+62);c.fill();
    c.globalAlpha=1;
    shine(lightX, lightY, 136+170*beam*exp(-(((t-1.48)/.24)**2))+haze*270*beam, 1-smooth(1.92,2.44,t));
    c.restore();
  }

  function tide(t, zoom) {
    const a = smooth(1.58,2.1,t)*(1-smooth(3.15,3.6,t));
    if (!a) return;
    const amp=100-75*smooth(1.75,2.86,t);
    const wave=(x,k)=>508+amp*(sin(.006*x-t*2.7+k*.55)+.37*cos(.013*x+t*1.8+k*1.6));
    for(let k=0;k<5;k++){
      c.globalAlpha=a*(k === 2 ? .86*beam : .5);
      const pigment = ['#a9ccfa','#478cdf','#ffffff','#c8a064','#a1c5eb'][k];
      c.strokeStyle=gradient(c,-width/2,0,width/2,0,[0,pigment+'00'],[.23,pigment],[.77,pigment],[1,pigment+'00']);
      c.lineWidth=k===2?2.3:1.1;
      c.beginPath();
      for(let x=-width*.5;x<=width*.5;x+=5)c.lineTo(x,wave(x,k));
      c.stroke();
    }
    for(const [x,y,j,p,r] of motes){
      const m=smooth(1.55+j*.45,2.45+j*.52,t);
      if(!m || t>2.64+j*.75)continue;
      const tx=(x-980)*width/1760+sin(p)*142;
      const curl=sin(m*PI);
      const xx=lerp((x-lightX)*zoom,tx,m)+curl*cos(p+3*m)*112;
      const yy=lerp(horizon+(y-860)*zoom,wave(tx,p),m)+curl*(sin(p+5*m)*142-105);
      c.globalAlpha=a*(1-smooth(2.4+j*.6,2.64+j*.75,t))*.84;
      c.fillStyle=j<.15?'#ca9e56':j<.6?'#4283d8':'#fff';
      c.fillRect(xx,yy,r*1.35,r*1.35);
    }
    c.globalAlpha=1;
  }

  function render(t) {
    const zoom = Math.min(1,width/1430)*(.69+.18*exp(-2.1*t)+.045*t);
    const haze = smooth(1.64,2.48,t), strength=smooth(.67,1.35,t)*(1-haze);
    if (haze<1) {
      seascape(t, zoom, strength);
      beacon(t, zoom, strength, haze);
    }
    if (haze>0) {
      c.globalAlpha=haze;
      c.fillStyle=gradient(c,-width*.19,0,width*.19,1000,[0,fog[0]],[.42,fog[1]],[.56,fog[1]],[1,fog[2]]);
      c.fillRect(-width/2,0,width,1000);
      c.globalAlpha=1;
    }
    tide(t,zoom);
    for(const [u,v,p,r] of flecks){
      if(r<.42) continue;
      c.globalAlpha=beam*(.52+.4*sin(p+t*2));
      c.fillStyle=r>.8?'#fff':'#fff8df';
      const size=1+r*r*3;
      c.fillRect((u-.5)*width+14*sin(t+p),v*1050-16*t,size,size);
    }
    c.globalAlpha=1;
  }
  return {render,resize,duration:DAWN_DURATION,dispose};
}
