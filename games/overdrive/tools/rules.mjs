import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

// Execute the shipped TypeScript rule tables in Node. No renderer, wall clock
// or player storage is connected to these runs.
const {outputFiles:[bundle]}=await build({
  stdin:{contents:[
    'campaign','catalog','profile','operations','expedition','tactics','handling','bindings','links'
  ].map(name=>"export * from './src/"+name+"'").join('\n')+
    "\nexport {arena} from './src/maps'\nexport {random} from './src/maps/schema'",
    resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,platform:'node',format:'esm',write:false,footer:{js:'//# sourceURL=arena-rules.mjs'}
})
export default await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
