import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {studioPage} from '../../tools/lib/stage-studio.mjs'

const root=path.dirname(fileURLToPath(import.meta.url))
const read=(file)=>fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n?/g,'\n')
const data=(file,mime)=>'data:'+mime+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64')
const {outputFiles}=await build({
  absWorkingDir:root,entryPoints:['src/app.ts'],target:'es2022',format:'iife',
  platform:'browser',bundle:true,minify:true,write:false,legalComments:'inline',charset:'utf8'
})
const css=[read('style.css'),read('lobby.css'),read('field.css'),read('bench.css'),read('frontier.css'),read('aim.css'),read('levels.css'),read('campaign.css'),read('combat.css'),read('links.css')].join('\n')
  .replace('./assets/key-art.png',()=>data('assets/key-art.png','image/png'))
  .replace('./assets/rajdhani.woff2',()=>data('assets/rajdhani.woff2','font/woff2'))
const licenses=['three','rajdhani'].map(name=>read('assets/'+name+'-LICENSE.txt')).join('\n')
function emit(filename,standalone){
  const code=outputFiles[0].text
  const script=standalone?code:read('../port.js')+'\nstartPier("overdrive",function(){\n'+code+'\n});\n'
  const markup=read('index.html')
    .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>\n<!--\n'+licenses.replaceAll('--','—')+'\n-->')
    .replace('<script type="module" src="./bundle.js"></script>',()=>'<script>\n'+script.replace(/<\/script/gi,'<\\/script')+'</script>')
  const page=studioPage(markup,'overdrive',false).replace("style-src 'unsafe-inline';","style-src 'unsafe-inline'; font-src data:;")
  if((!standalone&&!page.includes('startPier("overdrive"')) || !page.includes('font-src data:') ||
     /<script\b[^>]*src=|<link\b[^>]*stylesheet|url\(['"]?\.\/|http:\/\/localhost/i.test(page))
    throw Error('Incomplete offline build')
  fs.writeFileSync(filename,page)
  console.log('Overdrive Arena',Buffer.byteLength(page),'bytes ·',filename)
}
emit(path.join(root,'../../assets/atlas/pier/overdrive.html'),false)
const standalone=process.argv.find(arg=>arg.startsWith('--standalone='))
if(standalone)emit(path.resolve(standalone.slice('--standalone='.length)),true)
