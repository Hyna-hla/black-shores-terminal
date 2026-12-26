// Run from the character project root. Check inner coverage in addition to the outer crop.
// The renderer, textures, springs and pose limits are production code. Disable the rear
// textures only for a second draw of each settled or transient frame, without ticking time.
import fs from 'node:fs';
import {join, resolve} from 'node:path';
import {withHeadlessPage} from '../lib/chrome-cdp.mjs';
import {fits} from './fit-batch3.mjs';
import {resolvePackPath} from '../../packages/roster/src/index.mjs';
const [mode='desktop',out,root,...ids]=process.argv.slice(2);
if(!['source','desktop','reference'].includes(mode))throw Error('Use source|desktop|reference [output] [vendor] [ids ...]');
const vendor=resolve(root || 'apps/desktop/vendor');
const dir=resolve(out || '../验收/额角-'+mode);
fs.mkdirSync(dir,{recursive:true});
async function review({id,p,fit,after,doOrbit,stress}) {
 const key='probe-'+id; window.BotAvatar.define(key,p);
 const av=document.createElement('bot-avatar'); av.setAttribute('rig',key); av.setAttribute('blink','off');
 av.style.cssText='position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:320px';
 const sheet=(w,h)=>{let a=document.createElement('canvas');a.width=w;a.height=h;return a.getContext('2d',{willReadFrequently:true})};
 const buf=sheet(1,1),view=sheet(3*380,3*272),mask=sheet(3*380,3*272),both=sheet(3*280,2*280);
 const results=[];
 try{
 await new Promise((ok,no)=>{let timer=setTimeout(()=>no(Error('load timeout')),9000);av.addEventListener('load',()=>{clearTimeout(timer);ok()},{once:true});av.addEventListener('avatar-fallback',()=>no(Error('fallback')),{once:true});document.body.append(av)});
 const cvs=av.canvas;const redraw=()=>av.attributeChangedCallback('eye-style');
 const {backTex,backExtraTex,hairTex,frontExtraTex,ahogeTex}=av;
 for(let k of ['eyes','back','backExtra','hair','frontExtra','ahoge'])if(p.layers[k]&&!av[k+'Tex'])throw Error('missing '+k);
 const bytes=()=>{buf.clearRect(0,0,cvs.width,cvs.height);buf.drawImage(cvs,0,0);return buf.getImageData(0,0,cvs.width,cvs.height).data};
 let size,w;
 function init(s){size=s;av.style.width=s+'px';av.resize();w=cvs.width;buf.canvas.width=buf.canvas.height=w}
 function capture(label,cell=-1,check=true){
  redraw();
  const normal=bytes();let clipped=0,visible=0;
  for(let i=0;i<w*w;i++)if(normal[4*i+3]>8){visible++; if(i%w<2||i%w>=w-2||i<2*w||i>=w*(w-2))clipped++}
  const result={size,label,yaw:+av.yaw.toFixed(3),pitch:+av.pitch.toFixed(3),lag:+(av.lockYaw-av.yaw).toFixed(2),ahoge:ahogeTex?+(av.ahogeYaw-av.yaw).toFixed(2):0,visible,clipped};
  results.push(result);if(!check)return;
  // The offscreen passes keep the exact same pose, projection and lock lag.
  av.backTex=av.backExtraTex=av.hairTex=av.frontExtraTex=av.ahogeTex=null;redraw();let bare=bytes();
  let minY=w,maxY=0,minX=w,maxX=0;
  for(let i=0;i<w*w;i++)if(bare[i*4+3]>175){minY=Math.min(minY,i/w|0);maxY=Math.max(maxY,i/w|0);minX=Math.min(minX,i%w);maxX=Math.max(maxX,i%w)}
  Object.assign(av,{hairTex,frontExtraTex,ahogeTex});redraw();const fg=bytes();
  const [cx,top,r,wide,low,chin]=fit.jaw,ty=fit.iris[6],rise=after?fit.temples[2]:0;
  // Estimate the chin from its center. Ear pendants extend below it on two of the rigs.
  if(id==="lynae"||id==="carlotta"){
    maxY=0;for(let y=w-1;y>minY&&!maxY;y--)for(let x=Math.ceil(minX*.65+maxX*.35);x<=minX*.35+maxX*.65;x++)if(bare[(x+y*w)*4+3]>175){maxY=y;break}
  }
  const scale=(maxY-minY)/(chin-top+rise),cy=maxY-scale*(chin-ty),rad=scale*r,center=(minX+maxX)*.5;
  let uncovered=0,peak=0,worst=0,location='';
  for(let y=Math.round(cy-.98*rad);y<=Math.round(cy+.115*rad);y++){
    for(const sign of [-1,1]){
      let x=Math.round(center);const a=(u,b)=>b[4*(y*w+u)+3];
      if(a(x,bare)<140)continue;
      while(x>0&&x<w-1&&a(x,bare)>=140)x+=sign;
      // A gap is uncovered if a ray out of the solid cheek hits air before the first opaque front lock.
      let gap=0,soft=0;
      for(let i=0;i<.49*rad;i++,x+=sign){
        if(a(x,fg)>=228)break;
        if(a(x,fg)<172)gap++;soft+=1-a(x,fg)/255;
      }

      if(gap>peak){peak=gap;worst=+(soft/rad).toFixed(4);location=(sign<0?'L':'R')+((y-cy)/rad).toFixed(2)}
      uncovered+=gap;
    }
  }
  Object.assign(result,{uncovered,peak,worst,location});
  if(cell>=0){
    const x=cell%3*380,y=(cell/3|0)*272;
    function paint(g,isolate){
      g.fillStyle=isolate?'#f5008c':cell%2?'#162238':'#e4edf7';g.fillRect(x,y,380,272);
      g.drawImage(cvs,center-1.33*rad,cy-1.13*rad,2.66*rad,1.904*rad,x,y,380,272);
    }
    paint(mask,true);
    Object.assign(av,{backTex,backExtraTex});redraw();paint(view,false);
    if(cell>=3&&cell<=5){let i=cell-3;both.fillStyle='#1e2a40';both.fillRect(i*280,0,280,280);both.drawImage(cvs,280*i,0,280,280)}
  }else Object.assign(av,{backTex,backExtraTex});
 }
 init(320);let index=0;
 for(const v of [-14,0,14])for(const u of [-26,0,26]){
   av.setAttribute('pose',u+' '+v);capture('pose '+u+' '+v,index++);
 }
 if(doOrbit)for(let size of [120,220]){
   init(size);av.setAttribute('pose','0 0');av.removeAttribute('pose');
   const rect=av.getBoundingClientRect(),x=rect.left+size/2,y=rect.top+size/2;
   const aim=(deg,n,dist=580)=>{let a=deg*Math.PI/180;av.lookAt(x+dist*Math.cos(a),y+dist*Math.sin(a));for(let i=0;i<n;i++)av.step(1/60)};
   aim(0,30,0);capture('center');
   for(let deg=0;deg<360;deg+=15){aim(deg,4);capture('orbit '+deg)}
   for(let deg=0;deg<360;deg+=45){aim(deg,24);capture('hold '+deg)}
   for(const deg of [180,0,225,45]){aim(deg+180,30);for(let i=1;i<=18;i++){aim(deg,1);if([2,4,6,9,12,15,18].includes(i))capture('whip '+deg+' #'+i)}}
   aim(0,45,0);av.poke();for(let i=0;i<4;i++)av.step(1/60);capture('poke');for(let i=0;i<95;i++)av.step(1/60);
 }
 if(stress){
   init(220);av.setAttribute('pose','0 0');
   for(let [i,clip] of ['wink','starry','dizzy'].entries()){av._seek(clip,.3);capture(clip,-1,false);both.fillStyle='#e4edf7';both.fillRect(i*280,280,280,280);both.drawImage(cvs,280*i,280,280,280)}
 }
 const png=g=>g.canvas.toDataURL().split(',')[1];
 return {results,mask:png(mask),view:png(view),both:png(both)};
 }finally{av.remove();window.BotAvatar.undefine?.(key)}
}
await withHeadlessPage(async({evaluate})=>{
 const engine=fs.readFileSync(mode==='source'?'packages/avatar-core/src/bot-avatar.js':join(vendor,'bot-avatar.js'),'utf8');
 await evaluate(engine+'\n;void 0');
 const all={};
 for(const id of ids.length?ids:Object.keys(fits)){
   const fit=fits[id];if(!fit)throw Error('Unknown head '+id);
   const file=mode==='source'?resolvePackPath(process.cwd(),id):join(vendor,'avatars',id+'.json');
   const p=JSON.parse(fs.readFileSync(file,'utf8'));
   const {results,mask,view,both}=await evaluate('('+review.toString()+')('+JSON.stringify({id,p,fit,after:!!p.meta.templeCoverage,doOrbit:true,stress:true})+')');
   for(let [name,src] of Object.entries({mask,view,both}))fs.writeFileSync(join(dir,id+'-'+name+'.png'),Buffer.from(src,'base64'));
   all[id]=results;
   const bad=results.filter(s=>s.clipped||!s.visible).length;
   const gaps=results.filter(s=>s.peak>0).length;
   const tested=results.filter(s=>s.uncovered!=null).length;
   let worst=results.reduce((a,b)=>b.peak>a.peak?b:a);
   console.log(id,'tested',tested,'edge',bad,'gap',gaps,'peak',worst.peak,worst.label,worst.location);
   if(bad||tested!==133||mode!=='reference'&&gaps)process.exitCode=1;
 }
 fs.writeFileSync(join(dir,'QA.json'),JSON.stringify(all,null,1));
},{width:1300,height:900});
