'use strict';

// Run with the desktop Electron binary. The normal path writes review copies
// to proof/. Pass --write to update only the five shipped software sheets.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const src=path.resolve(__dirname,'../../apps/desktop/src/cursor-cat');
const proof=path.resolve('proof/cursor-motion-sheets');
const out=process.argv.includes('--write')?src:proof;
fs.mkdirSync(proof,{recursive:true});
app.setPath('userData',path.join(proof,'profile'));
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,webPreferences:{
    preload:path.join(src,'preload.cjs'),sandbox:true,contextIsolation:true,backgroundThrottling:false
  }});
  await win.loadFile(path.join(src,'index.html'));
  const wc=win.webContents;
  const tables=await wc.executeJavaScript('CursorSheets.tables');
  for(const [id,pages] of Object.entries(tables))for(const page of Object.keys(pages)){
    const name=id+'-'+page;
    const data=await wc.executeJavaScript('('+bake.toString()+')('+JSON.stringify(id)+','+JSON.stringify(page)+')');
    const file=path.join(out,name+'.webp');
    fs.writeFileSync(file,Buffer.from(data.url.split(',')[1],'base64'));
    console.log(name,data.frames,'frames',fs.statSync(file).size,'bytes');
  }
  win.destroy();app.quit();
}).catch(e=>{console.error(e);app.exit(1)});

async function bake(id,page){
  const {side,cell,columns,tables}=CursorSheets;
  const [w,h]=cell(id,page);
  const defs=tables[id][page],lucille=id==='lucille';
  const frames=Object.values(defs).reduce((sum,[n])=>sum+n,0);
  const sheet=document.createElement('canvas'),scratch=document.createElement('canvas');
  sheet.width=columns*w;sheet.height=Math.ceil(frames/columns)*h;
  const target=sheet.getContext('2d',{willReadFrequently:true});
  target.imageSmoothingQuality='high';
  const ctx=scratch.getContext('2d');
  let mesh,slot=0;
  ctx.drawImage=image=>{
    // Yaya also composites rectangular foreground and water canvases.
    if(image instanceof HTMLCanvasElement&&image.width===image.height)mesh=image;
  };
  // Sample skin only. Live screen-space props need their own anchors and depth.
  function capture(scene){
    mesh=null;
    scene.drawCat(ctx);
    if(!mesh)throw Error(id+' mesh unavailable at frame '+slot);
    const k=mesh.width/side;
    target.drawImage(mesh,(side-w)*k/2,(side-h)*k/2,w*k,h*k,slot%columns*w,Math.floor(slot/columns)*h,w,h);
    slot++;
  }
  const warm=new CursorCatScene(640,360,id,1,true);
  warm.input({x:300,y:180},0);warm.step(0);
  const deadline=performance.now()+9000;
  while(!mesh){
    warm.drawCat(ctx);
    if(performance.now()>deadline)throw Error('Real WebGL 2 required for '+id);
    await new Promise(resolve=>setTimeout(resolve,16));
  }
  for(const [name,[n,d]] of Object.entries(defs)){
    const scene=new CursorCatScene(1000,600,id,1,true);
    const fishing=name==='fish'||name==='fishLeft',lying=lucille&&(name==='sleep'||name==='curl');
    const x=fishing?(name==='fish'?453:547):lying?60:390,y=fishing?524:lying?529:335;
    scene.loop=scene.autoFish=false;
    scene.input({x,y},0);scene.step(0);
    const c=scene.cat;
    let now=0;
    const angle={front:.02,quarter:.72,walk:1.48,run:1.48,away:2.37,back:3.12,turn:3.14}[name];
    let speed=angle==null?0:name==='run'?303:name==='walk'?96:151;
    const tick=dt=>{
      now+=dt;
      if(speed)c.windowVelocity={vx:speed*Math.sin(angle),vy:speed*Math.cos(angle),when:now};
      scene.step(now);
    };
    const advance=until=>{while(until>now+.0001)tick(Math.min(1000/120,until-now))};
    advance(940);
    let at=now;
    if(name==='turn'){
      speed=0;c.windowVelocity=null;
    }else if(speed){
      // Phase zero is the first planted sole. Do not start mid-stride.
      let prev=c.steps.phase;
      do{prev=c.steps.phase;tick(1000/240)}while(c.steps.phase>=prev&&now<2600);
    }else if(lying){
      c.nest(now,true);at=c.den.born+c.den.dur+(name==='sleep'?2160:0);
    }else if(fishing){
      c.goFish(now,null,true);at=c.trip.arrival;
    }else if(!lucille&&(name==='sleep'||name==='rest')){
      at=c.touched+6500+(name==='sleep'?1650:0);
    }else if(name==='touch'||name==='catch'){
      const pair=name==='catch';
      c.press(pair?'both':'left',x+(pair?0:30),y+(pair?20:11),now);
      c.motion.stroke.held=true;
    }else if(name==='dance'){
      scene.loop=true;
      if(lucille)c.press('dance',x,y,now);
      else c.danceStart=now;
      at+=1000*d; // settle at least one complete cycle before recording
    }else if(name!=='idle'){
      if(lucille)c.press(name,x,y,now);
      else c.play(name,now);
      if(name==='laugh')at+=500;
    }
    for(let i=0;i<n;i++){
      if(name==='turn'){
        const angle=Math.PI*(1-(i+.5)/n);
        while(Math.abs(c.motion.yaw)>angle&&now<2100)tick(1000/480);
        if(Math.abs(Math.abs(c.motion.yaw)-angle)>.06)throw Error(id+' missing pivot '+i);
      }else if(speed){
        while(c.steps.phase<(i+.5)/n&&now<4200)tick(1000/360);
      }else advance(at+1000*d*(i+.5)/n);
      capture(scene);
    }
  }
  // Refuse to ship a partial atlas if a context was lost during readback.
  const bytes=target.getImageData(0,0,sheet.width,sheet.height).data;
  for(let i=0;i<frames;i++){
    let opaque=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=(i%columns)*w+x,v=Math.floor(i/columns)*h+y;
      const alpha=bytes[4*(v*sheet.width+u)+3];
      if(alpha>60&&(x===0||x===w-1||y===0||y===h-1))throw Error(id+' '+page+' cropped frame '+i);
      if(alpha>120)opaque++;
    }
    if(opaque<1500)throw Error(id+' '+page+' empty frame '+i);
  }
  return {frames,url:sheet.toDataURL('image/webp',.93)};
}
