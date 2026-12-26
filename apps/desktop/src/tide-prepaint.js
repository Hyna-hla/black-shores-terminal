'use strict';
// The worker owns the paints. Only pixel buffers cross threads, so the window can
// keep drawing after the worker releases its rendering context.
importScripts('./tide-light.js','./tide-harbor.js');
self.onmessage=({data:{colors,width}})=>{
  try{
    const scene=self.ShoreHarbor.scenery(colors,width),images={};
    for(const key of ['far','near','spark','slope']){
      const layer=scene[key];
      images[key]=layer.getContext('2d').getImageData(0,0,layer.width,layer.height);
    }
    self.postMessage({w:width,images},Object.values(images).map(im=>im.data.buffer));
  }catch(error){self.postMessage({error:String(error?.message||error)})}
};
