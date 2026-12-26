import {compileCharacterPack} from './character-pipeline/build-pack.mjs';
import {stagePet} from './lib/stage-pet.mjs';
import {fits} from './character-pipeline/fit-batch3.mjs';
import {listCharacters,validateRoster} from '../packages/roster/src/index.mjs';
import {runPackQa} from './character-pipeline/qa-grid.mjs';
import {join,resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
const [op='build',...requested]=process.argv.slice(2);
if(!['build','stage','grid'].includes(op))throw Error('Use build | stage | grid [ids...]');
const ids=requested.length?requested:Object.keys(fits);
for(const id of ids)if(!Object.hasOwn(fits,id))throw Error('Unknown batch 3 character: '+id);
validateRoster();
if(op==='build')for(const charId of ids){
 const pack=await compileCharacterPack({charId});
 console.log('compiled',charId,pack.name,pack.rig.eyes.at);
}
const vendor='apps/desktop/vendor';
if(op!=='grid'){
 const {stagedIds}=stagePet(vendor);
 if(stagedIds.length!==listCharacters().length)throw Error('Incomplete roster');
 console.log('staged',stagedIds.length);
}else{
 const folder=resolve('../验收/九宫格');
 mkdirSync(folder,{recursive:true});
 const summary={};
 for(const charId of ids){
   const packPath=join(vendor,'avatars',charId+'.json');
   const r=await runPackQa({charId,packPath,outPath:join(folder,charId+'-qa.png'),compareBaselineIds:['shorekeeper','aemeath']});
   if(!r.passed)process.exitCode=1;
   console.log(charId,r.passed,r.checks);
   summary[charId]={passed:r.passed,...r.checks};
 }
 writeFileSync(join(folder,ids.length===17?'report.json':'partial.json'),JSON.stringify(summary,null,2));
}
