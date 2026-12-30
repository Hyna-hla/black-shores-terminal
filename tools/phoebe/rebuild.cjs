// Rebuild animation tracks and accessory meshes from the existing bound character.
const fs=require('fs'),path=require('path'),{dir}=require('./config.cjs'),read=require('./read.cjs');
const original=path.join(dir,'phoebe.glb'),source=read(original),att=source.p.attributes;
if(source.j.skins[0].joints.length!==23||att.WEIGHTS_0==null)throw Error('Expected PhoebeRig');
const m={pos:source.pos,nor:source.normal,uv:source.uv,idx:source.idx,J:source.get(att.JOINTS_0),W:source.get(att.WEIGHTS_0),tex:source.image(0)};
const g=require('./glb.cjs')(m);require('./props.cjs')(g);require('./motion.cjs')(g);
const temp=path.join(dir,'phoebe.build.glb');g.finish(temp);
const built=read(temp);if(!built.j.animations.some(a=>a.name==='Shoo'))throw Error('Incomplete clips');
fs.renameSync(temp,original);
