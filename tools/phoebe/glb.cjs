const fs=require('fs'),{bones,names,V}=require('./skin.cjs'),{THREE:T}=require('./config.cjs');
function build(m){
 const j={asset:{version:'2.0',generator:'Black Shores • Phoebe / articulated companion'},scene:0,scenes:[{name:'Phoebe',nodes:[0,bones.length]}],nodes:[],meshes:[],skins:[],accessors:[],bufferViews:[],buffers:[],animations:[],materials:[],textures:[{source:0}],images:[],extensionsUsed:['KHR_materials_unlit']};
 const blobs=[];let n=0;
 function view(data,target){
  const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength),pad=Buffer.alloc((4-b.length%4)%4);
  blobs.push(b,pad);const i=j.bufferViews.push({buffer:0,byteOffset:n,byteLength:b.length,...(target?{target}:{})})-1;n+=b.length+pad.length;return i
 }
 function acc(arr,type,target,bounds=false){
  const size={VEC3:3,VEC4:4,MAT4:16,VEC2:2,SCALAR:1}[type],componentType={Float32Array:5126,Uint32Array:5125,Uint16Array:5123,Uint8Array:5121}[arr.constructor.name];
  const a={bufferView:view(arr,target),componentType,count:arr.length/size,type};if(!componentType||a.count%1)throw Error(type);
  if(bounds){a.min=new Array(size).fill(Infinity);a.max=new Array(size).fill(-Infinity);for(let i=0;i<arr.length;i++){let k=i%size;a.min[k]=Math.min(a.min[k],arr[i]);a.max[k]=Math.max(a.max[k],arr[i]);}}
  return j.accessors.push(a)-1;
 }
 const pos=a=>acc(a,'VEC3',34962,true);
 j.images.push({name:'Phoebe • Albedo',bufferView:view(m.tex),mimeType:'image/jpeg'});
 j.materials.push({name:'Porcelain',pbrMetallicRoughness:{baseColorTexture:{index:0},roughnessFactor:.92,metallicFactor:0},doubleSided:true});
 j.materials.push({name:'Upholstery',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.8},doubleSided:true});
 j.materials.push({name:'Ink & light',pbrMetallicRoughness:{metallicFactor:0},extensions:{KHR_materials_unlit:{}},doubleSided:true});
 const attrs={POSITION:pos(m.pos),NORMAL:acc(m.nor,'VEC3',34962),TEXCOORD_0:acc(m.uv,'VEC2',34962),JOINTS_0:acc(m.J,'VEC4',34962),WEIGHTS_0:acc(m.W,'VEC4',34962)};
 const prim={attributes:attrs,indices:acc(m.idx,'SCALAR',34963),material:0};
 // Compress each eyelid toward an angled lash line on the actual facial mesh.
 const delta=new Float32Array(m.pos.length);
 const {ease,C}=require('./skin.cjs');
 for(let i=0;i<m.pos.length;i+=3){
  const x=Math.abs(m.pos[i]-C),y=m.pos[i+1],z=m.pos[i+2];
  if(z<.15||x<.021||x>.223||y<.558||y>.787)continue;
  const f=ease(.021,.054,x)*ease(.223,.186,x)*ease(.563,.616,y)*ease(.785,.74,y)*ease(.145,.188,z)*(1-ease(.247,.266,z));
  const line=.669+.010*Math.cos((x-.112)*36);
  delta[i+1]=(line-y)*f*.97;delta[i+2]=-.005*f;
 }
 // Plain glTF viewers do not run the player's aperture shader. Open the
 // original face into the same bowl with a second, independent shape key.
 const jaw=new Float32Array(m.pos.length);
 for(let i=0;i<m.pos.length;i+=3){
   const x=m.pos[i]-C,ax=Math.abs(x),y=m.pos[i+1],z=m.pos[i+2];
   if(y<.5||y>.81||z<.063||ax>.246)continue;
   const front=ease(.06,.158,z)*ease(.505,.533,y);
   const lower=front*(1-ease(.558,.680,y));
   const dome=1-ease(.00,.217,ax);
   const cheek=ease(.102,.16,ax)*(1-ease(.175,.215,ax));
   let x1=x*(1+.16*lower);
   let y1=y-lower*(.027+.029*dome+.011*cheek);
   const lid=ease(.021,.054,ax)*ease(.229,.202,ax)*ease(.563,.615,y)*ease(.785,.74,y)*ease(.132,.170,z)*(1-ease(.247,.266,z));
   // Fold the painted idle smile into the cavity, never onto the chin.
   y1+=.055*(1-ease(.032,.064,ax))*ease(.533,.567,y)*(1-ease(.575,.648,y))*front;
   x1+=(Math.sign(x)*(.077+.635*(ax-.036))-x1)*lid;
   y1+=(.717+.032*(Math.abs(x1)-.080)-y1)*lid*.999;
   const ny=(y1-.632)/.094;
   const r=Math.hypot(x1/(.100*(1-.035*Math.min(1,Math.max(-1,ny)))),ny);
   let z1=z+lower*(.009*dome+.008*cheek);
   const facing=ease(.11,.184,z)*(1-ease(.245,.267,z))*(1-ease(.111,.19,Math.abs(x1)))*ease(.498,.542,y1)*(1-ease(.723,.754,y1));
   z1+=(.251-.78*x1*x1-.27*(y1-.632)**2-z1)*facing;
   if(r<.914&&z>.096) z1=Math.min(z1,.060+.192*ease(.718,.914,r));
   jaw[i]=x1-x;jaw[i+1]=y1-y;jaw[i+2]=z1-z;
 }
 prim.targets=[{POSITION:pos(delta)},{POSITION:pos(jaw)}];
 j.meshes.push({name:'Phoebe',primitives:[prim],weights:[0,0],extras:{targetNames:['Blink','JawOpen']}});
 const inv=[];
 for(const b of bones){
   const pp=b.parent?bones[names[b.parent]].p:V(),translation=b.p.clone().sub(pp).toArray();
   const k=j.nodes.push({name:b.name,translation})-1;
   if(b.parent)(j.nodes[names[b.parent]].children??=[]).push(k);
   inv.push(...new T.Matrix4().makeTranslation(-b.p.x,-b.p.y,-b.p.z).elements);
 }
 j.nodes.push({name:'PhoebeBody',mesh:0,skin:0});
 j.skins.push({name:'PhoebeRig',inverseBindMatrices:acc(new Float32Array(inv),'MAT4'),skeleton:0,joints:bones.map((b,i)=>i)});
 const byName={...names,PhoebeBody:bones.length};
 function prop(name,parent,center,mesh,material=1){
  const {p,norm,col,idx}=mesh,off=center.clone().sub(bones[names[parent]].p);
  for(let i=0;i<p.length;i+=3){p[i]-=center.x;p[i+1]-=center.y;p[i+2]-=center.z}
  const a={POSITION:pos(new Float32Array(p)),NORMAL:acc(new Float32Array(norm),'VEC3',34962),COLOR_0:acc(new Float32Array(col),'VEC3',34962)};
  if(mesh.uv) a.TEXCOORD_0=acc(new Float32Array(mesh.uv),'VEC2',34962);
  const mid=j.meshes.push({name,primitives:[{attributes:a,indices:acc(p.length/3>65535?new Uint32Array(idx):new Uint16Array(idx),'SCALAR',34963),material}]})-1;
  const id=j.nodes.push({name,mesh:mid,translation:off.toArray(),scale:[.00001,.00001,.00001]})-1;
  (j.nodes[names[parent]].children??=[]).push(id);byName[name]=id;
 }
 function clip(name,duration,fn,fps=30){
  const a={name,channels:[],samplers:[]},count=Math.round(duration*fps),times=Float32Array.from({length:count+1},(_,k)=>k/count*duration),input=acc(times,'SCALAR',undefined,true);
  const channels=new Map();
  for(let k=0;k<=count;k++){
   const set=(id,key,data)=>{
     const node=byName[id],tag=id+'/'+key;if(node==null)throw Error('Missing '+id);
     if(!channels.has(tag))channels.set(tag,{node,path:key,data:[]});const ch=channels.get(tag),ar=ch.data,l=ar.length;
     let v=data.toArray?data.toArray():data;
     if(key==='rotation'&&l&&v.reduce((s,q,i)=>s+q*ar[l-4+i],0)<0)v=v.map(x=>-x);
     if(!v.every(Number.isFinite))throw Error(tag+' '+k);
     ar.push(...v);
   };
   fn(times[k],duration,set);
  }
  for(const {node,path,data} of channels.values()){
   const type={rotation:'VEC4',translation:'VEC3',scale:'VEC3',weights:'SCALAR'}[path],size=path==='rotation'?4:path==='weights'?prim.targets.length:3;
   if(data.length!==(count+1)*size)throw Error(j.nodes[node].name+' partial track');
   let constant=true;for(let i=size;i<data.length;i++)if(Math.abs(data[i]-data[i%size])>1e-6){constant=false;break}
   const sampler=a.samplers.push({input:constant?acc(new Float32Array([0,duration]),'SCALAR',undefined,true):input,output:acc(new Float32Array(constant?data.slice(0,2*size):data),type),interpolation:'LINEAR'})-1;
   a.channels.push({sampler,target:{node,path}});
  }j.animations.push(a);
 }
 function finish(file){
  j.buffers=[{byteLength:n}];let a=JSON.stringify(j);a+=' '.repeat((4-Buffer.byteLength(a)%4)%4);const json=Buffer.from(a);
  const h=Buffer.alloc(20),b=Buffer.alloc(8);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+json.length+n,8);h.writeUInt32LE(json.length,12);h.write('JSON',16);b.writeUInt32LE(n);b.write('BIN\0',4);
  fs.writeFileSync(file,Buffer.concat([h,json,b,...blobs])); console.log('GLB',file,28+json.length+n,'bytes',j.skins[0].joints.length,'joints',j.animations.map(a=>a.name+' '+a.channels.length).join(', '));
 }
 return {prop,clip,finish};
}
module.exports=build;
