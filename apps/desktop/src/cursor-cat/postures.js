'use strict';

// Only a first frame. The animated model or its fallback atlas takes over as
// soon as it can draw. Both the roster and the stage use this same ordering.
(() => {
  const coats=['black','orange','maodie','yaya','lucille','phoebe','pig','aemeath'];
  const src=new URL('postures.webp',document.currentScript.src).href;
  let sheet;
  function prepare(){
    if(!sheet)sheet=Object.assign(new Image(),{src});
  }
  function draw(ctx,coat,x,y,s){
    const slot=coats.indexOf(coat);
    if(!sheet?.naturalWidth||slot<0)return;
    const side=160*s;
    ctx.drawImage(sheet,320*slot,0,320,320,x-side/2,y-side/2,side,side);
  }
  window.CursorPostures={coats:Object.freeze(coats),slot:coat=>coats.indexOf(coat),prepare,draw};
})();
