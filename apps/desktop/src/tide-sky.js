'use strict';
// Colours are sampled at the start of a screening. No geolocation, clock polling or network I/O.
window.ShoreSky=(()=>{
  const PI=Math.PI, TAU=PI*2;
  const clip=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
  const ease=x=>(x=clip(x),x*x*(3-2*x));
  const prefs={light:['auto','dawn','day','dusk','night'],weather:['clear','rain','snow'],plane:['on','off']};
  const setting=k=>{try{const v=localStorage.getItem('shore-sky-'+k);if(prefs[k].includes(v))return v}catch{}return prefs[k][0]};
  const colors={
    // Zenith, upper clouds, low sky, horizon and mist. Four water stops,
    // three for the title, three mountain ridges, five for the lighthouse.
    dawn:'464579 9284b6 f5b5b0 ffdbbc c899b0  867eab cfa0bc 977fab 454574  8585b6 e7dbef 9b9fc5  ac87a3 756490 544575  28214b 564f83 9995c7 e7d2dd fff7dc  36346d 6d4976 ffd592',
    day:'497fbb 8bbce8 cbe4ef fff1ce b6d6e8  78afd3 c1e3ee 89bfdb 386b9e  94c3ef e4f4fe a1c3e5  a2c5dc 74a6d0 4b75a4  0b284f 225897 649fcb b7def8 fffbe8  103b72 2e73ad f8c471',
    dusk:'453c78 996388 e78766 ffca87 ec9877  a45c60 fba673 b7666d 392e59  a15e78 ffddc0 c77975  c37a75 94536c 593856  231b3d 502e5b 9c5472 ed9473 fff2c2  3d2453 8a3e5b ffd57c',
    night:'080f2b 152a57 304a80 697aba 324975  212b3d 35415b 1d2739 080e17  091a38 244378 0e1c40  3e5285 27396b 16284f  060b13 192539 425776 94aaca fff1de  c2e5ff 77bffa ffd896',
  };
  const rgb=h=>[0,2,4].map(i=>Number.parseInt(h.slice(i,i+2),16));
  const mix=(a,b,w)=>a.map((x,i)=>x+(b[i]-x)*w);
  const hex=v=>'#'+v.map(n=>clip(Math.round(n),0,255).toString(16).padStart(2,'0')).join('');
  for(const k in colors)colors[k]=colors[k].split(/\s+/).map(rgb);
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
    const shade=wet?.64:snow?.66:0;
    const values=colors[a].map((c,i)=>{
      const pixel=mix(c,colors[b][i],t);
      const l=(pixel[0]*.25+pixel[1]*.58+pixel[2]*.17);
      const cool=wet?l*.68:l*.86+39*(1-night*.85);
      const toned=mix(pixel,[cool*.8,cool*.96,cool*1.07+9],i>=19?0:i>13?shade*.54:shade);
      return toned.map(x=>clip(i<14?x*(tone==='low'?.9:tone==='bright'?1.09:1):x,0,255));
    });
    const p=values.map(hex);
    const ink=night>.68;
    return {sky:p.slice(0,5),water:p.slice(5,9),fog:p.slice(9,12),ridges:p.slice(12,15),tower:values.slice(15,20),
      ink:ink?'#caeaff':p[20],fine:ink?'#83d0ff':p[21],gold:p[22],night,dusk,dawn,weather,
      beam:(tone==='low'?.56:tone==='bright'?.96:.77)*(1-.58*night)*(1-.43*dusk)*(wet?.52:1)};
  }
  let seed=7121;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const field=Array.from({length:830},()=>[rand(),rand(),rand(),rand(),rand()*TAU]);
  function horizon(g,x,y,t,w,c,fixed=false){
    const {night,dusk,dawn,weather}=c;
    if(night>.82)return;const clear=weather==='clear';
    g.save();
    if(!fixed&&night>.04&&clear){
      g.fillStyle='#dbedff';
      for(let i=0;i<380;i++){
        const [a,b,d,l,ph]=field[i];
        const px=(a-.5)*w,py=b*565;
        const r=.8+d**4*2.3;
        g.globalAlpha=night*(.52+.35*Math.cos(ph+2*t))*(1-b*b);
        g.fillRect(px,py,r,r);
        if(l<.056){g.fillRect(px+r*.3,py-r*1.8,.8,r*4.2);g.fillRect(px-r*1.8,py+r*.3,r*4.2,.8)}
      }
    }
    const sunY=y-90-dawn*29-night*366;
    const radius=18+16*dusk+night*13;
    g.globalAlpha=clear?.98:.28;
    const glow=g.createRadialGradient(x,sunY,0,x,sunY,night>.5?235:348);
    glow.addColorStop(0,night>.5?'#f0faff':'#ffffe8');
    glow.addColorStop(.17,night>.5?'#94caff61':'#ffe299a4');
    glow.addColorStop(1,night>.5?'#579bff00':'#ffc86900');
    g.fillStyle=glow;g.fillRect(x-355,sunY-355,710,710);
    if(clear){
      g.globalAlpha=.72+.16*dusk;g.fillStyle=night>.5?'#effaff':'#ffffe5';
      g.beginPath();g.arc(x,sunY,radius,0,TAU);g.fill();
      if(night>.5){
        g.save();g.clip();g.globalAlpha=.96*night;
        g.fillStyle='#344f7a';g.beginPath();g.arc(x-11,sunY-6,radius*.97,0,TAU);g.fill();g.restore();
      }else{
        const ray=g.createLinearGradient(x-290,0,x+290,0);
        ray.addColorStop(0,'#fff5ce00');ray.addColorStop(.5,'#fffef2');ray.addColorStop(1,'#fff5ce00');
        g.fillStyle=ray;g.fillRect(x-290,sunY-1,580,2);
      }
      g.fillStyle=night>.5?'#b9e1ff':'#fff3c6';
      if(!fixed)for(let i=0;i<95;i++){
        const [a,b,d,l,ph]=field[i];
        g.globalAlpha=(.06+l*.44)*(1-b*.78);
        g.fillRect(x+Math.sin(ph+t*2)*d*(65+b*110)-a*28,y+302*b*b,6+a*59,.7+1.8*b);
      }
    }
    g.restore();
  }
  const frac=x=>x-Math.floor(x);
  function weather(g,w,t,c){
    if(!c||c.weather==='clear')return;
    const snow=c.weather==='snow',v=(c.elapsed??t)*.87;
    g.save();
    const veil=g.createLinearGradient(0,0,0,1000);
    veil.addColorStop(0,snow?'#c4e6ff2b':'#16284858');
    veil.addColorStop(.55,snow?'#eeeef617':'#29435725');
    veil.addColorStop(.71,snow?'#f4fbff4a':'#9cc4de40');
    veil.addColorStop(1,snow?'#5591bb19':'#0017332d');
    g.fillStyle=veil;g.fillRect(-w*.5,0,w,1000);
    const wind=.13*Math.sin(t*4.6);
    g.strokeStyle=g.fillStyle='#f2fbff';g.lineCap='round';
    // Three depth layers. Use one path per depth instead of many filtered nodes.
    for(let j=0;j<3;j++){
      g.globalAlpha=(snow?.34:.16)+j*(snow?.2:.069);
      g.lineWidth=[.82,1.35,2][j];g.beginPath();
      for(let i=j;i<(snow?818:521);i+=3){
        const [a,b,d,l,ph]=field[i],z=.44+j*.39;
        if(snow){
          const x=(frac(a-v*z*(.21+d*.2)+.03*Math.sin(v*4+ph))-.5)*(w+70);
          const y=frac(b+v*z*(.12+l*.16)+.022*Math.sin(v*4+ph))*1090-35;
          const r=z*(.67+d*d*2.88);
          g.moveTo(x+2.3*r,y);g.ellipse(x,y,r*(1.15+j*.43),r,-.51+wind,0,TAU);
        }else{
          const x=(frac(a-v*z*(.11+d*.1))-.5)*(w+90),y=frac(b+v*z*(.94+d*.65))*1080-60;
          const len=z*(16+d*34);
          g.moveTo(x,y);g.lineTo(x-len*(.24+l*.09),y+len);
        }
      }
      if(snow)g.fill();else g.stroke();
    }
    if(!snow){
      g.lineWidth=1.3;
      for(let i=0;i<106;i++){
        const [a,b,d,l]=field[i],p=frac(v*1.98+d*4),r=(8+b*19)*p;
        g.globalAlpha=(1-p)*.5;g.beginPath();g.ellipse((a-.5)*w,697+b*301,r,r*.14,0,l*2,TAU);g.stroke();
      }
    }
    g.restore();
  }
  return {palette,horizon,weather,setting,prefs,field};
})();
