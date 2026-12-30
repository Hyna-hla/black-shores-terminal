import {Builder,type Arena} from './schema'

// Thin teal ballistic screens give the first rank real targets. Keep the
// helmet visible above a covered torso. Existing lanes and spawns stay clear.
export function screen(b:Builder,x:number,z:number,width:number,depth:number,base:number,side=false){
 const height=1.56-base
 const band=(y:number,h:number,color:number,extra:number)=>{
   b.box(x,y,z,side?depth+extra:width,h,side?width:depth+extra,color)
 }
 b.solid(x,z,side?depth:width,side?width:depth,height,0x315966,'plain',base)
 band(1.535,.05,0x63f2d4,.008)
 band(base+.035,.07,0x192e3b,.012)
 for(const sign of [-1,1]){
   const end=(width*.5-.055)*sign
   b.box(x+(side?0:end),base+height/2,z+(side?end:0),side?depth+.01:.085,height,side?.085:depth+.01,0x163549)
 }
}
export function fieldScreens(map:Arena){
 const b=new Builder(map)
 const reserved=[...map.a,...map.b,...map.sites,...map.pickups,...(map.pads??[]),...(map.gates?.flat()??[])]
 const boxes=map.blocks.filter(c=>!c.dir&&!c.base&&c.h>=.85&&c.h<=1.29&&
   Math.max(c.w,c.d)>=1.6&&!reserved.some(([x,z])=>Math.abs(c.x-x)<c.w/2+.5&&Math.abs(c.z-z)<c.d/2+.5))
 boxes.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))
 for(const c of boxes){
   if(b.blocks.some(s=>Math.hypot(c.x-s.x,c.z-s.z)<5))continue
   const side=c.d>c.w
   screen(b,c.x,c.z,Math.min(2.8,Math.max(c.w,c.d)-.16),.06,c.h,side)
   if(b.blocks.length===2)break
 }
 map.blocks.push(...b.blocks);map.deco.push(...b.deco)
 return map
}
