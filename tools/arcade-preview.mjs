// Assemble a self-contained playtest using the same gameplay, illustrations and rigs.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildSync} from 'esbuild';
import {CHARACTER_LIST} from '@omni-bot-pet/roster';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const image=f=>'data:image/'+f.split('.').pop()+';base64,'+fs.readFileSync(path.join(root,f)).toString('base64');
const assets='assets/actors/';
const cast=JSON.parse(read(assets+'cast.json'));
for(const a of cast)a.img=image(assets+a.img);
let runtime=['rig','choreo','fx','clouds','jian','forms','tide-crab','cinder','relish','stage','runtime']
 .map(k=>read(assets+k+'.js')).join('\n').replace(/atlas\/(?:tide-crab\.webp|harbor\.png|wardens\.png)/g,file=>image(assets+file));
runtime="(function(root){'use strict';const here=document.baseURI;const actors="+JSON.stringify(cast)+';\n'+runtime+'\n})(window);';
const spirits=CHARACTER_LIST.filter(c=>!cast.some(a=>a.id===c.id)).map(c=>({
 id:c.id,name:c.nameZh,model:JSON.parse(read(c.packRelPath))
}));
const src=String.raw`
import {installArcade} from './assets/atlas/arcade.js';
import {installTrial} from './assets/atlas/trial.js';
import {bindEffects} from './assets/atlas/foley.js';
import {gardenAction} from './assets/atlas/farm.cjs';
const root=document.body.attachShadow({mode:'open'});
root.append(document.getElementById('layout').content.cloneNode(true));
const $=id=>root.getElementById(id);
const spirits=${JSON.stringify(spirits)};
const characters=[...window.IslandActors.roster,...spirits];
const requested=new URL(location.href).searchParams.get('actor');
const current={character:characters.some(c=>c.id===requested)?requested:'qingxiao'};
const bank='playtest.3.1.0.expedition';
let saved=null;
try{saved=JSON.parse(localStorage.getItem(bank));}catch{}
let timeout;
const desktop={page:'trial',snapshot:{characters,current},scenes:document.baseURI,
 showToast(t){$('toast').hidden=false;$('toast').textContent=t;clearTimeout(timeout);timeout=setTimeout(()=>$('toast').hidden=true,2500);},
 openPage(k){if(k==='shelf')$('player').focus();else this.showToast('完整菜圃在终端内开放。');}};
const settingsAPI={async getModel(id){return spirits.find(c=>c.id===id)?.model||null;},
 async getPortrait(id){return spirits.find(c=>c.id===id)?.model.layers.flat||null;},async garden(op,slot,crop){
 const result=gardenAction(saved,next=>{
  localStorage.setItem(bank,JSON.stringify(next));
  saved=next;
 },op,slot,crop,Date.now(),current.character);
 return result;
}};
$('player').replaceChildren(...characters.map(c=>new Option(c.name,c.id,false,c.id===current.character)));
$('player').onchange=()=>{current.character=$('player').value;window.dispatchEvent(new Event('pet-snapshot'));};
bindEffects($('chime'),true);
const trial=installTrial({root,desktop,settingsAPI});
const arcade=installArcade({root,desktop,settingsAPI,...trial});
root.querySelector('[data-do=shelf]').remove();
root.querySelector('.tryHead [data-arcade]').textContent='游乐场　↗';
const syncPlayer=()=>{$('player').disabled=!!root.querySelector('.isBrawl,.portOpen');};
const monitor=new MutationObserver(syncPlayer);
for(const node of [$('tab-trial'),$('combat')])monitor.observe(node,{attributes:true,attributeFilter:['class']});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented)arcade.back();});
window.dispatchEvent(new Event('pet-snapshot'));
if(location.hash==='#arcade')root.querySelector('[data-arcade]').click();
else if(location.hash==='#harbor')trial.harbor();
else {const start=root.querySelector('[data-arcade]');start.dataset.arcade='patrol';start.click();delete start.dataset.arcade;}
`;
const result=buildSync({stdin:{contents:src,resolveDir:root},write:false,format:'iife',bundle:true,minify:true,loader:{'.wav':'binary'},target:'chrome100'});
const css=['instruments','trial','forge','arcade','harbor','patrol'].map(k=>read('assets/atlas/'+k+'.css')).join('\n').replace(':root',':host');
const ui='<style>'+css+
 ':host{--serif:SimSun,serif;--observatory:url('+image('apps/android/scenes/beacon.png')+')} .app{background:linear-gradient(135deg,#142c4a,#091728);min-height:100vh}.cover{padding:7px 3.5%;display:flex;align-items:center;gap:15px;color:#dcebf5;font-size:14px}.cover label{margin-left:auto}.cover select{background:#0c243d;padding:4px}.cover small{color:#b1cbde}#toast{position:fixed;bottom:14vh;left:50%;transform:translateX(-50%);color:white;background:#0c1936;padding:12px;z-index:95}.cover:has(+.isBrawl) #player{pointer-events:none}@media(max-width:540px){.cover small{display:none}}</style>';
const layout='<div class="app"><div class="cover"><strong>离线试玩</strong><small>存档与终端分开</small><label>角色 <select id="player"></select></label><label><input type="checkbox" id="chime">音效</label></div><section id="tab-trial" class="active"></section><div id="toast" hidden></div></div>';
const script=(runtime+'\n'+result.outputFiles[0].text).replace(/<\/script/gi,'<\\/script');
const notices = JSON.stringify({license:read('LICENSE'), notice:read('NOTICE.md')}).replaceAll('<','\\u003c');
const out=process.argv[2]||'群岛游乐场-离线试玩.html';
fs.writeFileSync(out,'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>巡潮行 · 黑海岸终端</title><style>body{margin:0;background:#0b182b;color:white;user-select:none}</style><body><script id="project-notices" type="application/json">'+notices+'</script><template id="layout">'+ui+layout+'</template><script>'+script+'</script></body></html>');
console.log(out,fs.statSync(out).size);
