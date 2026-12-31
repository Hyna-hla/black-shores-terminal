'use strict';
const {app,BrowserWindow}=require('electron');
const path=require('node:path'),fs=require('node:fs');
const dst=path.resolve(__dirname,'../../apps/desktop/src/cursor-cat');
app.setPath('userData',path.resolve('proof/pals-atlas-profile'));
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.whenReady().then(async()=>{
  const w=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});
  w.webContents.on('console-message',(_,level,msg,line,file)=>console.log(level,msg,line,file));
  await w.loadFile(path.join(__dirname,'atlas.html'));
  const proof=process.argv.includes('--proof');
  for(const id of ['pig','aemeath'])for(const page of proof?['proof']:['fallback','actions']){
    const data=await w.webContents.executeJavaScript('('+paint.toString()+')('+JSON.stringify(id)+','+JSON.stringify(page)+')');
    const file=proof?path.resolve('proof/'+id+'-poses.png'):path.join(dst,id+'-'+page+'.webp');
    fs.writeFileSync(file,Buffer.from(data.split(',')[1],'base64'));
    console.log(file,fs.statSync(file).size);
  }
  app.quit();
}).catch(e=>{console.error(e);app.exit(1)});
async function paint(id,page){
  await PalRenderer.load(id);
  const proof=page==='proof';
  const frames=Object.entries(PalRig.sheet.frames[id]).filter(([,clip])=>clip.page===page);
  const count=frames.reduce((v,[,a])=>v+a.count,0);
  const c=document.createElement('canvas'),u=proof?265:PalRig.sheet.cell,cols=proof?4:PalRig.sheet.columns;
  c.width=cols*u;c.height=proof?4*u:Math.ceil(count/cols)*u;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
  function draw(i,key,t,live,baked){
    const f=baked||PalRig.sample(id,key,t,live),img=PalRenderer.render(id,f,PalRenderer.project(id,f));
    if(!img)throw Error('WebGL2 unavailable');
    const x=i%cols*u,y=Math.floor(i/cols)*u;
    if(proof){ctx.fillStyle=(i+Math.floor(i/cols))%2?'#24415c':'#f1e8db';ctx.fillRect(x,y,u,u)}
    ctx.drawImage(img,x,y,u,u);
  }
  if(proof){
    for(const [i,yaw] of [0,-.68,1.57,3.14].entries())draw(i,'idle',.7,{yaw});
    const acts=id==='pig'?[['flip',.59],['flip',1.4],['flop',2.2],['boop',.42],['poke',.32],['hungry',1.95]]:
      [['console',1.05],['console',2.18],['console',2.9],['cool',1.7],['stretch',1.45],['leap',.6]];
    acts.forEach(([key,t],i)=>draw(4+i,key,t,{yaw:id==='pig'?-.63:-.28}));
    for(let i=0;i<6;i++)draw(10+i,'idle',.4,{yaw:[0,-.46,.46,-1,1.4,2.37][i],
      phase:.7+i*1.6,walk:+(i>2),hit:i>2?{}:{amount:1,pair:+(i===0),side:i===1?-1:1}});
  }else{
    for(const [key,{first,count:n}] of frames)for(let k=0;k<n;k++){
      draw(first+k,key,0,null,PalRig.atlasPose(id,key,k));
    }
    const pixels=ctx.getImageData(0,0,c.width,c.height).data;
    for(let i=0;i<count;i++){
      let visible=0;
      for(let y=0;y<u;y++)for(let x=0;x<u;x++){
        const alpha=pixels[4*((Math.floor(i/cols)*u+y)*c.width+i%cols*u+x)+3];
        if(alpha>90&&(x===0||y===0||x===u-1||y===u-1))throw Error(id+' '+page+' cropped frame '+i);
        if(alpha>160)visible++;
      }
      if(visible<1800)throw Error(id+' '+page+' empty frame '+i);
    }
  }
  return c.toDataURL(proof?'image/png':'image/webp',.94);
}
