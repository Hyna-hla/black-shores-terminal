'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {indexFolders,classify}=require('../apps/desktop/src/quick-tools.cjs');
test('calculator parses nested expressions, signs and percentages without running input',()=>{
  for(const [source,value] of [['2 + 3 × 4','14'],['（28＋12）×0.8','32'],['5*(-4+10%)','-19.5'],['1÷0',null],['1+2 3',null],['3 + globalThis.close()',null],['file2025-08.md',null],['0.1 + 0.2','0.3']])
    assert.equal(classify(source).result,value,source);
});
test('localized unit conversions preserve dimensions and temperatures',()=>{
  for(const [source,value] of [['2 GB 转 MB','2048 MB'],['86 °F 转 °C','30 °C'],['12 英寸 转 厘米','30.48 cm'],['1.5 h to min','90 min'],['5 kg 转 公里',null],['30cm转mm','300 mm']])
    assert.equal(classify(source).result,value,source);
});
test('local search scopes files and start menu software, supports invalidation',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'bs-search-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  await fs.mkdir(path.join(dir,'资料'));await fs.mkdir(path.join(dir,'node_modules'));
  await fs.writeFile(path.join(dir,'资料','记录.txt'),'');
  await fs.writeFile(path.join(dir,'程序.lnk'),'');
  await fs.writeFile(path.join(dir,'node_modules','omit.txt'),'');
  const files=await indexFolders([dir,dir]);assert.equal(files.entries.length,2);
  const apps=await indexFolders([dir],true);assert.deepEqual(apps.entries.map(i=>i.name),['程序']);
  const expired=await indexFolders([dir],false,()=>true);assert.equal(expired.entries.length,0);assert.equal(expired.partial,true);
});
