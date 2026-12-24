// Dissolve only real glyph ink. Layout and accessibility always belong to
// the original DOM text node. A replacement never waits on the animation.
const motionOff = matchMedia('(prefers-reduced-motion: reduce)');
const jobs = new Map();
const shades=['#f1fcff','#c6eeff','#99d7ff','#ffedbb','#ffdc94','#fffdf0'];
const limit=(t,a,b)=>Math.min(b,Math.max(a,t));
function rasterize(el, rect, css) {
  const scale=Math.min(2,devicePixelRatio||1);
  const w=Math.ceil((rect.width+4)*scale), h=Math.ceil((rect.height+4)*scale);
  if(w*h>800000 || !w || !h) return;
  const bitmap=document.createElement('canvas');
  bitmap.width=w;bitmap.height=h;
  const paint=bitmap.getContext('2d',{willReadFrequently:true});
  paint.scale(scale,scale);
  paint.font=css.fontStyle+' '+css.fontWeight+' '+css.fontSize+' '+css.fontFamily;
  paint.textAlign='center'; paint.textBaseline='middle';
  paint.fillStyle=css.color;
  const node=el.firstChild;
  if(node?.nodeType!==3 || node.length>220) return;
  // Actual character positions account for letter spacing, wrapped lines,
  // centered labels, mixed Latin/CJK and the host's fallback font choices.
  const range=document.createRange();
  let k=0;
  for(const cp of node.data){
    range.setStart(node,k); k+=cp.length; range.setEnd(node,k);
    if(!cp.trim()) continue;
    const r=range.getBoundingClientRect();
    const x=r.left-rect.left, y=r.top-rect.top;
    if(!r.width || x>=rect.width || y>=rect.height) continue;
    paint.fillText(cp,x+r.width/2+2,y+r.height/2+2);
  }
  return {bitmap,paint,w,h,scale};
}
function shatter(el,dir=1) {
  jobs.get(el)?.();
  if(motionOff.matches || document.hidden || !el.textContent || !el.isConnected || el.closest('[inert]'))return false;
  const rect=el.getBoundingClientRect();
  if(!rect.width||!rect.height||rect.y>innerHeight||rect.bottom<0)return false;
  const css=getComputedStyle(el);
  if(css.visibility==='hidden'||Number(css.opacity)<.55)return false;
  const raster=rasterize(el,rect,css);
  if(!raster)return false;
  const {bitmap,paint,w,h,scale}=raster;
  const pixels=paint.getImageData(0,0,w,h), rgba=pixels.data;
  const size=parseFloat(css.fontSize);
  const big=size>=32, stride=big?Math.max(2,Math.round(2.05*scale)):Math.max(1,Math.round(scale));
  const parts=[], cuts=Array.from({length:80},()=>[]);
  let x0=w,x1=0;
  for(let i=3;i<rgba.length;i+=4)if(rgba[i]>40){
    const x=((i-3)/4)%w;
    x0=Math.min(x,x0);x1=Math.max(x,x1);
  }
  if(x0>=x1)return false;
  // Irregular advancing front. An alpha bin is erased once, exactly when
  // fragments from that part of the stroke break free.
  for(let y=0;y<h;y+=stride)for(let x=0;x<w;x+=stride){
    const u=(x-x0)/(x1-x0), v=y/h;
    const noise=.08*Math.sin(11*v+8*u)+.065*Math.cos(8*v-15*u);
    const bin=limit(Math.floor(5+52*(dir===1?u:1-u)+65*noise+13*Math.random()),0,79);
    let count=0,alpha=0;
    for(let j=y;j<Math.min(h,y+stride);j++)for(let i=x;i<Math.min(w,x+stride);i++){
      const p=(j*w+i)*4+3;
      if(rgba[p]>0){cuts[bin].push(p);count++;alpha+=rgba[p];}
    }
    if(!count || alpha/count<34)continue;
    const z=Math.random(), wind=Math.random();
    const upward=rect.top<45?-1:1;
    parts.push({
      x:x/scale,y:y/scale, birth:bin/79,life:.46+Math.random()*.54,
      dx:dir*(.17+z*1.15),dy:upward*(.14+wind*.77),
      swirl:Math.random()*6.28, radius:(.38+Math.pow(z,3)*1.26)*(big?1.48:1),
      aspect:Math.random()>.88?2.5:1,ink:shades[Math.floor(Math.random()*shades.length)],
      light:alpha/count/255, sparkle:Math.random()<.026
    });
  }
  if(!parts.length)return false;
  if(jobs.size>=5)jobs.values().next().value();
  const canvas=document.createElement('canvas'), dx=big?170:100,dy=big?150:94;
  const width=w/scale+dx*2,height=h/scale+dy*2;
  canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
  canvas.className='dissolving-ink';
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;z-index:2147483600;pointer-events:none;width:'+width+'px;height:'+height+
    'px;left:'+(rect.left-dx-2)+'px;top:'+(rect.top-dy-2)+'px;';
  document.body.append(canvas);
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);ctx.translate(dx,dy);
  let request, next=0;
  function stop(){cancelAnimationFrame(request);canvas.remove();jobs.delete(el);}
  jobs.set(el,stop);
  const start=performance.now(), fracture=big?425:300, coast=big?945:755;
  const skip=Math.max(1,Math.ceil(parts.length/(big?2900:1250)));
  function draw(now){
    const t=now-start;
    if(t>fracture+coast || motionOff.matches || document.hidden || !el.isConnected)return stop();
    ctx.clearRect(-dx,-dy,width,height);
    if(next<80){
      while(next<=Math.min(79,Math.floor(t/ fracture*79))){
        for(const index of cuts[next++]) rgba[index]=0;
      }
      paint.putImageData(pixels,0,0);
      ctx.globalAlpha=1;
      ctx.drawImage(bitmap,0,0,w/scale,h/scale);
    }
    for(let i=0;i<parts.length;i+=skip){
      const p=parts[i], life=(t-p.birth*fracture)/(p.life*coast);
      if(life<0||life>=1)continue;
      const e=life*(.5+.5*life), turn=life*8+p.swirl;
      const x=p.x+dx*.76*p.dx*e+life*16*Math.sin(turn+p.y*.065);
      const y=p.y-dy*.86*p.dy*life+life*(14*Math.cos(turn+p.x*.045)+5*Math.sin(2*turn));
      const r=p.radius*(1-.68*life);
      ctx.globalAlpha=Math.min(1,p.light*1.45)*(1-life*life)*(.8+.2*Math.cos(turn*2.1));
      ctx.fillStyle=p.ink;
      ctx.fillRect(x,y,r*p.aspect,r);
      if(p.sparkle && life<.7){
        ctx.fillRect(x-1.8*r,y,r*4,.66);
        ctx.fillRect(x,y-2.7*r,.66,r*6);
      }
    }
    request=requestAnimationFrame(draw);
  }
  draw(start);
  return true;
}
function replace(el,value,dir=1){
  if (!el) return;
  if (window.Lettering && el.getRootNode().host?.hasAttribute('desktop')) {
    const size = { modelName: 46, displayName: 56, bookName: 30 }[el.id];
    if (size) return window.Lettering.name(el, value, size);
  }
  if (el.textContent === value) return;
  for(const a of el.getAnimations())if(a.id==='ink-in')a.cancel();
  const active=shatter(el,dir);
  el.textContent=value;
  if(!active||!value)return;
  const start=dir===1?'inset(0 100% 0 0)':'inset(0 0 0 100%)';
  const a=el.animate([{opacity:0,clipPath:start},{opacity:1,clipPath:'inset(-10% -5% -10% -5%)'}],
    {duration:375,delay:186,fill:'backwards',easing:'cubic-bezier(.2,.8,.19,1)'});
  a.id='ink-in';
}
function clear(){for(const cancel of [...jobs.values()])cancel();}
for(const name of ['resize','pagehide','pet-page'])window.addEventListener(name,clear);
document.addEventListener('visibilitychange',clear);
window.ShoreInk={replace,shatter,clear};
