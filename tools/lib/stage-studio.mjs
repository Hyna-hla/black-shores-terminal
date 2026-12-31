import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

// Keep the original geometry, hair masks and accessories. The two smaller
// meshes were authored for room and detail views. Remap their accessor indices.
export function mobileGLB(input) {
  const start=20+input.readUInt32LE(12);
  const doc=JSON.parse(input.toString('utf8',20,start));
  if (doc.meshes.length!==3 || input.toString('ascii',0,4)!=='glTF') throw Error('Unknown resident format');
  const indices=new Map(),views=[],accessors=[],parts=[];
  let length=0;
  function copy(i) {
    if(indices.has(i)) return indices.get(i);
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
    if(v.buffer!==0||a.byteOffset||v.byteStride||a.sparse)throw Error('Expected a packed accessor');
    const offset=start+8+(v.byteOffset||0);
    const bytes=input.subarray(offset,offset+v.byteLength);
    if(bytes.length!==v.byteLength)throw Error('Incomplete buffer');
    const out=accessors.length,padding=(4-bytes.length%4)%4;
    indices.set(i,out);
    accessors.push({...a,bufferView:views.length});
    views.push({...v,byteOffset:length});
    parts.push(bytes,Buffer.alloc(padding));
    length+=bytes.length+padding;
    return out;
  }
  doc.meshes=doc.meshes.slice(1);
  for(const m of doc.meshes)for(const p of m.primitives){
    p.indices=copy(p.indices);
    for(const k of Object.keys(p.attributes))p.attributes[k]=copy(p.attributes[k]);
  }
  doc.accessors=accessors;
  doc.bufferViews=views;
  doc.buffers=[{byteLength:length}];
  doc.nodes=doc.meshes.map(({name},mesh)=>({name,mesh}));
  doc.scenes=[{nodes:[0]}];doc.scene=0;
  const json=Buffer.from(JSON.stringify(doc)),size=Math.ceil(json.length/4)*4;
  const header=Buffer.alloc(28+size,32);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(header.length+length,8);
  header.writeUInt32LE(size,12);header.write('JSON',16);json.copy(header,20);
  header.writeUInt32LE(length,20+size);header.write('BIN\0',24+size);
  return Buffer.concat([header,...parts]);
}
export function studioPage(html,name,mobile) {
  html=html.replace(/\r\n?/g,'\n');
  if(mobile){
    if(name==='road') html=html.replace("let touchUI=platform==='mobile'","let touchUI=true")
      .replace("rotated=platform==='mobile'&&w<h","rotated=w<h")
      .replace("else if(hasMouse&&touchUI&&platform!=='mobile'){touchUI=false;render()}",'');
    if(name==='cabin') html=html.replace('Math.min(window.devicePixelRatio || 1, 2)','Math.min(window.devicePixelRatio || 1, 1.4)');
    const extra={
      cabin:`@media(max-width:630px){
        #home .hn-nav,#home .hn-tools{left:50%;right:auto;transform:translateX(-50%);max-width:calc(100vw - 10px)}
        #home .hn-nav{top:6px}#home .hn-tools{top:54px}
        #home .hn-bar{width:calc(100vw - 20px);bottom:8px;padding:6px}
        #home .hn-track{overflow-x:auto;padding:6px 3px;scrollbar-width:none;touch-action:pan-x;flex:1;min-width:0}
        #home .hn-track button{width:37px;height:37px;flex:0 0 37px}
        #home .hn-bar>button{flex-shrink:0}
        #home .hn-sheet,#home .hn-detail{max-width:calc(100vw - 20px);right:10px;z-index:5}
      }`,
      catomino:`@media(max-width:430px){
        #cat-brand b,#cat-brand svg{display:none}
        #cat-hud .cat-tools button.cookie{font-size:12px;padding-inline:6px;gap:2px}
        #cat-hud .cat-tools button.cookie svg{width:14px}
        #cat-hud .cat-tools{gap:4px}
        #top-progress-wrap{max-width:calc(100vw - 12px);padding-inline:4px}
        #hint-tip{max-width:calc(100vw - 16px)}
      }`,
    }[name];
    if(extra)html=html.replace('</head>','<style>'+extra+'</style></head>');
  }
  // Pin the final inline scripts after platform-specific changes.
  const hashes=[...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(
    m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'");
  if(!hashes.length) throw Error('No local scripts in '+name);
  const rule='script-src '+[...new Set(hashes)].join(' ');
  if(/<meta http-equiv="Content-Security-Policy"/i.test(html)) {
    return html.replace(/script-src [^;"]+/,rule);
  }
  return html.replace(/<head>/i,'<head>\n<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '+rule+'; style-src \'unsafe-inline\'; img-src data: blob:; media-src data: blob:; worker-src blob:; base-uri \'none\'; form-action \'none\'">');
}
export function stageStudio(root,vendor,mobile) {
  const mesh=fs.readFileSync(path.join(root,'assets/companion/yaya.glb'));
  const still=fs.readFileSync(path.join(root,'assets/companion/yaya-still.webp'));
  fs.writeFileSync(path.join(vendor,'yaya-data.js'),"window.YayaGLB='"+mesh.toString('base64')+"';\nwindow.YayaStill='data:image/webp;base64,"+still.toString('base64')+"';\n");
  const source=path.join(root,'assets/atlas/pier'),dir=path.join(vendor,'pier');
  const residents=path.join(dir,'residents');
  fs.mkdirSync(residents,{recursive:true});
  // These self-contained desktop pages are built and pinned by games/build.mjs.
  if (!mobile) {
    for (const name of ['blackice.html','pachinko.html','overdrive.html','tavern.html','tavern-cover.jpg','spaceport.html','sisyphus.html','frontier.html','breeze.html','zombie.html','pizza.html']) {
      fs.copyFileSync(path.join(source,name),path.join(dir,name));
    }
    const gameArt=path.join(root,'games/overdrive/assets');
    fs.copyFileSync(path.join(gameArt,'key-art.png'),path.join(dir,'overdrive-cover.png'));
  }
  for(const key of ['cabin','catomino','catomino-pet','wall60','road']){
    const file=key+'.html';
    fs.writeFileSync(path.join(dir,file),studioPage(fs.readFileSync(path.join(source,file),'utf8'),key,mobile));
  }
  for(const file of fs.readdirSync(path.join(source,'residents'))){
    const from=path.join(source,'residents',file),to=path.join(residents,file);
    if(file.endsWith('.glb')&&mobile)fs.writeFileSync(to,mobileGLB(fs.readFileSync(from)));
    else fs.copyFileSync(from,to);
  }
}
