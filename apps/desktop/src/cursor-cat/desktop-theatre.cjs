'use strict';

const path = require('node:path');

// The avatar lives in its own small square. A short-lived, unfocusable
// surface carries the rest of the paper trail outside that square.
function createDesktopTheatre({BrowserWindow,screen,allowed}) {
  let nextTicket=0, active=null;
  function stop(){
    const job=active;
    if(!job)return;
    active=null;
    clearTimeout(job.timer);
    if(!job.target.isDestroyed()){
      job.target.webContents.ipc?.removeListener('paper:ready',job.accept);
      job.target.removeListener('move',stop);
      job.target.removeListener('hide',stop);
    }
    if(job.stage&&!job.stage.isDestroyed())job.stage.destroy();
  }
  function offer(target,paper){
    if(active||!target||target.isDestroyed()||!target.isVisible()||!allowed(false))return false;
    const job=active={target,ticket:++nextTicket};
    const alive=()=>active===job;
    const finish=()=>{if(alive())stop()};
    job.timer=setTimeout(finish,1300);
    job.accept=(_ev,id,width)=>{
      if(!alive()||id!==job.ticket)return;
      target.webContents.ipc.removeListener('paper:ready',job.accept);
      if(!allowed(false)||!Number.isFinite(width)||width<1)return finish();
      const box=target.getContentBounds();
      const mid={x:Math.round(box.x+box.width*.5),y:Math.round(box.y+box.height*.5)};
      const display=screen.getDisplayNearestPoint(mid);
      const b=display.bounds,w=display.workArea||b;
      const dir=paper.origin.x<mid.x?-1:1;
      const size=Math.min(box.width,width);
      const data={
        x:mid.x-b.x+dir*size*.24,
        y:mid.y-b.y+size*.24,
        dir,scale:Math.max(.93,Math.min(1.28,size/161)),
        area:{x:w.x-b.x,y:w.y-b.y,width:w.width,height:w.height},
        ...paper,desktop:true,
        origin:paper.origin?{...paper.origin,x:paper.origin.x-b.x,y:paper.origin.y-b.y}:null,
      };
      let stage;
      try{
        stage=job.stage=new BrowserWindow({
          ...b,height:b.height-1,transparent:true,show:false,frame:false,
          focusable:false,skipTaskbar:true,thickFrame:false,hasShadow:false,
          minimizable:false,maximizable:false,fullscreenable:false,roundedCorners:false,
          backgroundColor:'#00000000',alwaysOnTop:true,
          webPreferences:{
            preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
            nodeIntegration:false,backgroundThrottling:false,
          },
        });
        stage.setIgnoreMouseEvents(true);
        stage.setBounds({...b,height:b.height-1});
        stage.setAlwaysOnTop(true,'screen-saver');
        const contents=stage.webContents;
        contents.setWindowOpenHandler(()=>({action:'deny'}));
        contents.on('will-navigate',e=>e.preventDefault());
        contents.once('render-process-gone',finish);
        stage.once('closed',finish);
        contents.ipc.once('paper:contact',()=>{
          if(!alive()||!allowed(false)||target.isDestroyed())return finish();
          target.webContents.send('pet:play','paper-contact');
        });
        contents.ipc.once('paper:done',finish);
        contents.once('did-finish-load',()=>{
          if(!alive()||!allowed(false)||target.isDestroyed())return finish();
          clearTimeout(job.timer);
          job.timer=setTimeout(finish,4800);
          if(job.revealed)data.revealed=true;
          stage.showInactive();
          contents.send('cat:config',data);
        });
        stage.loadFile(path.join(__dirname,'flight.html')).catch(finish);
      }catch{finish()}
    };
    target.once('move',stop);
    target.once('hide',stop);
    target.webContents.ipc.on('paper:ready',job.accept);
    target.webContents.send('pet:play','paper',job.ticket);
    return true;
  }
  function reveal(){
    if(!active)return;
    active.revealed=true;
    if(active.stage&&!active.stage.isDestroyed())active.stage.webContents.send('cat:pointer',{action:'reveal-type'});
  }
  return {offer,stop,reveal};
}

module.exports={createDesktopTheatre};

