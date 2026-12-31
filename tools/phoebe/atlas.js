async function bakeAtlas(){
 const player=await PhoebeGL.create(300);
 const sample=(...args)=>player.sample(...args,PhoebeLight.emission);
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 const sheet=canvas(3510,3600),atlas=sheet.getContext('2d');atlas.imageSmoothingQuality='high';
 let k=0;
 const anchors=[];
 const capture=fr=>{
   const row=[];
   for(const key of ['left','right','clip','mouth','eyeLeft','eyeRight']){
     const p=player.anchors[key];
     row.push(Math.round(p.x*1000),Math.round(p.y*1000));
   }
   anchors.push(row);
   atlas.drawImage(fr,(k%13)*270,Math.floor(k/13)*180,270,180);
 };
 const defaults={side:0,tap:0,load:0,amount:0,lead:0,pair:0,age:0};
 for(const [name,count,len] of [['Idle',12,4.8],['Walk',10,.8],['Rainbow',41,3.4],['Sit',56,5.6],['Shoo',39,3.2],['Wish',36,3]]){
  for(let i=0;i<count;i++,k++){
    const t=i*len/count;
    const fr=sample(name,t,0,.084,0,0,name==='Wish'?{...defaults,
      gaze:{x:t>.8&&t<2?.60:0,y:t<.82?-.64:.60},amount:0,tap:0,side:0,load:0
    }:defaults);
    capture(fr);
  }
 }
 // Preserve an open-eyed pose for long holds, restrained clicks and dragging.
 for(const mode of ['left','right','catch','pat','hold-left','hold-right','hold-catch','pat-left']){
   const hold=mode.startsWith('hold-'),pat=mode.startsWith('pat'),n=pat||hold?5:7;
   for(let i=0;i<n;i++,k++){
     const amount=i/(n-1),pair=+mode.endsWith('catch'),side=mode.endsWith('right')?1:-1;
     const h={...defaults,amount:pat?0:amount,pair,side,pat:pat?amount:0,joy:hold?.51*amount:amount,age:hold?570:amount*171,
       lead:0,tap:0,load:0,aimY:pair?16:4,wink:pair||pat||hold?0:amount*side,gaze:{x:side*.36,y:.16},
       strokeX:pat?(mode==='pat'?.8:-.8):0};
     const fr=sample(pat?'Sit':'Idle',pat?2.6:.36,0,.084,0,0,h);
     capture(fr);
   }
 }
 for(const side of [-1,1])for(let i=0;i<10;i++,k++){
   capture(sample('Walk',i*.08,side*.52,.084,0,0,
     {...defaults,gaze:{x:side*.42,y:.07}}));
 }
 if(k!==260)throw Error('Incomplete Phoebe sheet');
 const uri=sheet.toDataURL("image/webp",.94);
 k=0;sheet.height=1980;atlas.imageSmoothingQuality='high';
 for(const [clip,count,duration] of PhoebeGames.clips){
   for(let i=0;i<count;i++,k++){
     const t=i*duration/count;
     const gaze=clip==='Peek'?{x:.78*Math.sin((t-2.4)*Math.PI/.6/2),y:-.07}:
       clip==='Bubble'?{x:.82,y:Math.min(1,(t-1.6)/2.95)}:{x:0,y:0};
     const game=clip==='Bubble'?PhoebeGames.create('bubble',0).sample(t*1000):null;
     capture(sample(clip,t,0,.084,0,0,{...defaults,gaze,game}));
   }
 }
 if(k!==136)throw Error('Incomplete game sheet');
 player.dispose();
 return {uri,games:sheet.toDataURL("image/webp",.94),anchors};
}
