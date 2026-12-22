import fs from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';

// Both hosts load local files. A classic script also works in the Android WebView.
export function stageAtlas(repoRoot, vendor, { desktop = false } = {}) {
  const source = path.join(repoRoot, 'assets/atlas');
  // Keep the cutscenes and the 24 textures off the desktop pet's startup path.
  const assets = path.join(repoRoot, 'assets/actors');
  const read = file => fs.readFileSync(path.join(assets,file),'utf8');
  const dest = path.join(vendor,'actors');
  const cast=JSON.parse(read('cast.json'));
  fs.mkdirSync(path.join(dest,'atlas'),{recursive:true});
  for (const img of [...cast.map(a=>a.img),'atlas/tide-crab.webp','atlas/harbor.png','atlas/wardens.png']) {
    fs.copyFileSync(path.join(assets,img),path.join(dest,img));
  }
  const parts=['rig','choreo','fx','clouds','jian','forms','tide-crab','cinder','relish','stage','runtime'];
  const program = [
    "(function(root){'use strict';const here=new URL('.',document.currentScript.src);",
    'const actors='+JSON.stringify(cast)+';',
    ...parts.map(part=>read(part+'.js')),
    '})(window);',
  ].join('\n');
  buildSync({stdin:{contents:program,sourcefile:'actors.js'},target:'chrome93',
    outfile:path.join(dest,'actors.js'),minify:true});
  buildSync({
    entryPoints: { floating: path.join(repoRoot, 'assets/shore/float.js'), atlas: path.join(source, 'entry.js'), ...(desktop ? { dial: path.join(source, 'dial.js') } : {}) },
    bundle: true,
    outdir: vendor,
    loader: { '.css': 'text', '.html': 'text', '.wav': 'binary' },
    format: 'iife',
    target: 'chrome93',
    minify: true,
  });
  fs.copyFileSync(path.join(source, 'third-party/three-LICENSE.txt'), path.join(vendor, 'three-LICENSE.txt'));
  fs.copyFileSync(path.join(repoRoot, 'assets/shore/motifs.js'), path.join(vendor, 'motifs.js'));
  for (const song of ['dusk', 'harbor']) {
    fs.copyFileSync(path.join(repoRoot, 'assets/music', song + '.ogg'), path.join(vendor, song + '.ogg'));
  }
  if (desktop) {
    for (const file of ['farm.cjs', 'voyage.cjs', 'letters.cjs', 'talk.cjs', 'tidepack.cjs', 'harbor.cjs', 'patrol.cjs', 'pet.css', 'instruments.css']) {
      fs.copyFileSync(path.join(source, file), path.join(vendor, file));
    }
    fs.mkdirSync(path.join(vendor, 'scenes'), { recursive: true });
    for (const file of ['mist.webp', 'shores.png', 'rinascita.jpg', 'beacon.png']) {
      fs.copyFileSync(path.join(repoRoot, 'apps/android/scenes', file), path.join(vendor, 'scenes', file));
    }
  }
}
