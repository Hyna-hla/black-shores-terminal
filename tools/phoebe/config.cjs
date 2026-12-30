const path=require('path');
const project=path.resolve(__dirname,'../..'),deps=path.join(project,'games/overdrive/node_modules');
const THREE=require(path.join(deps,'three/build/three.cjs'));
const dir=path.join(project,'apps/desktop/src/cursor-cat');
module.exports={THREE,project,deps,dir};
