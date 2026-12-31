'use strict';
// Colours are sampled at the start of a screening. No geolocation, clock polling or network I/O.
window.ShoreSky=(()=>{
  const PI=Math.PI, TAU=PI*2;
  const clip=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
  const ease=x=>(x=clip(x),x*x*(3-2*x));
  const prefs={light:['auto','dawn','day','dusk','night'],weather:['clear','rain','snow'],plane:['on','off']};
  const setting=k=>{try{const v=localStorage.getItem('shore-sky-'+k);if(prefs[k].includes(v))return v}catch{}return prefs[k][0]};
  // Keep the existing text, values and delegated click handlers on the buttons.
  const icons={
    auto:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2',
    clear:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5',
    rain:'M5 15a4.3 4.3 0 0 1 1.2-8.4 6.3 6.3 0 0 1 12 1.6A3.5 3.5 0 0 1 19 15M9 13l-2 5m6-4-2.7 7m6.7-8-2 5',
    snow:'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M3.5 10.5l4-1-1-4m11 13-1-4 4-1m-17 0 4 1-1 4m11-13-1 4 4 1'
  };
  for(const group of globalThis.document?.querySelectorAll('#sec-04 [data-sky-control],#openingMusic')??[]){
    const buttons=[...group.querySelectorAll('button')];
    for(const b of buttons){
      const path=icons[b.dataset.value];
      if(path)b.insertAdjacentHTML('afterbegin',`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`);
    }
    group.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
      const at=buttons.indexOf(e.target),n=buttons.length;
      if(at<0)return;
      const next={ArrowLeft:(at+n-1)%n,ArrowRight:(at+1)%n,Home:0,End:n-1}[e.key];
      if(next==null)return;
      e.preventDefault();e.stopPropagation();buttons[next].focus();
    });
  }
  const colors={
    // Zenith, upper clouds, low sky, horizon and mist. Four water stops,
    // three for the title, three mountain ridges, five for the lighthouse.
    dawn:'405986 98a3c8 ecbdb6 ffe7c6 b99cae  807fa8 f1c7b8 887fa0 344c78  8585b6 e7dbef 9b9fc5  b991a2 786e99 504777  25274c 575282 9995c7 f1d2d3 fff7dc  36346d 6d4976 ffd592',
    day:'296ba5 76b4de bedfed fff4dc a5c9dc  6faec9 c0e5e8 64afc6 195880  94c3ef e4f4fe a1c3e5  9fbfd9 68a0c3 436d96  0c2b4b 225687 6dabc8 c3e3ec fffbe8  103b72 2e73ad f8c471',
    dusk:'3a416e 8b668e e58f76 ffd59b da9a80  955f70 ffb987 9d6675 353963  a15e78 ffddc0 c77975  c87876 864e6e 55385c  211d41 52305e a95068 f0946b fff2c2  3d2453 8a3e5b ffd57c',
    night:'07132c 142c53 2b4d76 6c8fb8 354e75  224261 466681 1a344d 071427  091a38 244378 0e1c40  3e5285 27396b 16284f  060b13 192539 425776 94aaca fff1de  c2e5ff 77bffa ffd896',
  };
  const rgb=h=>[0,2,4].map(i=>Number.parseInt(h.slice(i,i+2),16));
  const mix=(a,b,w)=>a.map((x,i)=>x+(b[i]-x)*w);
  const hex=v=>'#'+v.map(n=>clip(Math.round(n),0,255).toString(16).padStart(2,'0')).join('');
  for(const k in colors)colors[k]=colors[k].split(/\s+/).map(rgb);
  // Only the light emitted by the sky and reflected by the sea mixes in linear
  // space. Sample it once per opening, leaving the clock and ink curves intact.
  const linear=byte=>{const x=byte/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4};
  const srgb=x=>255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055);
  function times(date,choice){
    if(choice!=='auto')return [choice,choice,0];
    const t=date.getHours()*60+date.getMinutes()+date.getSeconds()/60;
    const points=[[0,'night'],[220,'night'],[300,'dawn'],[380,'dawn'],[480,'day'],[990,'day'],[1080,'dusk'],[1150,'dusk'],[1260,'night'],[1440,'night']];
    for(let i=1;i<points.length;i++){
      const [v,b]=points[i],[u,a]=points[i-1];
      if(t<=v)return [a,b,ease((t-u)/(v-u))];
    }
    return ['night','night',0];
  }
  function palette(tone,date=new Date(),choice=setting('light'),weather=setting('weather')){
    const [a,b,t]=times(date,choice);
    const weight=k=>(a===k?1-t:0)+(b===k?t:0),night=weight('night'),dusk=weight('dusk'),dawn=weight('dawn');
    const wet=weather==='rain',snow=weather==='snow';
    const shade=wet?.55:snow?.46:0;
    const values=colors[a].map((c,i)=>{
      const target=colors[b][i];
      const pixel=i<9&&a!==b?c.map((v,j)=>srgb(linear(v)*(1-t)+linear(target[j])*t)):mix(c,target,t);
      const l=(pixel[0]*.25+pixel[1]*.58+pixel[2]*.17);
      const cool=wet?l*.73:l*.89+36*(1-night*.82);
      // Let low, warm light travel underneath the cloud deck, including its reflection.
      const low=[2,3,4,6].includes(i);
      const amount=i>=19?0:i>=15?shade*.51:low?shade*(1-.46*(dawn+dusk)):shade;
      const toned=mix(pixel,[cool*.8,cool*.96,cool*1.06+10],amount);
      return toned.map(x=>clip(i>=15?x:tone==='low'?x*.91:tone==='bright'?x+.105*x*(1-x/255):x,0,255));
    });
    const p=values.map(hex);
    const ink=ease((night-.42)/.44);
    return {sky:p.slice(0,5),water:p.slice(5,9),fog:p.slice(9,12),ridges:p.slice(12,15),tower:values.slice(15,20),
      ink:hex(mix(values[20],[202,234,255],ink)),fine:hex(mix(values[21],[131,208,255],ink)),gold:p[22],night,dusk,dawn,weather,
      beam:(tone==='low'?.58:tone==='bright'?.87:.74)*(1-.34*night)*(1-.29*dusk)*(wet?.79:snow?.84:1)};
  }
  let seed=7121;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const field=Array.from({length:830},()=>[rand(),rand(),rand(),rand(),rand()*TAU]);
  // A deliberate foreground replay from Appearance keeps its underlying tab.
  // Navigating away from the launching surface must end the presentation.
  function playback(stage){
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const root=document.documentElement,app=document.querySelector('.app');
    const page=app?.dataset.active;
    const preview=page==='appearance' && !!stage.closest('#v37-opening[role=dialog]');
    const allowed=()=>!reduced.matches && !root.matches('[data-motion=off],[data-motion=reduced],[data-game-paused],.atlas-visible,.v38-arcade-open,.journal-open') &&
      (!app || app.dataset.active===page && (page==='home'||!page||preview));
    const visible=()=>!document.hidden && !root.hasAttribute('data-window-hidden') && allowed();
    function observe(listener){
      const monitor=new MutationObserver(listener);
      monitor.observe(root,{attributes:true,attributeFilter:['data-motion','data-window-hidden','data-game-paused','class']});
      if(app)monitor.observe(app,{attributes:true,attributeFilter:['data-active']});
      reduced.addEventListener('change',listener);
      document.addEventListener('visibilitychange',listener);
      return ()=>{
        monitor.disconnect();reduced.removeEventListener('change',listener);
        document.removeEventListener('visibilitychange',listener);
      };
    }
    return {allowed,visible,observe};
  }
  function halo(g,x,y,rx,ry,color,opacity){
    g.save();g.translate(x,y);g.scale(rx,ry);
    const glow=g.createRadialGradient(0,0,0,0,0,1);
    glow.addColorStop(0,color);glow.addColorStop(.19,color+'88');
    glow.addColorStop(.54,color+'26');glow.addColorStop(1,color+'00');
    g.globalAlpha*=opacity;g.fillStyle=glow;g.fillRect(-1,-1,2,2);g.restore();
  }
  // The opaque star plate sits in front of the cloud sheet. Paint the lunar
  // crescent above it, with a transparent terminator instead of a dark cut-out.
  function moon(g,x,y,c){
    if(c.night<=.29)return;
    const clear=c.weather==='clear',alpha=ease((c.night-.29)/.69);
    g.save();g.globalAlpha=alpha*(clear?1:.21);
    halo(g,x,y,155,155,'#87beff',.28);
    halo(g,x+6,y+5,62,62,'#b9e9ff',.21);
    const r=23;
    const tilt=Math.atan2(6,9),span=Math.acos(Math.hypot(9,6)/(2*r));
    g.beginPath();g.arc(x,y,r,tilt+PI+span,tilt+PI-span);
    g.arc(x-9,y-6,r,tilt+span,tilt-span,true);
    g.fillStyle='#eefaff';g.fill();g.restore();
  }
  // Continuous chromaticity at the waterline, shared by the Canvas and GL paths.
  function reflectedLight(c){
    const warm=mix([255,245,214],[255,201,141],c.dusk+.46*c.dawn);
    return mix(warm,[181,221,255],c.night);
  }
  function glints(x,y,t,c,stroke){
    const clear=c.weather==='clear';
    const [r,g,b]=reflectedLight(c);
    const tint=(Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(b);
    const strength=(clear?1:c.weather==='snow'?.38:.23)*(.82+.16*c.dusk);
    for(let i=0;i<112;i++){
      const [a,b,d,l,ph]=field[i],v=b*b;
      const shimmer=.5+.5*Math.cos(ph+t*(1.31+1.52*l));
      const wave=Math.sin(ph+t*1.47+v*4.2);
      const dx=(a-.5)*(39+v*219)+wave*(4+v*11);
      const len=(3+23*d*d)*(1+.94*v)*(.56+.69*shimmer);
      const alpha=strength*(.07+.56*shimmer*shimmer)*(1-.76*v)*(1-.57*Math.abs(a-.5));
      stroke(x+dx-len*.5,y+6+v*308+wave*(.42+v*1.72),len,.79+v*1.36,tint,alpha);
    }
  }
  function horizon(g,x,y,t,w,c,fixed=false){
    const {night,dusk,dawn,weather}=c;
    const daylight=1-ease((night-.04)/.66),clear=weather==='clear';
    g.save();
    if(daylight>0){
      const sunY=y-143+67*dusk+41*dawn+night*62;
      const r=19+13*dusk+6*dawn;
      g.globalAlpha=daylight*(clear?1:weather==='snow'?.42:.26);
      const rim=hex(mix([255,216,151],[255,151,91],dusk+.49*dawn));
      halo(g,x,sunY,351,282,rim,.52);
      halo(g,x,sunY,r*4.4,r*3.9,'#ffedb1',.85);
      halo(g,x,sunY,245,6.8,'#fff8da',clear?.32:.1);
      if(clear){
        const disc=g.createLinearGradient(0,sunY-r,0,sunY+r);
        disc.addColorStop(0,'#fffefa');disc.addColorStop(.66,'#fff8cf');disc.addColorStop(1,'#ffe9ac');
        g.fillStyle=disc;g.beginPath();g.arc(x,sunY,r,0,TAU);g.fill();
      }
      halo(g,x,y-2,326,34,'#ffe4b6',.36);
    }
    g.globalAlpha=clear?.46:.18;
    halo(g,x,y+46,68,108,hex(reflectedLight(c)),.67);
    if(!fixed)glints(x,y,c.elapsed??t,c,(u,v,len,h,col,a)=>{
      g.globalAlpha=a;g.fillStyle='#'+col.toString(16);g.fillRect(u,v,len,h);
    });
    g.restore();
  }
  function veil(g,x,w,h,c){
    const snow=c.weather==='snow',fog=g.createLinearGradient(0,0,0,h);
    fog.addColorStop(0,snow?'#85caff18':'#0c204448');
    fog.addColorStop(.43,snow?'#dfedfa0a':'#19334e1b');
    fog.addColorStop(.64,snow?'#f4fbff38':'#a0cce326');
    fog.addColorStop(.79,snow?'#acd3f016':'#7198b10c');
    fog.addColorStop(1,snow?'#41638f10':'#01142f34');
    g.fillStyle=fog;g.fillRect(x,0,w,h);
  }
  const frac=x=>x-Math.floor(x);
  // All three renderers use the same 1000-unit field and absolute time. More
  // distant drops are numerous but faint; near flakes catch a diffuse rim.
  const snowLayers=[[255,.72,.31,62],[152,1.18,.58,107],[58,1.92,.71,169]];
  const rainLayers=[[228,.78,.125,474],[142,1.16,.208,792],[59,1.64,.29,1130]];
  function precipitation(w,t,c,begin,mark,end){
    const snow=c.weather==='snow',layers=snow?snowLayers:rainLayers;
    const sway=.03*Math.sin(.91*t),span=w+112;
    let i=0;
    for(let j=0;j<3;j++){
      const [count,width,alpha,rate]=layers[j];
      begin(j,width,alpha);
      for(let n=0;n<count;n++,i++){
        const [a,b,d,l,ph]=field[i],speed=rate*(.77+.48*l);
        if(snow){
          const flutter=Math.sin(ph+t*(.92+d*.71));
          const x=frac(a+(flutter*(11+j*12)-t*speed*(.33+d*.38))/span)*span-56;
          const y=frac(b+(speed*t+8*Math.cos(ph+t*1.23))/1090)*1090-45;
          const r=width*(.77+1.23*d*d),dx=r*(.17+.33*l)*flutter;
          mark(x-dx,y+r*.15,x+dx,y-r*.15,r*2,j);
        }else{
          const lean=.195+.08*d+sway;
          const x=frac(a-(t*speed*(.195+.08*d)-.033*speed*Math.cos(.91*t))/span)*span-56;
          const y=frac(b+t*speed/1100)*1100-50,len=(8+j*8)*(1+.58*d);
          mark(x,y,x-len*lean,y+len,width,j);
        }
      }
      end(j);
    }
  }
  function rings(w,t,emit){
    for(let i=0;i<47;i++){
      const [a,b,d,l]=field[i],v=b*b,p=frac(t*(1.18+.61*l)+d*4);
      const x=w*(.535+(a-.5)*(.73-.49*v)),r=(4+v*15)*p;
      emit(x,666+v*332,r,l*2,.34*(1-p)*ease(p*6));
    }
  }
  function fall(g,w,t,c,opacity=1){
    const snow=c.weather==='snow';
    g.save();g.translate(-w*.5,0);g.lineCap='round';
    g.strokeStyle=g.fillStyle=snow?'#f5fcff':'#d9efff';
    precipitation(w,t,c,(_j,width,alpha)=>{
      g.globalAlpha=opacity*alpha;g.lineWidth=width;g.beginPath();
    },(x,y,u,v,d)=>{
      if(snow){
        const cx=(x+u)*.5,cy=(y+v)*.5,r=d*.5,rx=r+Math.abs(x-u)*.45;
        g.moveTo(cx+rx*Math.cos(-.39),cy+rx*Math.sin(-.39));
        g.ellipse(cx,cy,rx,r,-.39,0,TAU);
      }else{g.moveTo(x,y);g.lineTo(u,v)}
    },j=>{
      if(snow)g.fill();else g.stroke();
      if(j===2){
        g.globalAlpha*=.14;g.lineWidth*=2.1;g.stroke();
      }
    });
    g.restore();
  }
  function weather(g,w,t,c){
    if(!c)return;
    const clock=c.elapsed??t;
    moon(g,w*.189,181,c);
    if(c.weather==='clear')return;
    g.save();veil(g,-w*.5,w,1000,c);
    fall(g,w,clock,c);
    if(c.weather==='rain'){
      g.lineWidth=1.03;g.strokeStyle='#deefff';
      rings(w,clock,(x,y,r,a,alpha)=>{
        g.globalAlpha=alpha;g.beginPath();g.ellipse(x-w*.5,y,r,r*.14,0,a,TAU);g.stroke();
      });
    }
    g.restore();
  }
  return {palette,horizon,weather,setting,prefs,field,moon,glints,veil,precipitation,fall,rings,playback};
})();
