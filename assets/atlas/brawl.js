// One five-round draft. No saved pack, currency, training, or equipment levels enter here.
import G from './tidepack.cjs';
export const rivals=[1,3,5,7,9];
export function fresh(){
 const starter=G.read({},'runner');
 // Same eight pieces for every character. Choices and placements live in this run only.
 return {items:starter.items.map(i=>({...i,plus:0})),train:[0,0,0],round:0};
}
export function actInRun(current,op,index,arg={},random=Math.random){
 const p={...current,items:current.items.map(i=>({...i}))};
 const i=p.items.find(item=>item.id===index);
 if(p.ended)return null;
 if(p.offers){
   if(op!=='take'||!Number.isInteger(index)||!p.offers[index])return null;
   const drop={...p.offers[index],id:p.items.length+1,x:-1,y:-1,r:0};
   p.items.push(drop);delete p.offers;p.round++;
   return {p,drop};
 }
 if(op==='fight'){
   const receipt=G.battle(p,'runner',0,rivals[p.round],random);
   if(!receipt.won||p.round===rivals.length-1)p.ended=true;
   else {
     const types=G.gear.map((_,n)=>n);
     const pick=n=>Math.floor(random()*n);
     p.offers=[0,1,2].map(()=>({t:types.splice(pick(types.length),1)[0],m:pick(6),
       q:p.round<2?1:2,s:pick(3),plus:0}));
   }
   return {p,receipt};
 }
 if(!i)return null;
 if(op==='place'){
   const dst={...i,x:arg.x,y:arg.y,r:arg.r};
   if(!Number.isInteger(dst.r)||dst.r<0||dst.r>3||!G.fits(p,dst))return null;
   Object.assign(i,dst);
 }else if(op==='store')i.x=i.y=-1;
 else if(op==='spin'&&!G.placed(i))i.r=(i.r+1)%4;
 else return null;
 return {p};
}
