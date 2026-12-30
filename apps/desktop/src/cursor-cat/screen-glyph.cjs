'use strict';

const {execFile}=require('node:child_process');
const path=require('node:path');
const bin=path.join(__dirname,'../../vendor/ShoreGlyph.exe');
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

// The companion and native image APIs use different units, especially on
// displays to the left of the primary monitor. Convert around the display
// origin and keep the sub-DIP pixel offset until drawing.
function plan(screen,point,minDips,wide){
  const display=screen.getDisplayNearestPoint(point);
  const b=display.workArea||display.bounds;
  const sf=display.scaleFactor||1;
  const base=screen.dipToScreenPoint({x:b.x,y:b.y});
  const width=Math.round(b.width*sf),height=Math.round(b.height*sf);
  const px=base.x+clamp(Math.round((point.x-b.x)*sf),0,width-1);
  const py=base.y+clamp(Math.round((point.y-b.y)*sf),0,height-1);
  const radius=wide?Math.max(302,minDips+135):Math.max(193,minDips+76);
  const w=Math.min(1320,width,Math.round(2*radius*sf));
  const h=Math.min(860,height,Math.round(1.45*radius*sf));
  const x=clamp(px-Math.round(w/2),base.x,base.x+width-w);
  const y=clamp(py-Math.round(h/2),base.y,base.y+height-h);
  const args=[px,py,x,y,w,h,Math.round(sf*100),Math.round(minDips*sf),Math.round(radius*sf)];
  return {args,b,base,sf,id:display.id};
}
function unpack(data,{args,b,base,sf}){
  const parts=data.trim().split(' ');
  if(parts.length!==6)return null;
  const [x,y,pw,ph,bg]=parts.slice(0,5).map(Number);
  if(![x,y,pw,ph,bg].every(Number.isSafeInteger)||pw<2||ph<3||pw>96||ph>96||bg<0||bg>0xffffff)return null;
  if(x<args[2]||y<args[3]||x+pw>args[2]+args[4]||y+ph>args[3]+args[5])return null;
  const rgba=Buffer.from(parts[5],'base64');
  if(rgba.length!==pw*ph*4)return null;
  return {
    x:b.x+(x-base.x+pw*.5)/sf,y:b.y+(y-base.y+ph*.5)/sf,
    w:pw/sf,h:ph/sf,pw,ph,bg,rgba,
  };
}
function sample(screen,point,minDips,wide,signal,turn=0,exclude){
  const region=plan(screen,point,minDips,wide);
  return new Promise(resolve=>{
    const {base,b,sf}=region;
    const avoid=exclude?[base.x+Math.round((exclude.x-b.x)*sf),
      base.y+Math.round((exclude.y-b.y)*sf),Math.round(exclude.r*sf)]:[0,0,0];
    execFile(bin,[...region.args,turn%60,...avoid].map(String),{
      windowsHide:true,timeout:2300,signal,encoding:'ascii',maxBuffer:64*1024,
    },(err,data)=>{
      if(err||signal.aborted)return resolve({error:err?.code===3?'protected':
        err?.code==='ENOENT'?'missing':err?.killed?'cancelled':'empty'});
      resolve({origin:unpack(data,region),display:region.id});
    });
  });
}
module.exports={plan,unpack,sample};

