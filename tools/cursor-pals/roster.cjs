'use strict';

// Run with the desktop Electron executable after stage-assets.mjs.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../apps/desktop/src/cursor-cat');
const out=process.argv.includes('--write')?root:path.resolve('proof/cursor-roster');
const profile=path.resolve('proof/cursor-roster-session');
fs.mkdirSync(profile,{recursive:true});
app.setPath('userData',profile);
app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false,webPreferences:{
    preload:path.join(root,'preload.cjs'),sandbox:true,contextIsolation:true,backgroundThrottling:false
  }});
  await w.loadFile(path.join(root,'index.html'));
  const result=await w.webContents.executeJavaScript('('+capture.toString()+')()');
  fs.mkdirSync(out,{recursive:true});
  for(const [name,data] of Object.entries(result)){
    const file=path.join(out,name+'.webp');
    fs.writeFileSync(file,Buffer.from(data.split(',')[1],'base64'));
    console.log(file);
  }
  w.destroy();
  app.quit();
}).catch(e=>{console.error(e);app.exit(1)});

async function capture(){
  const {coats}=CursorPostures;
  // Never capture a previous edition of the sheet while a rig is warming up.
  window.CursorPostures=undefined;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function board(w,h){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    return canvas.getContext('2d',{willReadFrequently:true});
  }
  const still=board(coats.length*320,320),icons=board(coats.length*80,80);
  const crop={black:[-8,-16,60],orange:[6,-2,64],maodie:[2,-6,72],yaya:[0,-22,76],
    lucille:[0,-21,78],phoebe:[0,-21,86],pig:[-20,-5,79],aemeath:[0,-18,93]};
  const angle={black:-.57,orange:.68,maodie:.22};
  for(const [slot,name] of coats.entries()){
    const scene=new CursorCatScene(390,300,name,1,true);
    scene.loop=scene.autoFish=scene.phoebeSit=false;
    scene.input({x:195,y:150},0);scene.step(0);
    if(name==='pig'||name==='aemeath')await PalRenderer.load(name);
    const c=board(320,320);c.scale(2,2);
    // The lower-resolution software sheets can finish loading before the
    // actual mesh. Wait for a canvas draw before using a skinned portrait.
    const drawImage=c.drawImage.bind(c);
    let rendered=name in angle;
    c.drawImage=(source,...args)=>{
      if(source instanceof HTMLCanvasElement||source instanceof OffscreenCanvas)rendered=true;
      drawImage(source,...args);
    };
    function draw(){
      c.clearRect(0,0,160,160);c.save();
      c.translate(80-scene.pose.x-scene.dx,(name in angle?123:80)-scene.pose.y-scene.dy);
      scene.drawCat(c);c.restore();
    }
    draw();
    const stop=name==='pig'?740:name==='aemeath'?590:name==='phoebe'?620:820;
    for(let t=16;t<=stop;t+=16)scene.step(t);
    if(name in angle){
      if(name!=='orange'){
        scene.pinTo('sit','right',820);
        for(let t=836;t<2020;t+=16)scene.step(t);
      }
      const p=scene.pose.pose;
      p.root.yaw=angle[name];p.head.yaw=-p.root.yaw*.71;
      p.head.pitch={black:-.21,orange:-.15,maodie:-.1}[name];p.head.roll=-.03;
    }
    const until=performance.now()+6500;
    for(;;){
      draw();
      const d=c.getImageData(0,0,320,320).data;
      let ink=0;
      for(let k=3;k<d.length;k+=4)if(d[k]>100)ink++;
      if(ink>5200&&rendered)break;
      if(performance.now()>until)throw Error('Incomplete model: '+name);
      await wait(32);
    }
    still.drawImage(c.canvas,slot*320,0);
    const [x,y,d]=crop[name];
    icons.imageSmoothingQuality='high';
    icons.drawImage(c.canvas,160+2*x-d,160+2*y-d,d*2,d*2,slot*80,0,80,80);
  }
  return {portraits:icons.canvas.toDataURL('image/webp',.96),postures:still.canvas.toDataURL('image/webp',.96)};
}
