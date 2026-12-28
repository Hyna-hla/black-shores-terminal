import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {studioPage} from '../tools/lib/stage-studio.mjs';
const base=path.dirname(fileURLToPath(import.meta.url)),out=path.join(base,'../assets/atlas/pier');
const source=f=>fs.readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const port=source(path.join(base,'port.js'));
const overlay='<dialog id="shore-hold" aria-label="暂停"><h2>已暂停</h2><p>可继续当前游戏，或保存后返回游乐场。</p><div><button autofocus>继续游戏</button><button data-return>保存并返回</button></div></dialog>';
const styles=[
'#shore-hold{position:fixed;inset:0;margin:auto;text-align:center;box-sizing:border-box;z-index:99999;color:#fff4d9;border:1px solid #f1d69c66;background:linear-gradient(150deg,#18283c,#081428);box-shadow:0 22px 65px #0008;border-radius:20px;width:min(92vw,390px);height:fit-content;padding:30px 16px;font:14px/1.55 "Microsoft YaHei",sans-serif}',
'#shore-hold:not([open]){display:none!important}#shore-hold::backdrop{background:#040914a1;backdrop-filter:blur(6px)}',
'#shore-hold h2{font-size:24px;margin:0}#shore-hold p{font-size:14px;color:#bccade;margin:12px auto 24px}',
'#shore-hold button{margin:3px;padding:10px 18px;border-radius:10px;cursor:pointer;background:#ffe4ab;color:#312210;font-size:14px;border:1px solid #ffdf9873}#shore-hold button+button{color:#f6dec4;background:#f5e5cc0b}#shore-hold button:hover{filter:brightness(1.12)}',
'#shore-hold button:focus-visible{outline-offset:3px;outline:2px solid #fee0a8}'
].join('\n');
for(const id of ['blackice','pachinko']){
 const root=path.join(base,id);
 const {build}=await import(pathToFileURL(path.join(root,'node_modules/vite/dist/node/index.js')));
 const bundle=await build({root,configFile:false,publicDir:false,logLevel:'error',build:{
  write:false,target:'es2022',lib:{entry:path.join(root,'src/main.ts'),formats:['iife'],name:'PierGame'},
  cssCodeSplit:false,minify:'esbuild',cssMinify:true,reportCompressedSize:false
 }});
 const files=(Array.isArray(bundle)?bundle:[bundle]).flatMap(t=>t.output);
 const js=files.filter(t=>t.type==='chunk').map(t=>t.code).join('\n');
 const css=files.filter(t=>t.fileName.endsWith('.css')).map(t=>t.source).join('\n');
 if(!js||!css||files.some(t=>t.type==='asset'&&!t.fileName.endsWith('.css')))throw Error('unbundled assets');
 const license=id==='blackice'?'<!-- '+source(path.join(root,'node_modules/@fontsource/jetbrains-mono/LICENSE')).replaceAll('--','—')+' -->':'';
 const dialogCss=id==='blackice'?styles+'\n'+styles.replaceAll('#shore-hold','#shore-confirm'):styles;
 let page=source(path.join(root,'index.html')).replace('</head>',()=>'<style>'+css+'\n'+dialogCss+'</style>'+license+'\n</head>')
   .replace(/<script type="module"[^>]*><\/script>/,()=>overlay+'<script>\n'+port+'\nstartPier("'+id+'",function(){\n'+js.replace(/<\/script/gi,'<\\/script')+'\n});\n</script>');
 if(id==='pachinko'){
   for(const name of ['shrine.webp','prints.webp','mark.svg']){
    const data=fs.readFileSync(path.join(root,'public',name)).toString('base64');
    const mime=name.endsWith('.svg')?'svg+xml':'webp';
    if(!page.includes('/'+name))throw Error('missing artwork '+name);
    page=page.replaceAll('/'+name,()=>('data:image/'+mime+';base64,'+data));
   }
 }
 page=studioPage(page,id,false).replace("style-src 'unsafe-inline';","style-src 'unsafe-inline'; font-src data:;");
 if(!page.includes('startPier("'+id+'"')||page.includes('src="/')||page.includes('http://localhost'))throw Error('not an offline page');
 fs.writeFileSync(path.join(out,id+'.html'),page);
 console.log(id,Buffer.byteLength(page),'bytes');
}
