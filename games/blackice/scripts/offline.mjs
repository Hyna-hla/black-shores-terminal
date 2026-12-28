import {build} from 'vite';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// Build an IIFE so the game also runs under file:// without a module server.
const bundle=await build({
  configFile:false,
  build:{write:false, target:'es2022', lib:{entry:'src/main.ts',formats:['iife'],name:'BlackIce'},
    cssCodeSplit:false, minify:'esbuild',cssMinify:true, reportCompressedSize:false}
});
const files=(Array.isArray(bundle)?bundle:[bundle]).flatMap(x=>x.output);
const js=files.filter(x=>x.type==='chunk').map(x=>x.code).join('\n');
const css=files.filter(x=>x.fileName.endsWith('.css')).map(x=>x.source).join('\n');
if(!js || !css || files.some(x=>x.type==='asset' && !x.fileName.endsWith('.css')))throw Error('Unbundled content');
const license=await readFile('node_modules/@fontsource/jetbrains-mono/LICENSE','utf8');
const html=(await readFile('index.html','utf8')).replace('</head>',()=>`<style>${css}</style>\n<!-- ${license.replaceAll('--','—')} -->\n</head>`)
  .replace(/<script type="module"[^>]*><\/script>/,()=>`<script>${js.replace(/<\/script/gi,'<\\/script')}</script>`);
const folder=process.argv[2] || 'offline';
await mkdir(folder,{recursive:true});
const file=join(folder,'黑冰金花-雨夜牌局.html');
await writeFile(file,html);
console.log(file,(Buffer.byteLength(html)/1024/1024).toFixed(2)+' MiB');
