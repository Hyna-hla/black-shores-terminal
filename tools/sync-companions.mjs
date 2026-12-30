// Update the shared WebView bundles in the matching standalone Android project.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const repo = fileURLToPath(new URL('..',import.meta.url));
const dest = path.resolve(process.argv[2]||'.');
const mobile = path.join(dest,'assets/vendor');
if (!process.argv[2] || !fs.existsSync(path.join(dest,'AndroidManifest.xml')) ||
    !fs.existsSync(path.join(dest,'assets/mobile-avatar.js')) || !fs.existsSync(mobile)) {
  throw Error('Usage: node tools/sync-companions.mjs <Android project>');
}

await build({
  absWorkingDir: repo,
  entryPoints: {atlas:'assets/atlas/entry.js', floating:'assets/shore/float.js'},
  bundle: true, loader:{'.css':'text','.html':'text','.wav':'binary'},
  format:'iife', target:'chrome93', minify:true, outdir:mobile,
  plugins:[{name:'mobile-bridge',setup(builder) {
    builder.onLoad({filter:/(entry|coast|pier|shelf|studio)\.js$/},({path:file})=>{
      let code = fs.readFileSync(file,'utf8')
        .replaceAll("document.documentElement.dataset.theme === 'light'","document.documentElement.dataset.tone !== 'low'")
        .replaceAll('桌面主宠','当前主宠');
      // The WebView host can pause minigames and waits for numbered save receipts.
      if (file.endsWith('pier.js')) {
        const resume="if(id==='road'&&m.kind==='expand')";
        const saved="send('saved',{ok:!saveFailed});";
        if (!code.includes(resume)||!code.includes(saved)) throw Error('Update Android game bridge');
        code = code.replace(resume,"if((id==='blackice'||id==='pachinko')&&m.kind==='pierResume'&&paused)toggle(false);\n    "+resume)
                   .replace(saved,"send('saved',{ok:!saveFailed,...(m.seq!==undefined?{seq:m.seq}:{})});");
      }
      return {contents:code,loader:'js'};
    });
  }}]
});
fs.copyFileSync(path.join(repo,'packages/avatar-core/src/bot-avatar.js'),path.join(mobile,'bot-avatar.js'));


// Both platforms use the same fixed-action controller.
const scripts=["cat","maodie","yarn","yaya-tracks","yaya-cloth","yaya-model","yaya-art","yaya","lucille-clips","lucille-model","lucille","scene"];
for (const file of ['coastline.js','coastline.css','cast-library.js','cast-library.css']) {
  fs.copyFileSync(path.join(repo,'apps/desktop/src',file),path.join(mobile,'../shore',file));
}
const code=scripts.map(f=>fs.readFileSync(path.join(repo,'apps/desktop/src/cursor-cat',f+'.js'),'utf8'));
fs.writeFileSync(path.join(mobile,'touch-rig.js'),code.join('\n;\n'));
