const {project,dir}=require('./config.cjs'),path=require('path'),esbuild=require(project+'/node_modules/esbuild');
esbuild.buildSync({entryPoints:[path.join(__dirname,'player.mjs')],nodePaths:[project+'/games/overdrive/node_modules'],bundle:true,globalName:'PhoebeGL',minify:true,format:'iife',platform:'browser',legalComments:'eof',outfile:path.join(dir,'phoebe-player.js')});
