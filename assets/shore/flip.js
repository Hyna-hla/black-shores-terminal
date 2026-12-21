// Only scenery is tiled, never HTML controls or the live WebGL surface.
// Each face uses coordinates in the same, full-size background plane.
const running=new WeakMap();
export function captureScene(el) {
  const css=getComputedStyle(el);
  return {image:css.backgroundImage,position:css.backgroundPosition,size:css.backgroundSize};
}
export function flipScene(el,before) {
  running.get(el)?.();
  const after=captureScene(el);
  if(!before||before.image==='none'||before.image===after.image||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const w=el.clientWidth,h=el.clientHeight;
  if(!w||!h)return;
  const layer=document.createElement('section');
  layer.className='flipBoard';
  layer.setAttribute('aria-hidden','true');
  const cols=w<h?5:8, rows=Math.min(9,Math.round(h*cols/w));
  const pieces=document.createDocumentFragment();
  let last=0;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const x=Math.round(c*w/cols),y=Math.round(r*h/rows);
    const width=Math.round((c+1)*w/cols)-x,height=Math.round((r+1)*h/rows)-y;
    const axis=(c+2*r+Math.floor(c*r/3))%3===0?'X':'Y';
    const delay=Math.round(246*(c/cols*.76+r/rows*.24)+52*(1+Math.sin(c*3.1+r*1.24)));
    const slot=document.createElement('span');
    slot.style.cssText='left:'+x+'px;top:'+y+'px;width:'+width+'px;height:'+height+'px;--lag:'+delay+'ms';
    const unit=document.createElement('i');
    unit.className='turn'+axis;
    for(const scene of [before,after]){
      const face=document.createElement('b');
      const crop=document.createElement('i');
      crop.style.cssText='position:absolute;left:'+(-x)+'px;top:'+(-y)+'px;width:'+w+'px;height:'+h+'px;';
      crop.style.backgroundImage=scene.image;
      crop.style.backgroundSize=scene.size;
      crop.style.backgroundPosition=scene.position;
      crop.style.backgroundRepeat='no-repeat';
      face.append(crop);
      unit.append(face);
    }
    slot.append(unit);pieces.append(slot);
    last=Math.max(last,delay);
  }
  layer.append(pieces);el.append(layer);
  const timer=setTimeout(stop,last+540);
  function stop(){
    clearTimeout(timer);layer.remove();running.delete(el);
    window.removeEventListener('resize',stop);
    window.removeEventListener('pet-page',stop);
  }
  running.set(el,stop);
  window.addEventListener('resize',stop);
  window.addEventListener('pet-page',stop);
}
