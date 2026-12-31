'use strict';
const {deserialize}=require('node:v8');
const fs=require('node:fs'), path=require('node:path');
const {THREE:T,dir}=require('../phoebe/config.cjs');
const skin=require('./skin.cjs');
const {rig,clips,sample}=require(path.join(dir,'pals-rig.js'));

async function build(id){
  const bones=rig[id];
  let mesh,skinData;
  if(process.argv.includes('--repose')){
    // Only refresh the performance tracks. Do not reduce or skin a second time.
    const {get,p,pos,idx,uv,normal,image,j}=require('../phoebe/read.cjs')(path.join(dir,id+'.glb'));
    const names=j.skins[0].joints.map(n=>j.nodes[n].name);
    if(names.length!==bones.length||bones.some(([name],i)=>name!==names[i]))throw Error('Rig changed, rebuild from source: '+id);
    mesh={pos,normal,uv,idx,jpeg:image(0)};
    skinData={J:get(p.attributes.JOINTS_0),W:get(p.attributes.WEIGHTS_0)};
  }else{
    mesh=deserialize(fs.readFileSync(path.join('proof',id+'.mesh')));
    const original=skin(id,mesh);
    skinData=id==='aemeath'?await require('./paws.cjs')(mesh,original):original;
  }
  const {W,J}=skinData;
  const j={asset:{version:'2.0',generator:'Black Shores / Cursor companions'},scene:0,
    scenes:[{nodes:[0,bones.length]}],nodes:[],meshes:[],skins:[],animations:[],accessors:[],bufferViews:[],
    images:[],textures:[{source:0}],materials:[{name:'Albedo',pbrMetallicRoughness:{
      baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.95}}]};
  const chunks=[];let size=0;
  function view(data,target){
    const chunk=Buffer.from(data.buffer,data.byteOffset,data.byteLength),pad=Buffer.alloc((4-chunk.length%4)%4);
    const key=j.bufferViews.push({buffer:0,byteOffset:size,byteLength:chunk.length,target})-1;
    chunks.push(chunk,pad);size+=chunk.length+pad.length;return key;
  }
  function add(data,type,target,bounds=false){
    const step={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    const componentType={Uint8Array:5121,Uint16Array:5123,Uint32Array:5125,Float32Array:5126}[data.constructor.name];
    const a={count:data.length/step,type,componentType,bufferView:view(data,target)};
    if(bounds){
      a.min=Array(step).fill(Infinity);a.max=Array(step).fill(-Infinity);
      data.forEach((x,i)=>{a.min[i%step]=Math.min(a.min[i%step],x);a.max[i%step]=Math.max(a.max[i%step],x)});
    }
    return j.accessors.push(a)-1;
  }
  j.images.push({bufferView:view(mesh.jpeg),mimeType:'image/jpeg'});
  const attributes={POSITION:add(mesh.pos,'VEC3',34962,true),NORMAL:add(mesh.normal,'VEC3',34962),
    TEXCOORD_0:add(mesh.uv,'VEC2',34962),JOINTS_0:add(J,'VEC4',34962),WEIGHTS_0:add(W,'VEC4',34962)};
  j.meshes.push({name:id,primitives:[{attributes,indices:add(mesh.idx,'SCALAR',34963),material:0}]});
  const inv=[];
  bones.forEach(([name,parent,x,y,z],i)=>{
    const p=bones.findIndex(b=>b[0]===parent),base=p<0?[0,0,0]:bones[p].slice(2);
    j.nodes.push({name,translation:[x-base[0],y-base[1],z-base[2]]});
    if(p>=0)(j.nodes[p].children??=[]).push(i);
    inv.push(...new T.Matrix4().makeTranslation(-x,-y,-z).elements);
  });
  j.nodes.push({name:id+'Mesh',mesh:0,skin:0});
  j.skins.push({skeleton:0,joints:bones.map((_,i)=>i),inverseBindMatrices:add(new Float32Array(inv),'MAT4')});
  // Bake portable skeletal animation for editors. Input steering, facial ink
  // and the stage props are sampled at runtime by the desktop player.
  for(const [name,duration] of Object.entries({idle:3.7,walk:.72,...clips[id]})){
    const count=Math.round(duration*24), times=Float32Array.from({length:count+1},(_,i)=>i*duration/count);
    const input=add(times,'SCALAR',undefined,true), anim={name,samplers:[],channels:[]};
    const frames=Array.from(times,t=>sample(id,name,t,{walk:+(name==='walk'),phase:t/duration*Math.PI*2}).joints);
    bones.forEach(([key],node)=>{
      const lines={translation:[],rotation:[],scale:[]};
      for(const frame of frames){
        const [rx=0,ry=0,rz=0,dx=0,dy=0,dz=0,sx=1,sy=1,sz=1]=frame[key]||[];
        const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')).toArray();
        const v=lines.rotation;
        if(v.length&&q.reduce((z,x,k)=>z+x*v[v.length-4+k],0)<0)q.forEach((x,i)=>q[i]=-x);
        v.push(...q);
        lines.translation.push(...j.nodes[node].translation.map((x,i)=>x+[dx,dy,dz][i]));
        lines.scale.push(sx,sy,sz);
      }
      for(const [prop,data] of Object.entries(lines)){
        const dim=prop==='rotation'?4:3,rest=prop==='rotation'?[0,0,0,1]:prop==='scale'?[1,1,1]:j.nodes[node].translation;
        if(!data.every(Number.isFinite))throw Error(key+' '+prop);
        if(data.every((x,i)=>Math.abs(x-rest[i%dim])<1e-6))continue;
        const output=add(new Float32Array(data),'VEC'+dim);
        const sampler=anim.samplers.push({input,output,interpolation:'LINEAR'})-1;
        anim.channels.push({sampler,target:{node,path:prop}});
      }
    });
    j.animations.push(anim);
  }
  j.buffers=[{byteLength:size}];
  const text=JSON.stringify(j),json=Buffer.from(text+' '.repeat((4-Buffer.byteLength(text)%4)%4));
  const h=Buffer.alloc(20),b=Buffer.alloc(8);
  h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+json.length+size,8);h.writeUInt32LE(json.length,12);
  h.write('JSON',16);b.writeUInt32LE(size);b.write('BIN\0',4);
  fs.writeFileSync(path.join(dir,id+'.glb'),Buffer.concat([h,json,b,...chunks]));
  console.log(id,28+json.length+size,'bytes',bones.length,'bones',j.animations.length,'clips');
}
(async()=>{for(const id of Object.keys(rig))await build(id)})().catch(e=>{console.error(e);process.exitCode=1});
