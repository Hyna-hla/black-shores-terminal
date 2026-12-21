// A family of phase-shifted sine waves, pinched at the ends. The two
// Gaussian envelopes follow the cursor and rise with each gesture.
export function harmonic(node){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  node.append(canvas);
  const g=canvas.getContext('2d');
  let frame, last=-Infinity, visible=false, kick=0, at=.38, target=.38, drive=0;
  let w,h,stroke,base;
  function size(){
    const {width,height}=node.getBoundingClientRect();
    if(!width || !height)return;
    const dpr=Math.min(2,devicePixelRatio);
    w=width;h=height;
    canvas.width=w*dpr;canvas.height=h*dpr;g.setTransform(dpr,0,0,dpr,0,0);
    stroke=g.createLinearGradient(0,0,w,0);
    stroke.addColorStop(0,'#ffd79900');stroke.addColorStop(.14,'#fff0bd');
    stroke.addColorStop(.48,'#f3e7c2');stroke.addColorStop(.74,'#8de6ff');stroke.addColorStop(1,'#90ceff00');
    base=getComputedStyle(node).color;
    render(performance.now());
  }
  function render(ms){
    if(!w)return;
    const t=reduced.matches?1:ms/1370;
    g.clearRect(0,0,w,h);g.strokeStyle=stroke;
    const amp=reduced.matches?0:kick;
    const center=at+.071*Math.sin(t*1.52);
    const secondary=.69+.06*Math.cos(t*1.22);
    for(let j=0;j<17;j++){
      const f=j/16, q=f*2-1;
      g.globalAlpha=(j===0||j===16||j===8)?.93:.41;g.lineWidth=j===8?1.15:.56;
      g.beginPath();
      for(let x=0;x<=w;x+=1.75){
        const u=x/w;
        const a=Math.exp(-Math.pow((u-center)*7.7,2));
        const b=Math.exp(-Math.pow((u-secondary)*10.1,2));
        const env=(.1+1.02*a+.55*b)*Math.sin(Math.PI*u);
        const phase=13*u+1.24*t+q*2.95;
        const trace=.72*Math.sin(phase)+.25*Math.sin(27*u-1.73*t-3*q)+.17*q;
        const y=h*.5+h*.345*(1+amp*.6)*env*trace;
        g.lineTo(x,y);
      }
      g.stroke();
    }
    g.globalAlpha=1;g.fillStyle=base;
    g.beginPath();g.moveTo(2,h/2);g.lineTo(6,h/2-2.5);g.lineTo(10,h/2);g.lineTo(6,h/2+2.5);g.fill();
  }
  function tick(now){
    if(!visible||document.hidden||reduced.matches)return;
    if(now-last>38){
      at+=(target-at)*.22;
      kick+=(drive-kick)*.13;
      last=now;
      render(now);
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    if(!visible || document.hidden || document.documentElement.classList.contains('atlas-visible'))return;
    size();
    if(!reduced.matches)frame=requestAnimationFrame(tick);
  }
  new ResizeObserver(size).observe(node);
  new IntersectionObserver(([s])=>{visible=s.isIntersecting;sync();}).observe(node);
  window.addEventListener('pet-page',sync);
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  node.addEventListener('pointermove',e=>{
    if(reduced.matches)return;
    const b=node.getBoundingClientRect();
    target=.14+.69*(e.clientX-b.left)/w;drive=.84;
  });
  node.addEventListener('pointerleave',()=>{target=.38;drive=0;});
  return ()=>{kick=1;};
}
