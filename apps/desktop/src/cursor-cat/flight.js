'use strict';
(() => {
  const surface=ShorePaper.surface();
  let current;
  window.catInput.listen(data=>{
    const a=ShorePaper.create({...data,reduce:data.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches});
    if(!a)return window.catInput.done();
    current=a;
    let start,reacted=false;
    document.body.dataset.scene=a.kind;
    document.body.dataset.origin='screen';
    function tick(time){
      start??=time;
      const ms=time-start;
      if(ms>=a.end){surface.clear();window.catInput.done();return}
      if(!a.reduce&&!reacted&&ms>=a.arrive-100){
        window.catInput.contact();reacted=true;
      }
      surface.render(a,ms);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  },({action})=>{if(current&&action==='reveal-type')current.revealed=true});
})();
