'use strict';

// The baker and the software player use this one frame map. Only the skinned
// mesh is baked. Rod, fishing line, drink, shadows and click marks stay live.
(() => {
  const base=document.currentScript.src,side=208,columns=12;
  // Preserve the original pivot. Crop only the transparent gutters, leaving
  // extra room for Lucille's ears in a leap and her tail while curling up.
  const cell=(id,page)=>id==='lucille'&&page==='basic'?[176,208]:[156,188];
  const common={idle:[20,3.8],front:[14,1],quarter:[14,1],walk:[16,1],run:[16,1],
    away:[14,1],back:[14,1],turn:[20,1],touch:[8,.15],catch:[8,.15]};
  const tables={
    lucille:{basic:{...common,jump:[19,.764],hiss:[36,2.52],curl:[25,1.88],sleep:[14,3.42],laugh:[10,.5]},
      dance:{dance:[92,7.62]}},
    yaya:{basic:{...common,jump:[16,.63],tea:[47,3.60],rest:[9,1.05],sleep:[14,4.2]},
      dance:{dance:[202,16.8]},fish:{fish:[107,8.74],fishLeft:[107,8.74]}}
  };
  const layout={},loaded={},last={};
  for(const [id,pages] of Object.entries(tables)){
    layout[id]={};
    for(const [page,actions] of Object.entries(pages)){
      const [w,h]=cell(id,page);
      let start=0;
      for(const [key,[count,duration]] of Object.entries(actions)){
        layout[id][key]={page,start,count,duration,w,h};
        start+=count;
      }
    }
  }
  function load(id,page){
    const sheets=loaded[id]??={};
    if(sheets[page])return sheets[page];
    // Retain the basic sheet across actions, plus at most one performance.
    if(page!=='basic')for(const old in sheets)if(old!=='basic')delete sheets[old];
    const image=new Image();
    image.src=new URL(id+'-'+page+'.webp',base).href;
    return sheets[page]=image;
  }
  function pick(id,p,c,now){
    const h=p.hit,lucille=id==='lucille';
    if(h.amount>.06)return [h.pair>.5?'catch':'touch',h.amount*.15,h.pair<=.5&&h.side<0];
    if(lucille){
      const mirror=p.cat[3]<0;
      if(p.air>=0&&p.air<2.52)return ['hiss',p.air,mirror];
      if(p.fold>.045||p.tuck[2]>.02){
        if(p.doze>.98)return ['sleep',p.t%3.42,mirror];
        const age=c.den?(now-c.den.born-c.den.dur)*.001:
          .64*p.fold+.22*p.tuck[1]+.78*p.tuck[2]+.24*p.tuck[3];
        return ['curl',age,mirror];
      }
      if(now-c.hopAt<764)return ['jump',(now-c.hopAt)*.001,p.spring[3]<0];
      if(p.quick>.21)return ['laugh',((now-c.shortStart+c.cheerPhase)%500)*.001];
      if(p.raise>.17)return ['dance',((now-c.origin)%7620)*.001];
    }else{
      if(p.fish?.sit>.01)return [p.fish.dir>0?'fish':'fishLeft',p.fish.t];
      if(now-c.jumpStart<630)return ['jump',(now-c.jumpStart)*.001,p.spin<0];
      if((now-c.teaStart<3600&&now<c.teaStop)||p.grip>.07)return ['tea',(now-c.teaStart)*.001];
      if(p.dancing>.2)return ['dance',c.frameAt(now)*.1];
      if(p.rest>.93)return ['sleep',p.t%4.2];
      if(p.rest>.03)return ['rest',-Math.log(1-p.rest)*.34];
    }
    const yaw=lucille?p.heading[0]:p.heading,angle=Math.abs(yaw);
    if(c.motion.pivot||c.steps.amount<=.16&&angle>.3)return ['turn',1-angle/Math.PI,yaw<0];
    if(c.steps.amount>.16){
      const key=angle<.36?'front':angle<1.09?'quarter':angle>2.78?'back':angle>2.06?'away':
        c.steps.run>.4?'run':'walk';
      return [key,(c.steps.phase+(yaw<0?.5:0))%1,yaw<0];
    }
    return ['idle',p.t%3.8];
  }
  function draw(ctx,id,p,actor,now,x,y,size){
    if(!actor)return false;
    if(p.fish&&p.fish.t<0)load(id,'fish');
    else if(p.dancing>.01||p.raise>.01&&p.quick<.05)load(id,'dance');
    const [name,t,mirror]=pick(id,p,actor,now);
    const clip=layout[id][name],img=load(id,clip.page);
    if(img.naturalWidth){
      const index=clip.start+Math.max(0,Math.min(clip.count-1,Math.floor(t/clip.duration*clip.count)));
      last[id]={img,clip,index,mirror,now,actor};
    }
    // Hold the actual previous pose during a page change. A stationary
    // portrait for a single frame reads as a flash during a performance.
    const frame=last[id];
    if(!frame||actor!==frame.actor||now-frame.now>180)return false;
    const {w,h}=frame.clip,k=size/side;
    ctx.save();
    ctx.translate(x,y);
    if(frame.mirror)ctx.scale(-1,1);
    ctx.drawImage(frame.img,frame.index%columns*w,Math.floor(frame.index/columns)*h,w,h,-w*k/2,-h*k/2,w*k,h*k);
    ctx.restore();
    return true;
  }
  window.CursorSheets={side,cell,columns,tables,draw,pick,release(id){delete loaded[id];delete last[id]}};
})();
