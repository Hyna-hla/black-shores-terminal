import fs from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';

// An opaque sandbox cannot load file: subresources in Chromium. Bundle each
// game as its own local document and pin every script in its own CSP.
export function* pierPages(repoRoot) {
  const atlas = path.join(repoRoot, 'assets/atlas');

  const read = file => fs.readFileSync(path.join(atlas, 'pier', file), 'utf8').replace(/\r\n?/g, '\n');
  const tailwind = '/*' + read('tailwind.LICENSE') + '*/';
  const three = buildSync({
    entryPoints: [path.join(atlas, 'third-party/three.module.min.js')],
    format: 'iife', globalName: 'THREE', minify: true, bundle: true, target: 'chrome93', write: false,
  }).outputFiles[0].text;
  for (const name of ['tank', 'drill', 'mint', 'dust', 'legs', 'timber', 'tribe']) {
    const hashes = [];
    const html = read(name + '.html')
      .replace(/<link href="(\w+\.css)" rel="stylesheet">/g, (_, file) => '<style>' + (file === 'utilities.css' ? tailwind : '') + read(file) + '</style>')
      .replace(/<script src="(\w+\.js)"><\/script>/g, (_, file) => {
        const code = (file === 'three.js' ? three : read(file)).replace(/<\/script/gi, '<\\/script');
        hashes.push("'sha256-" + createHash('sha256').update(code).digest('base64') + "'");
        return '<script>' + code + '</script>';
      })
      .replace("script-src 'self'", () => 'script-src ' + hashes.join(' '));
    yield [name, html];
  }
}

export function stagePier(repoRoot, vendor) {
  const target = path.join(vendor, 'pier');
  fs.mkdirSync(target, { recursive: true });
  for (const [name, html] of pierPages(repoRoot)) {
    fs.writeFileSync(path.join(target, name + '.html'), html);
  }
}

// The packaged apps and single-file playtest must have the same roster and frame map.
export function actorBundle(repoRoot, { inline = false } = {}) {
  const assets = path.join(repoRoot, 'assets/actors');
  const read = file => fs.readFileSync(path.join(assets, file), 'utf8');
  const url = file => 'data:image/' + file.split('.').pop() + ';base64,' +
    fs.readFileSync(path.join(assets, file)).toString('base64');
  const cast = JSON.parse(read('pixel-cast.json'));
  const arena = ['atlas/tide-crab.webp', 'atlas/harbor.png', 'atlas/wardens.png'];
  const files = [...cast.map(a => a.img), ...arena];
  const parts = ['rig', 'choreo', 'fx', 'forms', 'tide-crab', 'stage', 'arena', 'pixel-runtime'];
  let source = parts.map(name => read(name + '.js')).join('\n');
  if (inline) {
    for (const actor of cast) actor.img = url(actor.img);
    for (const file of arena) source = source.replaceAll(file, url(file));
  }
  const script = [
    "(function(root){'use strict';const here=new URL('.',document.currentScript?.src||document.baseURI);",
    'const actors=' + JSON.stringify(cast) + ';',
    source,
    '})(window);',
  ].join('\n');
  const program = buildSync({
    stdin: { contents: script, sourcefile: 'actors.js' }, target: 'chrome93',
    minify: true, treeShaking: true, write: false,
  }).outputFiles[0].text;
  return { program, files, cast };
}

// Both hosts load local files. A classic script also works in the Android WebView.
export function stageAtlas(repoRoot, vendor, { desktop = false } = {}) {
  stagePier(repoRoot, vendor);
  const source = path.join(repoRoot, 'assets/atlas');
  const actors = path.join(repoRoot, 'assets/actors');
  const dest = path.join(vendor, 'actors');
  const { program, files } = actorBundle(repoRoot);
  for (const file of files) {
    const target = path.join(dest, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(actors, file), target);
  }
  fs.writeFileSync(path.join(dest, 'actors.js'), program);
  // Incremental desktop staging may contain the retired paper-doll body textures.
  if (desktop) {
    for (const {img} of JSON.parse(fs.readFileSync(path.join(actors, 'cast.json'), 'utf8'))) {
      if (/^atlas\/[a-z0-9-]+\.webp$/.test(img) && !files.includes(img)) {
        fs.rmSync(path.join(dest, img), { force: true });
      }
    }
  }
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
    for (const file of ['farm.cjs', 'kitchen.cjs', 'voyage.cjs', 'letters.cjs', 'talk.cjs', 'tidepack.cjs', 'harbor.cjs', 'patrol.cjs', 'pet.css', 'instruments.css']) {
      fs.copyFileSync(path.join(source, file), path.join(vendor, file));
    }
    fs.mkdirSync(path.join(vendor, 'scenes'), { recursive: true });
    for (const file of ['mist.webp', 'shores.png', 'rinascita.jpg', 'beacon.png']) {
      fs.copyFileSync(path.join(repoRoot, 'apps/android/scenes', file), path.join(vendor, 'scenes', file));
    }
  }
}
