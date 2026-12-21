import fs from 'node:fs';
fs.mkdirSync('proof',{recursive:true});
const root='apps/desktop/release/黑海岸终端-win32-x64/resources/app/';
const read=f=>fs.readFileSync(root+f,'utf8');
const list=JSON.parse(read("vendor/roster.json")).characters.map(({id,nameZh:name})=>({id,name}));
const embedded=list.map(({id})=>'<script type="application/json" id="model-'+id+'">'+read('vendor/avatars/'+id+'.json').replaceAll('<','\\u003c')+'</script>').join('\n');
const svg=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="'+path+'"/></svg>';
const refined=fs.readFileSync('extras/lily-polish.png').toString('base64');
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src data: blob:">
<title>莉莉 · 纯桌宠预览</title>
<style>
*{box-sizing:border-box}body{margin:0;color-scheme:dark;--bg:#212329;--fg:#f3f2f5;--border:#40424c;--quiet:#aeafb9;--hover:#373942;--selected:#463e52;--hint:#dbc4fd;background:var(--bg);color:var(--fg);font:14px system-ui,"Microsoft YaHei UI",sans-serif;user-select:none}
body.light{color-scheme:light;--bg:#f5f5f6;--fg:#292839;--border:#d7d6dd;--quiet:#696875;--hover:#e8e7ed;--selected:#eae1f6;--hint:#573c7a}
#refined{position:absolute;left:50%;top:50%;transform:translate(-50%,-54.5%);width:min(calc(1.24 * var(--size,220px)),92vw,calc(80.6vh - 86.8px));height:auto;pointer-events:none}
#variant{display:inline-flex;padding:3px;gap:3px;background:var(--hover);border-radius:12px;margin-bottom:12px}
#variant[hidden],#refined[hidden]{display:none}
#variant button{height:33px;padding:0 13px;font-size:13px}
#variant button[aria-pressed=true]{background:var(--bg);color:var(--hint)}
body.still #pet{visibility:hidden}
main{height:100vh;height:100dvh;display:grid;grid-template-rows:1fr auto}
#scene{display:grid;place-items:center;min-height:0;isolation:isolate;position:relative;overflow:hidden;touch-action:manipulation}
bot-avatar#pet{display:block;width:min(var(--size,220px),74vw,calc(65vh - 70px));touch-action:none;cursor:pointer}
bot-avatar:focus-visible,button:focus-visible,select:focus-visible{outline:2px solid var(--hint);outline-offset:2px}
footer{width:min(96%,620px);margin:0 auto;padding-bottom:max(22px,env(safe-area-inset-bottom));color:var(--quiet);text-align:center}
nav{display:flex;justify-content:center;align-items:center;gap:11px;flex-wrap:wrap}
.group{display:flex;align-items:center;gap:2px}button,select{border:0;background:transparent;color:var(--fg);font:inherit;min-width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;border-radius:9px;padding:0 7px}select{max-width:115px;text-align:center;text-align-last:center;font-weight:600;padding:0 4px}
option{background:var(--bg);color:var(--fg)}
button:hover,select:hover{background:var(--hover)}button[aria-pressed=true]{background:var(--selected);color:var(--hint)}
.group.size button{font-variant-numeric:tabular-nums;font-size:13px}
.sep{height:15px;width:1px;background:var(--border)}
footer p{margin:11px 0 0;font-size:12px;letter-spacing:.04em}
body.bare footer{visibility:hidden}
@media(max-width:540px){nav{gap:2px 6px}.sep{display:none}footer{padding-bottom:max(16px,env(safe-area-inset-bottom))}.group.choose{flex-basis:100%}.group.size button,button{min-width:44px;height:44px}footer p{font-size:11px}}
@media(max-height:405px){footer{padding-bottom:6px}footer p{display:none}bot-avatar#pet{max-width:56vh}}
</style></head><body><main>
<div id="scene"><bot-avatar data-direct-webgl id="pet" blink="auto" role="button" aria-label="莉莉，点击互动" tabindex="0"></bot-avatar><img id="refined" alt="莉莉透明精修稿" hidden src="data:image/png;base64,${refined}"></div>
<footer><div id="variant" role="group" aria-label="莉莉画稿对照"><button aria-pressed="true" id="rigView">原模型</button><button id="artView" aria-pressed="false">精修静图</button></div><nav aria-label="预览设置">
<div class="group choose"><button id="prev" aria-label="上一个角色" title="上一个角色（←）">${svg('m14.5 5-7 7 7 7')}</button>
<select aria-label="切换角色" id="who">${list.map(c=>'<option value="'+c.id+'">'+c.name+'</option>').join('')}</select>
<button id="next" aria-label="下一个角色" title="下一个角色（→）">${svg('m9.5 5 7 7-7 7')}</button></div>
<i class="sep"></i><div class="group size" aria-label="尺寸">${[120,160,220,290].map(n=>'<button data-size="'+n+'" aria-pressed="'+(n===220)+'" title="'+n+' 档">'+n+'</button>').join('')}</div>
<i class="sep"></i><div class="group">
<button id="theme" aria-label="切换深浅背景" title="切换深浅背景">${svg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 0v20m0-17a7 7 0 0 1 0 14Z')}</button>
<button id="hide" aria-label="隐藏工具栏，点空白恢复" title="隐藏工具栏，点空白恢复">${svg('M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5')}</button></div>
</nav><p id="help">点角色互动　·　长按抱抱　·　点空白处隐藏或显示工具栏</p></footer></main>
${embedded}
<script>${read('vendor/bot-avatar.js')}</script>
<script>${read('src/motion.js')}</script>
<script>
const el=id=>document.getElementById(id),av=el('pet'),who=el('who'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
av.unbindTracking();const gesture=createPetGestures(av,reduce),cache=new Set();
let longTimer=null,held=false,turn=0,press=null,still=false;
function showStill(on){
 still=on&&who.value==='lily';
 document.body.classList.toggle('still',still);
 el('rigView').setAttribute('aria-pressed',String(!still));
 el('artView').setAttribute('aria-pressed',String(still));
 el('refined').hidden=!still;
 av.setSuspended(still||document.hidden);
 el('help').textContent=still?'精修稿仅作静态对照　·　点空白处隐藏或显示工具栏':'点角色互动　·　长按抱抱　·　点空白处隐藏或显示工具栏';
}
el('artView').onclick=()=>showStill(true);el('rigView').onclick=()=>showStill(false);
function select(id){
 who.value=id;if(!who.value)return;
 el('variant').hidden=id!=='lily';showStill(false);
 if(!cache.has(id))BotAvatar.define(id,JSON.parse(el('model-'+id).textContent));
 cache.delete(id);cache.add(id);
 av.setAttribute('rig',id);av.setBreathing(true,id);
 while(cache.size>3){const oldest=cache.values().next().value;cache.delete(oldest);BotAvatar.undefine(oldest)}
 const name=who.selectedOptions[0].textContent;
 av.setAttribute('aria-label',name+'，点击互动');document.title=name+' · 纯桌宠预览';turn=0;
}
function move(by){select(who.options[(who.selectedIndex+by+who.length)%who.length].value)}
who.onchange=()=>select(who.value);el('prev').onclick=()=>move(-1);el('next').onclick=()=>move(1);
for(const b of document.querySelectorAll('[data-size]'))b.onclick=()=>{
 el('scene').style.setProperty('--size',b.dataset.size+'px');
 for(const n of document.querySelectorAll('[data-size]'))n.setAttribute('aria-pressed',String(b===n));
 av.resize();
};
el('theme').onclick=()=>document.body.classList.toggle('light');
const bare=()=>document.body.classList.toggle('bare');
el('hide').onclick=()=>{bare();av.focus({preventScroll:true})};
el('scene').onclick=e=>{if(e.target===el('scene'))bare()};
function tap(){gesture.play(['wink','happy','shy','nod','curious'][turn++%5])}
av.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;press=e.pointerId;held=false;av.setPointerCapture(press);
 clearTimeout(longTimer);longTimer=setTimeout(()=>{held=true;gesture.cuddle()},480)
});
av.addEventListener('pointerup',e=>{if(press!==e.pointerId)return;clearTimeout(longTimer);press=null;if(!held)tap()});
av.addEventListener('pointercancel',()=>{clearTimeout(longTimer);press=null});
av.oncontextmenu=e=>e.preventDefault();
av.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tap()}};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')document.body.classList.remove('bare');
 if(e.target===who||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1);
});
document.addEventListener('visibilitychange',()=>av.setSuspended(still||document.hidden));
select('lily');
</script>
<!--${fs.readFileSync('LICENSE','utf8').replaceAll('--','—')}-->
</body></html>`;
fs.writeFileSync('proof/莉莉与伙伴-离线预览.html',html);
console.log(list.length,html.length);
