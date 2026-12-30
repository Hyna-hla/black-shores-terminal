import fs from 'node:fs';
import path from 'node:path';
import {buildSync} from 'esbuild';
import {NAV_PAGES} from '../../../assets/shore/library-pages.mjs';

// The integrated Windows shell owns its opening, trial and navigation. Keep its
// pinned bundles intact in assets/desktop and replace only their entry points.
// Fail loudly at build time if a new shell changes one of these bindings.
export function stageCompanions(repo, vendor) {
  for (const file of ['atlas','floating']) {
    const panel = file === 'atlas';
    const target = path.join(vendor,file+'.js');
    let shell = fs.readFileSync(path.join(repo,'assets/desktop',file+'.js'),'utf8');
    function bind(key,value) {
      if (shell.split(key).length!==2) throw Error('Update Windows shell binding: '+key);
      shell = shell.replace(key,()=>value);
    }
    if(panel) {
      const nav=shell.match(/var Bl=\[\{(?:id:"home"|"id":"home"),(?:num:"00"|"num":"00").*?\],h2=/)?.[0];
      if(!nav?.includes('videos')||(!nav.includes('roster')&&!nav.includes('shelf'))) throw Error('Update palette binding');
      // The pinned desktop bundle predates the full catalog. Supply commands
      // from the same metadata as the library, without rebuilding cover art.
      const pages=NAV_PAGES.map(p=>p.id==='map'?{...p,keys:p.keys.replace('游乐场 ','')}:
        p.id==='community'?{...p,name:'社区签到'}:p);
      bind(nav,'var Bl='+JSON.stringify(pages)+',h2=');
      const oldCommand=shell.match(/z\.push\(\{kind:"PAGE",title:"星海游乐场 [^}]+\}\)/)?.[0];
      if(!oldCommand)throw Error('Update arcade command binding');
      bind(oldCommand,'z.splice(1,0,...(window.GameLibrary?.commands()||[]))');
      bind('window.ShoreArcadeV38?.openOverlay(el.dataset.arcade==="patrol"?"patrol":"survivor")',
        'el.dataset.arcade==="patrol"?window.ShoreArcadeV38?.openOverlay("patrol"):window.GameLibrary?.open()');
      bind(String.raw`<button data-arcade data-icon="trial">\u6E38\u4E50\u573A</button>`,'<button data-arcade data-icon="trial">游戏库</button>');
      bind(String.raw`<button data-arcade>\u6E38\u4E50\u573A\u3000\u2197</button>`,'<button data-arcade>游戏库　↗</button>');
      bind('let K=wv({stage:n.stage,pet:n.pet,','let K=ShoreLife.connect({stage:n.stage,pet:n.pet,');
      bind('[Fx,iv,Jx,av])C({root:a,desktop:M,','[Fx,iv,ShoreLife.installShelf,args=>ShoreLife.installGarden({...args,effectPlayer:Qa})])C({root:a,desktop:M,');
    } else {
      bind('window.connectShore=e=>an({...e,decorations:!1})','window.connectShore=e=>ShoreLife.connect({...e,decorations:!1})');
    }
    const entry = 'export {connect} from "./shore/link.js";' +
      (panel ? 'export {watchGarden} from "./atlas/garden-watch.js";export {installGarden} from "./atlas/garden.js";export {installShelf} from "./atlas/shelf.js";' : '');
    const helpers=buildSync({
      stdin:{contents:entry,resolveDir:path.join(repo,'assets')},target:'chrome100',format:'iife',
      globalName:'ShoreLife',write:false,bundle:true,minify:true,loader:{'.css':'text','.wav':'binary'}
    }).outputFiles[0].text;
    fs.writeFileSync(target,helpers+'\n;'+shell);
  }
}
