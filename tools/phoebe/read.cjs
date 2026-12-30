const fs=require('fs');
function read(file){
 const b=fs.readFileSync(file),l=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+l)),bin=b.subarray(28+l);
 function get(k){const a=j.accessors[k],v=j.bufferViews[a.bufferView],c={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType];return new c(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,VEC2:2,VEC4:4,SCALAR:1,MAT4:16}[a.type]));}
 const p=j.meshes[0].primitives[0],a=p.attributes;
 const view=k=>{let v=j.bufferViews[k];return bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)};
 return {j,bin,get,view,p,pos:get(a.POSITION),normal:get(a.NORMAL),uv:get(a.TEXCOORD_0),idx:get(p.indices),image:k=>view(j.images[k].bufferView)}
}
module.exports=read;
