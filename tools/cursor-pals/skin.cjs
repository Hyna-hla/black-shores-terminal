'use strict';
const {rig}=require('../../apps/desktop/src/cursor-cat/pals-rig.js');
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
function pigments(x,y,z){
  const s=x<0?'R':'L',a=Math.abs(x);
  const leg=ease(.243,.118,y)*ease(.10,.166,Math.abs(z))*ease(.065,.14,a);
  const tail=ease(-.494,-.535,z)*ease(.44,.505,y)*ease(.118,.076,a);
  const ear=ease(.189,.249,a)*ease(.093,.195,z)*ease(.575,.659,y);
  const nose=ease(.451,.492,z)*ease(.159,.118,a)*ease(.12,.077,Math.abs(y-.409));
  const fore=ease(-.11,.18,z),head=ease(.018,.295,z)*ease(.17,.31,y);
  const curl=ease(.52,.602,y);
  return {['Hind'+s]:leg*(1-fore),['Fore'+s]:leg*fore,Tail:tail*(1-curl),Curl:tail*curl,
    ['Ear'+s]:ear,Nose:nose,Head:head*(1-ear)*(1-nose)*(1-leg),Body:(1-head)*(1-leg)*(1-tail)*(1-ear)};
}
function feline(x,y,z){
  const s=x<-.009?'R':'L',a=Math.abs(x+.009);
  // The two locks and the arms meet in projection. Split in depth against
  // the sculpted waist, not an X-only mask. The ponytail is behind the tail.
  const pony=ease(-.191,-.28,z)*ease(.195,.113,a)*ease(1.029,.87,y);
  const mid=ease(.736,.50,y), tip=ease(.487,.246,y);
  const tail=ease(-.067,-.151,z)*ease(.125,.067,a)*ease(.31,.222,y)*(1-pony);
  const lock=ease(.19,.274,a)*ease(.683,.514,y)*ease(.255,.36,y)*
    Math.max(ease(.145,.193,z),ease(.236,.28,a))*ease(.0,.054,z);
  const tuft=ease(.995,1.068,y)*ease(-.18,-.044,z);
  const head=ease(.414,.517,y);
  const base=(1-pony)*(1-tail)*(1-lock);
  return {Pony:pony*(1-mid),PonyMid:pony*mid*(1-tip),PonyTip:pony*mid*tip,
    Tail:tail,['Lock'+s]:lock,
    Tuft:tuft,Head:head*base*(1-tuft),Body:(1-head)*base};
}
function skin(id,{pos,idx}){
  const bones=rig[id],n=pos.length/3,len=bones.length,weights=id==='pig'?pigments:feline;
  const W=new Float32Array(n*4),J=new Uint8Array(n*4);
  // Weld UV seam twins when diffusing bone weights. Their UVs and normals
  // remain separate in the GLB, but they must never pull apart during a turn.
  const weld=new Map(),vi=new Uint32Array(n),edges=[],values=[];
  for(let i=0;i<n;i++){
    const [x,y,z]=pos.subarray(i*3,i*3+3),key=[x,y,z].join(',');
    if(!weld.has(key)){
      const w=weights(x,y,z);
      weld.set(key,edges.length);edges.push(new Set());
      values.push(bones.map(([name])=>w[name]||0));
    }
    vi[i]=weld.get(key);
  }
  for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++){
    const a=vi[idx[i+k]],b=vi[idx[i+(k+1)%3]];
    edges[a].add(b);edges[b].add(a);
  }
  for(let step=0;step<3;step++){
    const previous=values.slice();
    for(let i=0;i<edges.length;i++){
      const f=.43/edges[i].size;
      values[i]=previous[i].map((v,k)=>{
        let out=.57*v;for(const j of edges[i])out+=previous[j][k]*f;
        return out;
      });
    }
  }
  for(let i=0;i<n;i++){
    const v=values[vi[i]], order=Array.from({length:len},(_,k)=>k).sort((a,b)=>v[b]-v[a]).slice(0,4);
    const sum=order.reduce((z,k)=>z+v[k],0);
    if(!Number.isFinite(sum)||sum<.001)throw Error('Unbound vertex '+i);
    order.forEach((k,l)=>{J[i*4+l]=k;W[i*4+l]=v[k]/sum});
  }
  return {W,J};
}
module.exports=skin;