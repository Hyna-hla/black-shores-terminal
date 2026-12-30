'use strict';
// Package the desktop renderer into one offline file, with no local server.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'apps/desktop/src/cursor-cat');
const dest=process.argv[2];
if(!dest)throw Error('Usage: node tools/phoebe/playground.cjs <output.html>');
const read=(file,encoding='utf8')=>fs.readFileSync(path.join(dir,file),encoding);
const resources={};
const sheets=['phoebe-fallback.webp','phoebe-games.webp'];
for(const name of ['phoebe.glb','phoebe-anchors.js','phoebe-player.js','deck.png','haven-day.png',...sheets]){
  const image=name.endsWith('.png');
  let data=read(image&&!name.includes('/')?'../landscapes/'+name:name,null);
  if(name==='phoebe-player.js'){
    const js=data.toString().replace(/new URL\("phoebe\.glb",\s*[\w$]+\)\.href/,'window.localAsset("phoebe.glb")');
    if(!js.includes('window.localAsset("phoebe.glb")'))throw Error('Check the model loader');
    data=Buffer.from(js);
  }
  resources[name]=[image?'image/png':name.endsWith('.js')?'text/javascript':name.endsWith('.glb')?'model/gltf-binary':'image/webp',data.toString('base64')];
}
const core=read('phoebe.js')
  .replace(/new URL\('(phoebe-[^']+)',\s*base\)\.href/g,(_,name)=>'window.localAsset('+JSON.stringify(name)+')')
  .replace(/new URL\(name,\s*base\)\.href/g,'window.localAsset(name)');
if(!core.includes('window.localAsset(name)')||/new URL\([^)]+,\s*base\)/.test(core))throw Error('Check runtime asset paths');
const licenses=[read('LICENSE'),fs.readFileSync(path.join(root,'games/overdrive/node_modules/three/LICENSE'),'utf8'),
  fs.readFileSync(path.join(root,'NOTICE.md'),'utf8')];
const template=fs.readFileSync(path.join(__dirname,'playground.html'),'utf8');
const script=(src)=>'<script>\n'+src.replace(/<\/script/gi,'<\\/script')+'\n</script>';
const html=template.replace('<!-- BUNDLE -->',()=>[
  '<!-- '+licenses.join('\n\n').replaceAll('--','—')+' -->',
  script('window.__pack='+JSON.stringify(resources)+';'),
  script(read('cat.js')),script(read('phoebe-light.js')),script(read('phoebe-games.js')),script(core),script(read('scene.js'))
].join('\n'));
fs.writeFileSync(path.resolve(dest),html);
console.log('Phoebe playground',Buffer.byteLength(html),'bytes');
