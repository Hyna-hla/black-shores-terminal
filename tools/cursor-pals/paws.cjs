'use strict';
// The supplied cat is a single closed surface. The forepaws and soles are
// fused along their entire length, so rotating those patches stretches the
// belly. Recess the fused relief and fit separate, round skinned limbs.
const sharp=require('sharp');
const {rig}=require('../../apps/desktop/src/cursor-cat/pals-rig.js');
const sat=v=>Math.min(1,Math.max(0,v));
const ease=v=>{v=sat(v);return v*v*(3-2*v)};
async function paws(mesh,skin) {
  const pos=Array.from(mesh.pos), normal=Array.from(mesh.normal), uv=Array.from(mesh.uv);
  const idx=Array.from(mesh.idx),J=Array.from(skin.J),W=Array.from(skin.W);
  const bones=rig.aemeath, index=name=>bones.findIndex(([n])=>n===name);
  const w=1536,stripe=64,width=w+stripe;
  const white=(w+16)/width,pink=(w+48)/width;
  const rgb=Buffer.alloc(w*stripe*3);
  for(let y=0;y<w;y++)for(let x=0;x<stripe;x++){
    const t=ease((x-28)/8),i=(y*stripe+x)*3;
    rgb[i]=255-19*t;rgb[i+1]=248-111*t;rgb[i+2]=250-85*t;
  }
  mesh.jpeg=await sharp(mesh.jpeg).extend({right:stripe,extendWith:'copy'})
    .composite([{input:rgb,raw:{width:stripe,height:w,channels:3},left:w,top:0}])
    .jpeg({quality:96,chromaSubsampling:'4:4:4'}).toBuffer();
  for(let i=0;i<pos.length/3;i++){
    uv[i*2]*=w/width;
    const x=pos[i*3]+.009,y=pos[i*3+1],z=pos[i*3+2],a=Math.abs(x);
    if(z<-.077||y>.484)continue;
    const hair=a>.276||a>.232&&z>.169&&y>.305||a>.23&&y>.436;
    const limb=!hair&&a>.111&&y>.223&&z>-.02;
    const foot=y<.138&&z>-.065;
    if(!limb&&!foot)continue;
    let amount=0;
    if(limb) {
      const limit=.242-.415*Math.max(0,y-.233);
      const xo=limit*Math.sqrt(Math.max(.16,1-((z-.083)/.204)**2));
      amount=ease((y-.237)/.043)*ease((.477-y)/.048)*ease((a-.115)/.068)*ease((z+.018)/.045)*ease((.215-z)/.061);
      pos[i*3]=Math.sign(x)*(a+amount*(Math.min(a,xo-.012)-a))-.009;
    }
    if(foot){
      amount=ease((.137-y)/.063)*ease((z+.066)/.058);
      pos[i*3+1]+=(.081+.022*(a/.19)**2-y)*amount;
    }
    if(amount>.37){
      // Remap only fully buried portions; no triangle may span unrelated UV islands.
      const off=i*4;
      J[off]=index('Body');W[off]=1;
      for(let k=1;k<4;k++){J[off+k]=0;W[off+k]=0}
    }
  }
  // One unbroken tapered arm per side. A second influence rounds the wrist.
  function ellipsoid(s,arm){
    const base=pos.length/3,n=24,m=18,k=s<0?'R':'L';
    for(let j=0;j<=m;j++){
      const v=j/m,phi=Math.PI*v,y=Math.cos(phi),r=Math.sin(phi);
      for(let i=0;i<=n;i++){
        const u=i/n,angle=u*2*Math.PI,x=r*Math.cos(angle),z=r*Math.sin(angle);
        const p=arm?[.187+.031*(1-y),.354+.105*y,.128-.033*y]:[.107,.068+.067*y,.124];
        const d=arm?[.064*(1-.08*y),.105,.068]:[.077,.067,.091];
        pos.push(-.009+s*p[0]+d[0]*x,p[1],p[2]+d[2]*z);
        const nx=x/d[0],ny=y/d[1]+(arm?.296*s*nx-.314*z/d[2]:0),nz=z/d[2],len=Math.hypot(nx,ny,nz);
        normal.push(nx/len,ny/len,nz/len);
        uv.push(white+(pink-white)*ease((arm?.26+y*.42-z*.8:-z-.5)*1.9),arm?.25:.75);
        const paw=arm?ease((.22-y)/.91):0;
        J.push(index((arm?'Arm':'Foot')+k),index('Paw'+k),0,0);
        W.push(1-paw,paw,0,0);
        if(i<n&&j<m){
          const a=base+j*(n+1)+i,b=a+n+1;
          if(j>0)idx.push(a,a+1,b);
          if(j<m-1)idx.push(a+1,b+1,b);
        }
      }
    }
  }
  for(const side of [-1,1]){ellipsoid(side,true);ellipsoid(side,false)}
  Object.assign(mesh,{pos:new Float32Array(pos),normal:new Float32Array(normal),uv:new Float32Array(uv),idx:new Uint16Array(idx)});
  return {J:new Uint8Array(J),W:new Float32Array(W)};
}
module.exports=paws;