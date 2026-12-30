import {createForge} from './forge.js';
import G from './tidepack.cjs';
import {relic,rarity,hue,wheel,sentinel} from './relics.js';
import {mechanical} from './foley.js';
import {plantArt} from './produce.js';
import {fresh,actInRun,rivals} from './brawl.js';
import {trialActor} from './players.js';
import {openHarbor} from './harbor.js';
import Harbor from './harbor.cjs';
const {W,H,gear,sets,stats,grades,placed,cells,coords,magnitude,affix}=G;
const modes=['逐层试炼','无尽守潮','限时试刀','沉钟遗港'];
const code=n=>String(n).padStart(2,'0');
const grade=i=>rarity[i.q];
const name=i=>sets[i.s][0]+' · '+gear[i.t][0];
const fmt=(n,k)=>n+(k>=3?'%':'');
const quantity=i=>gear[i.t][2]+' +'+magnitude(i)+([2,4,6].includes(i.t)?'%':'');
const shape=i=>cells(i.t,i.r);
// Only show a link when at least one of the touching relics benefits (see G.build).
const pairs=[[0,2],[0,6],[1,3],[2,4],[3,5],[4,6]];
const linked=(a,b)=>a===7||b===7||pairs.some(([x,y])=>(x===a&&y===b)||(x===b&&y===a));
const box=i=>[0,1].map(k=>1+Math.max(...shape(i).map(p=>p[k])));
const act=(op,text,cl='',v='',disabled=false)=>`<button type="button" class="${cl}" data-do="${op}" data-v="${v}" ${disabled?'disabled':''}>${text}</button>`;
const style=i=>`--gem:${hue(i)};--rarity:${grade(i)}`;
const myId=d=>d.snapshot?.current.character;
const frame=wheel();
const motion=matchMedia('(prefers-reduced-motion:reduce)');
// Fixed etching behind the controls. No animation loop or random draws for the sky.
const sky=`<svg class="trySky" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="currentColor">
 <g transform="translate(720 398)" opacity=".46">
  <circle r="516"/><circle r="524" stroke-dasharray="1 8" stroke-width="5"/>
  <circle r="399" stroke-dasharray="192 8 4 8"/><circle r="385" stroke-dasharray="1 24" stroke-width="8"/>
  <ellipse rx="874" ry="310" transform="rotate(-24)"/><ellipse rx="930" ry="220" transform="rotate(18)"/>
 </g>
 <path d="M0 253 127 214 206 94 363 126 421 79 545 121M940 755 1083 645 1208 669 1376 542 1440 575M1114 47 1248 109 1309 86 1440 203M0 634 160 702 314 661 408 733" opacity=".65"/>
 <g fill="#ffe3a8" stroke="none">${[[127,214],[206,94],[363,126],[421,79],[545,121],[1083,645],[1208,669],[1376,542],[1248,109],[1309,86],[160,702],[314,661],[408,733]].map(([x,y])=>`<path transform="translate(${x} ${y})" d="M0 -7 1 -1 5 0 1 1 0 7 -1 1 -5 0 -1 -1Z"/>`).join('')}</g>
</svg>`;
const compass=`<svg class="tryCompass" viewBox="-28 -28 56 56" fill="none" stroke="currentColor" aria-hidden="true">
 <circle r="20"/><circle r="23" stroke-dasharray="1 3"/><path d="M-15 -15 15 15M-15 15 15 -15"/>
 <path d="M0 -27 5 -5 24 0 5 5 0 27 -5 5 -24 0 -5 -5Z" fill="#142a40"/><path d="M0 -19 3 0 0 19 -3 0Z" fill="currentColor"/>
</svg>`;
function tile(i,selected=false,store=false){
 const [w,h]=box(i),form=shape(i);
 const angled=i.t===0&&h===3;
 const art=store?relic(i,(i.t===0?-42:0)+i.r*90):relic(i,angled?90:0,i.t===0);
 const pos=store?'':`left:${20*i.x}%;top:${25*i.y}%;width:${20*w}%;height:${25*h}%;`;
 const skin=form.map(([x,y])=>{
   const find=(dx,dy)=>form.some(([a,b])=>a===dx&&b===dy);
   const line=[[x,y-1],[x+1,y],[x,y+1],[x-1,y]].map(([a,b])=>find(a,b)?'0':'2px').join(' ');
   return `<i data-cell="${x},${y}" style="left:${100*x/w}%;top:${100*y/h}%;width:${100/w}%;height:${100/h}%;border-width:${line}"></i>`;
 }).join('');
 const [x,y]=form[0];
 const badge=store?'':`left:${100*x/w}%;top:${100*y/h}%`;
 return `<button type="button" class="piece ${store?'spare':''} ${selected?'chosen':''}" aria-label="${name(i)} +${i.plus} · ${grades[i.q]}" title="${name(i)} · ${quantity(i)}" style="${pos}${style(i)}" data-item="${i.id}" aria-pressed="${selected}">${store?'':skin}
   <span class="object ${angled?'tall':''} ${!store&&i.t===1?'wing turn'+i.r:''}">${art}</span>
   <em style="${badge}">${i.plus?'+'+i.plus:['焰','月','星'][i.s]}</em></button>`;
}

export function installTrial({root,desktop:d,settingsAPI:api}){
 const el=root.getElementById('tab-trial'),$=id=>root.getElementById(id);
 let guest='';
 const hero=()=>d.snapshot?.characters.find(c=>c.id===(guest||myId(d)));
 const active=()=>d.page==='trial'&&!!hero();
 let role='',p,stock,crops,sel=1,mode=0,floor=1,action='',busy=false,version=0,drag,anim=0,stopped=false;
 let rotation=0,confirm=0,face='',ending;
 let brawl=false,requested=false,port,requestedPort=false,preferredPart=0;
 const pageTitle=b=>{
   const name=b?'背包乱斗':'深潮远征';
   const nav=root.querySelector('[data-tab=trial]');
   if(nav?.lastChild?.nodeType===3)nav.lastChild.textContent=name;
   el.setAttribute('aria-label',name);
 };
 const equippedItem=i=>brawl?placed(i):G.worn(p,i);
 const panelStats=pack=>G.build(pack,brawl?'runner':role,!brawl);
 const current=()=>p.items.find(i=>i.id===sel);
 const notify=(s,err=false)=>d.showToast(s,err);
 const restore=()=>{if(ending)ending();};
 motion.addEventListener?.('change',()=>{if(motion.matches)restore();});
 const shell=`<div class="tryWrap">
   ${sky}
   <header class="tryHead"><div class="tryHeading">${compass}<h2 id="tryTitle"></h2></div><div id="tryModes"></div><button data-arcade>游乐场　↗</button><div class="dust"><i></i> 晶砂 <strong id="tryDust"></strong></div></header>
   <div class="tryBench">
    <aside class="summon">
     <div class="heroDisc">${frame}<img id="tryFace" alt=""/></div>
     <div class="tryBio"><strong id="tryName"></strong><small id="tryKind"></small></div>
     <div id="tryStats"></div><div id="trySets"></div>
     <div class="petLinks">${act('shelf','换卡带')+act('train','精灵培养','glint')}</div>
    </aside>
    <div class="kit">
      <div class="tryLine"><b id="kitName"></b><span id="gridNote">按住拖动　·　R 旋转</span></div>
      <div id="kitGrid" aria-label="背包，五列四行"></div>
      <div class="tryLine"><b>备用仓库 <small id="tryCount"></small></b><span class="sparePage">${act("left","‹")} <span id="kitRules"></span> ${act("right","›")}</span></div>
      <div id="kitStorage"></div>
    </div>
    <aside class="inspection" id="tryInfo"></aside>
   </div>
   <div class="tryBar" id="tryBar"></div>
   </div>
   <div id="combat" hidden></div>`;
 el.innerHTML=shell;
 const model=trialActor(el.querySelector('.heroDisc'),d.scenes);
 window.addEventListener('isle-play',e=>model.pause(e.detail));
 const board=$('kitGrid'),supply=$('kitStorage'),arena=$('combat');
 const touch=matchMedia('(pointer:coarse)');
 const note=()=>touch.matches?'按住拖动　·　点选调配':'按住拖动　·　R 旋转';
 $('gridNote').textContent=note();
 const forge=createForge({arena,model:()=>p,target:current,commit});
 const markers=Array.from({length:W*H},(_,n)=>`<button class="square" aria-label="第 ${1+n%W} 列，第 ${1+Math.floor(n/W)} 行" data-space="${n}"></button>`).join('');
 function statsFor(next){
   const b=panelStats(p),show=next?panelStats(next):b;
   $('tryStats').innerHTML=stats.map((label,i)=>{
    const diff=show.a[i]-b.a[i];
    return `<div><span>${label}</span><strong>${fmt(show.a[i],i)}</strong>${diff?`<i class="${diff<0?'minus':''}">${diff>0?'+':''}${diff}</i>`:''}</div>`;
   }).join('');
   $('trySets').innerHTML=sets.map(([s,t,u],n)=>`<div title="2 件 ${t} · 4 件 ${u}" class="${show.set[n]>=2?'lit':''}" style="--gem:${hue({s:n})}"><i></i><b>${s} ${show.set[n]}</b><span>${show.set[n]>=4?t+' / '+u:show.set[n]>=2?t:'2 件 '+t}</span></div>`).join('');
   $('tryKind').innerHTML=G.kinds[b.k]+'<span>回复 '+show.heal+'　·　反伤 '+show.thorn+'</span>';
 }
 function grid(){
   const slots=brawl?null:G.outfit(p);
   const placedItems=p.items.filter(i=>brawl?placed(i):slots[i.t]===i.id), wornIds=new Set(placedItems.map(i=>i.id));
   const stored=p.items.filter(i=>!wornIds.has(i.id)).reverse();
   const old=supply.scrollLeft;
   board.classList.toggle('fixedSlots',!brawl);
   board.setAttribute('aria-label',brawl?'背包，五列四行':'远征装备栏');
   board.innerHTML=brawl?markers+placedItems.map(i=>tile(i,i.id===sel)).join(''):gear.map(([label],t)=>{
     const i=placedItems.find(k=>k.t===t);
     return '<div class="armSlot">'+(i?tile({...i,r:0},i.id===sel,true):'<span class="vacant">'+compass+'空</span>')+'<b>'+label+'</b></div>';
   }).join('');
   supply.innerHTML=stored.map(i=>tile(i,i.id===sel,true)).join('')||'<small>暂无备用装备</small>';
   supply.scrollLeft=old;
   for(const b of el.querySelectorAll('.sparePage button'))b.hidden=supply.scrollWidth<=supply.clientWidth;
   $('tryCount').textContent=stored.length+' 件';
   if(brawl)highlightLinks(current());
 }
 function highlightLinks(item){
   const activeIds=new Set(item?G.neighbors(p,item).filter(j=>linked(item.t,j.t)).map(j=>j.id):[]);
   for(const btn of board.querySelectorAll('[data-item]'))btn.classList.toggle('adjacent',activeIds.has(+btn.dataset.item));
 }
 function reason(i){
   const list=G.neighbors(p,i);
   const count=(...kinds)=>list.filter(k=>kinds.includes(k.t)).length;
   const extra=[count(2)*12,22,count(0)*5,count(1)*8,count(2)*10,Math.round(magnitude(i)/7)+count(3)*6,count(0,4)*4,list.length*10];
   return ['斩击 +','生命 +','暴击 +','治疗 +','箭伤 +','反伤 +','攻击 +','雷击 +'][i.t]+extra[i.t]+(i.t===2?'%':'');
 }
 function inspect(){
   const info=$('tryInfo'),i=current();
   if(action==='train'){
     info.innerHTML=`<div class="tryLine"><b>精灵培养</b>${act('back','返回装备')}</div><p>消耗菜圃收成，永久提高当前精灵的试炼属性。</p>`+
       p.train.map((lv,n)=>{
         const price=G.price(lv),able=lv<30&&stock[n]>=price;
         return `<div class="food"><svg viewBox="-44 -46 88 85" aria-hidden="true">${plantArt[n]}</svg><div><b>${['生命 +18','攻击 +3','防御 +2'][n]}</b>　<small>Lv.${lv}</small><p>${crops[n].name}　${stock[n]} / ${price}</p></div>${act('feed',lv===30?'已满':'培养','',n,!able)}</div>`;
       }).join('')+act('garden','前往岛上菜圃　↗','glint full');
     return;
   }
   if(!i){info.innerHTML='<h3>整理装备</h3><p>逐层试炼可获得装备。也可以使用晶砂兑换一件 +0 装备。</p>'+act('supply','换一件 +0 装备 · '+G.supplyCost+' 晶砂','glint full','',p.dust<G.supplyCost)+act('train','精灵培养','full');return;}
   const equipped=equippedItem(i);
   const detail=sets[i.s],num=panelStats(p).set[i.s];
   info.innerHTML=`<div class="tryLine"><b>${equipped?'已装备':'备用装备'}</b><span style="color:${grade(i)}">◆ ${grades[i.q]}</span></div>
    <div class="itemFace" style="${style(i)}"><div>${relic(i,i.t===0?-42:0)}</div><section><h3>${name(i)}</h3><b>${brawl?shape(i).length+" 格":"+"+i.plus+"　远征装备"}</b></section></div>
    <div class="props"><b>${quantity(i)}</b><b>${stats[i.m]} +${fmt(affix(i),i.m)}</b></div>
    <p>${brawl?gear[i.t][3]:G.effects[i.t]+(mode===3&&[0,4,7].includes(i.t)?'，冷却结束后由攻击命中触发':'')}。${brawl&&equipped?`<strong>${reason(i)}</strong>`:''}</p>
    <div class="setDetail" style="--gem:${hue(i)}"><b>${detail[0]}套装　${num} 件</b>
    <p class="${num>=2?'live':''}">Ⅱ　${detail[1]}</p><p class="${num>=4?'live':''}">Ⅳ　${detail[2]}${mode===3?'，'+Harbor.setExtras[i.s]:''}</p></div>
    <div class="tryActions">${brawl?act('rotate','旋转 ↻')+act(equipped?'store':'equip',equipped?'卸下':'自动放入','glint'):act(equipped?'remove':'wear',equipped?'卸下':G.outfit(p)[i.t]?'替换同类装备':'穿戴','glint')}</div>
    ${brawl?'':act('up','装备强化　·　成功率 '+G.chance*100+'%','full')}
    ${brawl||equipped?'':act('break',(confirm===sel?'确认分解':'分解')+'　+'+G.salvage(i)+' 晶砂','salvage full')}`;
 }
 function bar(){
   if(brawl){
    const enemy=G.enemy(rivals[p.round]);
    $('tryBar').innerHTML='<div class="encounter"><b>第 '+(p.round+1)+' / 5 轮　'+enemy.name+'</b><span>生命 '+enemy.hp+'　攻击 '+enemy.atk+'　防御 '+enemy.def+'</span></div><span class="barNote">胜利后从三件装备中挑一件</span>'+act('fight','迎战','launch');
    return;
   }
   if(mode===3){
     $('tryBar').innerHTML='<div class="encounter"><b>沉钟遗港 · 手动突围</b><span>已通关 '+(p.harbor||0)+' 阶 · 定向掉落</span></div>'+
       '<span class="barNote">三处战区　·　带入当前角色装备</span>'+act('harbor','选择难度','launch');
     return;
   }
   const e=G.enemy(floor);
   const body=mode===0?
      act('prev','‹','switch','',floor<=1)+`<div class="encounter"><b>第 ${code(floor)} 层　${e.name}</b><span>生命 ${e.hp}　攻击 ${e.atk}　防御 ${e.def}</span></div>`+act('next','›','switch','',floor>=Math.min(G.waves.length,p.cleared+1)):
      mode===1?`<div class="encounter"><b>连续迎战　·　最佳 ${p.best} 波</b><span>保留血量，每波奖励 3 晶砂</span></div>`:
      `<div class="encounter"><b>20 秒输出　·　最佳 ${p.record}</b><span>固定暴击序列，标靶防御 12</span></div>`;
   $('tryBar').innerHTML=body+`<span class="barNote">${['再掉落 '+(10-p.pity)+' 件内必出史诗','每突破一波再奖 4 晶砂','无消耗　·　不掉落装备'][mode]}</span>`+act('fight',['开始试炼','迎战潮汐','开始试刀'][mode],'launch');
 }
 function paint(landed){
    const focus=root.activeElement;
    const creature=hero();
    $('tryName').textContent=creature.name.split(' (')[0];
    pageTitle(brawl);el.classList.toggle('isBrawl',brawl);
    $('tryTitle').innerHTML=brawl?'背包乱斗<small>五轮挑战 · 仅当局有效</small>':'深潮远征<small>ABYSSAL EXPEDITION</small>';
    $('kitName').textContent=brawl?'本局背包':'穿戴装备';
    $('kitRules').textContent=brawl?'仅背包内生效':'每类可穿一件';
    $('gridNote').textContent=brawl?note():'装备和强化永久保留';
    el.querySelector('.dust').hidden=brawl;el.querySelector('.petLinks').hidden=brawl;
    $('tryModes').innerHTML=brawl?'<span>每局从零开始，退出即清空</span>'+act('fresh','重开')+act('exitBrawl','返回远征'):modes.map((m,n)=>act('mode',m,n===mode?'checked':'',n)).join('');
    for(const btn of $('tryModes').querySelectorAll('[data-do=mode]'))btn.setAttribute('aria-pressed',String(+btn.dataset.v===mode));
    $('tryDust').textContent=p.dust??'';
    statsFor();grid();inspect();bar();
    if(landed!=null)el.querySelector('[data-item="'+landed+'"]')?.classList.add('seated');
    // Rebuilding the board must not strand keyboard users at the top of the page.
    if(focus && !focus.isConnected && arena.hidden){
      const {item,space,do:op,v}=focus.dataset;
      const next=item||space!=null||['rotate','equip','store','wear','remove'].includes(op)
        ?el.querySelector('[data-item="'+(item||sel)+'"]')
        :op&&el.querySelector('[data-do="'+op+'"][data-v="'+v+'"]');
      next?.focus({preventScroll:true});
    }
 }
 function cancel(){
   port?.dispose();port=null;
   model.stage(null);model.pause(false);
   forge.reset();
   cancelAnimationFrame(anim);anim=0;stopped=true;ending=null;
   arena.hidden=true;arena.replaceChildren();el.firstElementChild.inert=false;
 }
 function enterPort(){
   if(!p||busy||brawl||port||!active())return;
   requestedPort=false;
   if(p.offers){choose();return;}
   mode=3;action='';paint();model.pause(true);
   arena.hidden=false;el.firstElementChild.inert=true;
   const index=sel;
   port=openHarbor({arena,id:role,pack:p,name:hero().name.split(' (')[0],focus:preferredPart,
     scenes:d.scenes,getPortrait:id=>api.getPortrait(id),
     exit:()=>{cancel();$('tryBar').querySelector('.launch')?.focus({preventScroll:true});},
     submit:args=>{preferredPart=args.focus;commit('harbor',index,args);}
   });
 }
 function startBrawl(){
   version++;cancel();endDrag();busy=false;role=guest||myId(d);mode=0;action='';confirm=0;
   p=fresh();sel=1;floor=1;brawl=true;requested=false;
   face='';$('tryFace').removeAttribute('src');
   const slotId=role;
   api.getPortrait(role).then(src=>{if(brawl&&role===slotId&&src){face=src;$('tryFace').src=src;}}).catch(()=>{});
   paint();model.show(role);
 }
 async function sync(force=false){
   if(!active()){version++;cancel();model.dispose();endDrag();busy=false;brawl=false;guest='';p=null;pageTitle(false);return;}
   const id=myId(d);
   if(requested){startBrawl();return;}
   if(brawl)return;
   if(!force&&id===role&&p)return;
   const token=++version;
   cancel();endDrag();busy=false;
   const changed=role!==id;role=id;p=null;
   el.firstElementChild.inert=true;
   try{
     const data=await api.garden('read');
     if(token!==version)return;
     if(!data||data.error)throw Error();
     p=G.read(data,id);stock=data.stock;crops=data.crops;
     if(changed||action==='train'){mode=0;action='';sel=1;confirm=0;}
     if(!current())sel=p.items[0]?.id;
     floor=Math.min(p.cleared+1,G.waves.length);
     if(changed||!face){
       face='';$('tryFace').removeAttribute('src');
       api.getPortrait(id).then(src=>{if(src&&id===role){face=src;$('tryFace').src=src;}});
     }
     el.firstElementChild.inert=false;paint();
     model.show(id);
     if(requestedPort)enterPort();else if(p.offers)choose();
   }catch{if(token===version)notify('无法读取试炼存档，请检查数据目录',true);}
 }
 async function commit(op,index=sel,args={}){
   if(busy||!p||!active())return;
   const token=version;
   busy=true;
   try{
     if(brawl){
       const result=actInRun(p,op,index,args);
       if(!result)return;
       p=result.p;
       if(result.drop){cancel();sel=result.drop.id;action='';supply.scrollLeft=0;}
       paint(op==='place'||op==='spin'?index:null);
       if(result.drop)supply.querySelector('.chosen')?.focus({preventScroll:true});
       if(result.receipt)play(result.receipt);else mechanical('lock');
       return;
     }
     const data=await api.garden('tune',role,{op,rev:p.rev,index,...args});
     if(token!==version||role!==myId(d))return;
     if(data?.error){
       notify(data.error,true);
       if(op==='harbor'||data.error.includes('背包已变化')||data.error.includes('库存不足'))sync(true);
       else paint();
       return;
     }
     p=G.read(data,role);stock=data.stock;confirm=0;
     if(!current())sel=p.items[0]?.id;
     if(data.drop){cancel();sel=data.drop.id;supply.scrollLeft=0;action='';}
     if(data.receipt&&data.receipt.won&&!mode)floor=Math.min(G.waves.length,floor+1);
     paint(op==='wear'?index:null);
     if(data.drop)supply.querySelector('.chosen')?.focus({preventScroll:true});
     if(op==='harbor'){
        const {score,dust,tick,depth,first}=data.receipt;
        cancel();
        const summary='<div class="tally">'+[['用时',(tick/60).toFixed(1)+'s'],['最高连击',score.best],
          ['装备伤害',score.gear],['极限闪避',score.perfect],['破甲',score.breaks],['晶砂','+'+dust]]
          .map(([label,value])=>'<span>'+label+'<b>'+value+'</b></span>').join('')+'</div>';
        choose(summary,'遗港 '+code(depth)+(first?' 阶首通':' 阶通关'));
        return;
      }
     if(data.receipt){play(data.receipt);return;}
     if(data.forge){await forge.settle(data.forge);return;}
     if(op==='supply'&&forge.visible){forge.render();mechanical('lock');return;}
     if(data.message)notify(data.message);
     mechanical(op==='store'?'release':'lock');
   }catch(e){if(token===version){notify('试炼存档写入失败，请检查数据目录',true);if(op==='harbor')port?.failed();}}
   finally{if(token===version)busy=false;}
 }
 function select(n){
    if(n!==sel)confirm=0;
    sel=n;action='';rotation=current()?.r||0;
    for(const btn of el.querySelectorAll('[data-item]')){
      btn.classList.toggle('chosen',+btn.dataset.item===n);
      btn.setAttribute('aria-pressed',String(+btn.dataset.item===n));
    }
    if(brawl)highlightLinks(current());
    inspect();
    if(!brawl&&current()&&!equippedItem(current())){
     const outfit=G.outfit(p).slice();outfit[current().t]=sel;statsFor({...p,outfit});
    }else statsFor();
 }
 function rotate(){
   const i=current();if(!i)return;

   if(drag){
     drag.r=(drag.r+1)%4;rotation=drag.r;
     [drag.ox,drag.oy]=[drag.h-1-drag.oy,drag.ox];moveDrag(drag.x,drag.y);return;
   }
   rotation=(i.r+1)%4;
   if(!placed(i)){commit('spin');return;}
   const [w,h]=box({...i,r:rotation});
   const test={...i,r:rotation,x:Math.min(i.x,W-w),y:Math.min(i.y,H-h)};
   if(G.fits(p,test))commit('place',sel,test);
   else notify(touch.matches?'旋转会碰到其他装备，请先移到空位':'旋转会碰到其他装备，拖动时按 R 试试',true);
 }
 function endDrag(){
   if(!drag)return;
   drag.ghost?.remove();drag.target.classList.remove('moving');drag=null;
   board.querySelectorAll('.hint').forEach(n=>n.classList.remove('hint','bad'));
   supply.classList.remove('ready');
   delete $('gridNote').dataset.fit;
   $('gridNote').textContent=note();
   if(active()&&p){statsFor();if(brawl)highlightLinks(current());}
 }
 const inside=(b,x,y)=>x>=b.left&&x<b.right&&y>=b.top&&y<b.bottom;
 function moveDrag(x,y){
   const g=drag;
   if(!g)return;
   if(!g.ghost&&Math.hypot(x-g.x,y-g.y)<5)return;
   g.x=x;g.y=y;
   if(!g.ghost){
     g.ghost=document.createElement('div');g.ghost.className='tryGhost';g.ghost.setAttribute('aria-hidden','true');el.append(g.ghost);
     g.target.classList.add('moving');mechanical('release');
   }
   const b=board.getBoundingClientRect(),u=b.width/W;
   const item={...current(),r:g.r,x:Math.floor((x-b.left)/u)-g.ox,y:Math.floor((y-b.top)/u)-g.oy};
   const [w,h]=box(item);g.h=h;
   const store=inside(supply.getBoundingClientRect(),x,y);
   g.valid=inside(b,x,y)&&G.fits(p,item);
   g.store=store&&placed(current());
   g.dest=item;
   supply.classList.toggle('ready',g.store);
   if(g.lastR!==item.r){
     g.ghost.innerHTML=tile({...item,x:0,y:0});
     g.ghost.firstElementChild.style.cssText=style(item)+';left:0;top:0;width:100%;height:100%;';
     g.ghost.firstElementChild.tabIndex=-1;g.lastR=item.r;
     g.ghost.style.width=w*u+'px';g.ghost.style.height=h*u+'px';
   }
   g.ghost.style.transform=`translate3d(${x-(g.ox+.5)*u}px,${y-(g.oy+.5)*u}px,0)`;
   const squares=board.querySelectorAll('.square');
   const key=[item.x,item.y,item.r,g.store,g.valid].join(':');
   if(key===g.lastKey)return;
   g.lastKey=key;
   highlightLinks(g.valid?item:null);
   $('gridNote').dataset.fit=g.valid||g.store?'ok':'bad';
   squares.forEach(n=>n.classList.remove('hint','bad'));
   for(const [a,b] of coords(item)){
     if(a<0||a>=W||b<0||b>=H)continue;
     squares[a+b*W].classList.add('hint');
     squares[a+b*W].classList.toggle('bad',!g.valid);
   }
   $('gridNote').textContent=g.valid?'松手放置':g.store?'松手卸下':touch.matches?'请移入空位':'移入空位　·　R 旋转';
   statsFor(g.valid||g.store?{...p,items:p.items.map(t=>t.id!==sel?t:g.store?{...t,x:-1,y:-1}:item)}:null);
 }
 el.addEventListener('pointerdown',e=>{
   const elmt=e.target.closest('[data-item]');
   if(!brawl||!elmt||busy||drag||!p||e.button!==0||!e.isPrimary)return;
   select(+elmt.dataset.item);
   const item=current(),cell=e.target.closest('[data-cell]')?.dataset.cell;
   const [ox,oy]=cell?cell.split(',').map(Number):shape(item)[0];
   drag={pid:e.pointerId,x:e.clientX,y:e.clientY,ox,oy,r:item.r,h:box(item)[1],target:elmt};
   elmt.setPointerCapture(e.pointerId);
 });
 el.addEventListener('pointermove',e=>{if(drag?.pid===e.pointerId)moveDrag(e.clientX,e.clientY);});
 el.addEventListener('pointerup',e=>{
   if(!drag||drag.pid!==e.pointerId)return;
   if(drag.ghost)moveDrag(e.clientX,e.clientY);
   const {valid,store,dest}=drag;
   endDrag();
   if(valid)commit('place',sel,dest);
   else if(store)commit('store');
 });
 for(const kind of ['pointercancel','lostpointercapture'])el.addEventListener(kind,e=>{if(drag?.pid===e.pointerId)endDrag();});
 window.addEventListener('blur',endDrag);
 window.addEventListener('resize',()=>{endDrag();if(active()&&p)grid();});
 window.addEventListener('keydown',e=>{
   if(port||el.closest('.app').inert||!active()||e.altKey||e.ctrlKey||e.metaKey||busy||!p)return;
   if(e.key==='Escape'&&forge.visible){e.preventDefault();e.stopImmediatePropagation();leaveForge();return;}
   if(e.key==='Escape'&&(drag||ending)){
     e.preventDefault();e.stopImmediatePropagation();if(drag)endDrag();else restore();return;
   }
   if(brawl&&e.key.toLowerCase()==='r'&&arena.hidden){e.preventDefault();rotate();}
 },true);
 el.addEventListener('click',e=>{
   if(busy||!p||drag)return;
   const btn=e.target.closest('button');if(!btn)return;
   const {do:op,v,space,item}=btn.dataset;
   if(item){if(!brawl||e.detail===0)select(+item);return;}
   const i=current();
   if(space!=null&&i){
      const [x,y]=shape(i)[0];
      const dest={...i,x:+space%W-x,y:Math.floor(+space/W)-y};
      if(G.fits(p,dest))commit('place',sel,dest);else notify('放不下，试试旋转或换一个格子',true);
      return;
   }
   if(op!=='break')confirm=0;
   switch(op){
    case 'fresh':startBrawl();break;
    case 'exitBrawl':brawl=false;guest='';sel=1;sync(true);break;
    case 'wear':case 'remove':commit(op);break;
    case 'train':action='train';inspect();
     if(el.clientWidth<=650)$('tryInfo').scrollIntoView({block:'center'});break;
    case 'back':action='';inspect();break;
    case 'garden':case 'shelf':d.openPage(op);break;
    case 'feed':commit('train',+v);break;
    case 'mode':mode=+v;paint();break;
    case 'prev':floor--;bar();break;
    case 'next':floor++;bar();break;
    case 'rotate':rotate();break;
    case 'equip':{
      const fit=G.firstFit(p,i);
      if(!fit)notify('没有合适的空位，请先卸下其他装备',true);
      else commit('place',sel,fit);
      break;
    }
    case 'break':if(confirm!==sel){confirm=sel;inspect();}else commit('break');break;
    case 'store':case 'supply':commit(op);break;
    case 'up':case 'moreForge':$('toast').classList.remove('visible');model.pause(true);forge.open();break;
    case 'ignite':case 'fill':case 'fuel':forge.click(op,+v);break;
    case 'leaveForge':leaveForge();break;
    case 'harbor':enterPort();break;
    case 'fight':action='';commit('fight',sel,{mode,floor});break;
    case 'left':case 'right':supply.scrollBy({left:(op==='left'?-1:1)*supply.clientWidth*.8,behavior:motion.matches?'instant':'smooth'});break;
    case 'take':commit('take',+v);break;
    case 'skip':restore();break;
    case 'dismiss':cancel();$('tryBar').querySelector('.launch').focus({preventScroll:true});break;
   }
 });
 function leaveForge(){
   cancel();
   ($('tryInfo').querySelector('[data-do=up]')||$('tryBar').querySelector('.launch'))?.focus({preventScroll:true});
 }
 function choose(summary='',title='选择战利品'){
    model.pause(true);
    arena.hidden=false;el.firstElementChild.inert=true;
    const choices=p.offers.map((base,n)=>{
      const i={plus:0,...base,r:0};
      return '<button class="prize" data-do="take" data-v="'+n+'" style="'+style(i)+'">'+
        '<span>'+grades[i.q]+(brawl?'　'+shape(i).length+' 格':'')+'</span><div class="prizeArt">'+frame+relic(i,i.t===0?-42:0)+'</div>'+
        '<b>'+name(i)+(brawl?'':' +'+i.plus)+'</b><span>'+quantity(i)+'</span><span>'+stats[i.m]+' +'+fmt(affix(i),i.m)+'</span>'+
        '<strong>'+(brawl?'本局选取':'收入仓库')+'</strong></button>';
    }).join('');
    arena.innerHTML='<div class="settle loot"><small>'+(brawl?'背包乱斗':'深潮远征')+'　/　LOOT</small><h2>'+title+'</h2>'+summary+
      '<div class="prizes">'+choices+'</div><small>'+(brawl?'仅本局有效。选取后放入格子，迎接下一轮。':'选一件入库。左侧跟随历史最高强化，中间跟随出战前选中的装备。')+'</small></div>';
    arena.querySelector('button').focus({preventScroll:true});
 }
 function play(r){
   cancel();stopped=false;$('toast').classList.remove('visible');
   arena.hidden=false;el.firstElementChild.inert=true;
   const slots=p.items.filter(equippedItem).map(i=>'<div class="trigger" data-kind="'+i.t+'" title="'+name(i)+'" style="'+style(i)+'">'+
      relic(i,i.t===0?-42:0)+'<i></i><span class="triggerLight"></span><small>'+gear[i.t][0]+'</small></div>').join('');
   const dummy=r.mode===2,round=brawl?'背包乱斗　第 '+(p.round+1)+' 轮':r.mode===0?'第 '+code(r.floor)+' 层':modes[r.mode];
   arena.innerHTML=`<div class="fightStage">
    <div class="fightTop"><span>${round}</span><strong id="fightTime"></strong>${act('skip','跳过演出　›')}</div>
    <div class="life"><div><b id="heroName"></b><strong id="health"></strong><i aria-hidden="true"><s class="damageTrail"></s><s id="hp"></s></i></div>
      <em>VS</em><div><b id="foeName"></b><strong id="remaining"></strong><i aria-hidden="true"><s class="damageTrail"></s><s id="life"></s></i></div></div>
    <div class="duel"><div class="duelOrbit" aria-hidden="true">${frame}</div>
      <div class="battler" id="fighter">${frame}<img alt=""/><span class="hitFlash"></span></div>
      <div class="battler" id="foe">${frame}<div></div><span class="hitFlash"></span></div></div>
    <div class="triggers">${slots}</div>
    <div class="damage"><small>总伤害</small> <b id="dealt">0</b>　<span id="combo">0 HIT</span></div></div>`;
   $('heroName').textContent=$('tryName').textContent;
   if(face)$('fighter').querySelector('img').src=face;
   model.stage($('fighter'));
   const skip=arena.querySelector('button');
   skip.focus({preventScroll:true});
   const duration=motion.matches?0:Math.min(11800,Math.max(2700,r.duration*43));
   const start=performance.now()+430;
   const tracks=model.cues(r.log,duration/r.duration);
   let cue=0,finalPose=false;
   let at=0,max=0,hits=0,last=-1,previous=0;
   const triggers=[...arena.querySelectorAll('.trigger')];
   const effects=[26,0,0,30,18,0,0,36];
   const duel=arena.querySelector('.duel'),self=$('fighter'),foe=$('foe');
   function gauge(bar){
     let previous=-1;
     return (fraction,reset)=>{
       if(!reset&&previous===fraction)return;
       previous=fraction;
       bar.parentNode.classList.toggle('refill',reset);
       bar.style.transform=bar.previousElementSibling.style.transform='scaleX('+Math.max(0,Math.min(1,fraction))+')';
     };
   }
   const healthGauge=gauge($('hp')),foeGauge=gauge($('life'));
   // One impulse per surface, even for overlapping hits in a compressed replay.
   const impulses=new WeakMap();
   function kick(node,frames,duration){
     impulses.get(node)?.cancel();
     impulses.set(node,node.animate(frames,{duration,easing:'cubic-bezier(.2,.63,.35,1)'}));
   }
   function pulse(e){
      const kind=e.restore?3:e.taken?1:({'斩击':0,'连弩':4,'反伤':5,'落雷':7})[e.kind];
      for(const slot of triggers){
        const t=+slot.dataset.kind;
        if(t!==kind&&!(e.critical&&(t===2||t===6)))continue;
        kick(slot,[{transform:'none'},{transform:'translateY(-7px) scale(1.13)',offset:.26},
         {transform:'translateY(1px) scale(.98)',offset:.7},{transform:'none'}],335);
        kick(slot.querySelector('.triggerLight'),[{opacity:1,transform:'scale(.9)'},
          {opacity:.75,transform:'scale(1.12)',offset:.26},{opacity:0,transform:'scale(1.28)'}],385);
      }
   }
   function fly(elm,label,cls,dir){
     const n=document.createElement('b');
     n.textContent=label;n.className='damagePop '+cls;
     elm.append(n);
     n.style.left=32+(at%4)*10+'%';
     const crit=cls==='critical';
     const fx=n.animate([{opacity:0,transform:'translate(-50%,14px) scale(.48)'},
       {opacity:1,transform:'translate(-50%,-6px) scale('+(crit?1.34:1.1)+')',offset:.19},
       {opacity:1,transform:'translate(-50%,-13px) scale(.96)',offset:.36},
       {opacity:1,transform:'translate(-50%,-25px) scale(1)',offset:.56},
       {opacity:0,transform:'translate('+(dir*13-50)+'%,-75px) scale(.88)'}],{duration:crit?790:640,easing:'ease-out'});
     fx.onfinish=()=>n.remove();
   }
   function event(e){
     if(e.name){
       max=e.max;$('foeName').textContent=(mode===1?'第 '+e.wave+' 波　':'')+e.name;
       const body=$('foe').querySelector('div');
       body.innerHTML=sentinel(mode===0?r.floor:dummy?3:e.wave);
     }
     $('health').textContent=e.hp+' / '+r.max;
     $('remaining').textContent=dummy?'∞':e.life+' / '+max;
     healthGauge(e.hp/r.max,!!e.restore);foeGauge(e.life/max,!!e.name);
     if(e.name)return;
     const player=!!e.dealt,dir=player?1:-1;
     const target=player?foe:self,from=player?self:foe;
     if(player){$('dealt').textContent=e.total;$('combo').textContent=++hits+' HIT';}
     fly(target,e.restore?'+'+e.restore:(e.critical?'暴击 ':e.kind||'')+(e.taken||e.dealt),e.restore?'heal':e.critical?'critical':e.taken?'hurt':'',dir);
     pulse(e);
     if(e.restore)return;
     if(e.time-previous>1)mechanical(player?'guide':'release');previous=e.time;
     const strong=e.critical||e.heavy,dist=dir*(strong?22:15);
     kick(from,[{transform:'none'},{transform:`translate(${dist}%,-2%) rotate(${dir*5}deg)`,offset:.29},
       {transform:`translateX(${-dir*1.8}%)`,offset:.74},{transform:'none'}],275);
     kick(target,[{transform:'none'},{transform:`translate(${dist*.41}%,-1%) rotate(${dir*4}deg)`,offset:.24},
       {transform:`translateX(${-dir*1.5}%)`,offset:.63},{transform:'none'}],245);
     kick(target.querySelector('.hitFlash'),[{opacity:strong ? .94 : .6,transform:'scale(.68)'},{opacity:0,transform:'scale(1.12)'}],205);
     const bump=dir*(strong?4:1.75);
     kick(duel,[{transform:`translate(${bump}px,-1px)`},{transform:`translate(${-bump*.7}px,1px)`},
       {transform:`translateX(${bump*.35}px)`},{transform:'none'}],strong?170:110);
     if(e.critical){
       const wave=document.createElement('i');wave.className='criticalWave';target.append(wave);
       wave.animate([{transform:'scale(.28)',opacity:1},{transform:'scale(.92)',opacity:.88,offset:.35},
         {transform:'scale(1.38)',opacity:0}],{duration:425,easing:'ease-out'}).onfinish=()=>wave.remove();
     }
     if(e.critical||e.kind==='落雷'||e.kind==='斩击'){
       const color=e.kind==='落雷'?'#97eaff':'#ffdc8d';
       for(let n=0;n<9;n++){
         const theta=(n*2.4+.19*at),length=46+53*Math.sin(n+1)**2;
         const spark=document.createElement('i');spark.className='impactSpark';
         spark.style.color=color;
         target.append(spark);
         const dx=(length*Math.cos(theta)).toFixed(1),dy=(length*Math.sin(theta)).toFixed(1);
         spark.animate([{opacity:0,transform:`rotate(${theta}rad) scaleX(.2)`},{opacity:1,offset:.22},
           {opacity:0,transform:`translate(${dx}px,${dy}px) rotate(${theta}rad) scale(.3,.5)`}],{duration:305+n*17,easing:'ease-out'}).onfinish=()=>spark.remove();
       }
     }
     const slash=document.createElement('i');slash.className='slash';
     target.append(slash);
     const cut='rotate('+(dir*(at%2?-31:27))+'deg) ';
     slash.animate([{transform:cut+'scale(.05,1)',opacity:1},{transform:cut+'scale(1,1.25)',opacity:1,offset:.41},
       {transform:cut+'scale(1.13,.04)',opacity:0}],{duration:244}).onfinish=()=>slash.remove();
   }
   ending=()=>{
     cancelAnimationFrame(anim);ending=null;
     model.stage(null);model.pause(true);
     const title=brawl?(r.won?p.ended?'五轮全胜':'本轮胜利':'挑战结束'):dummy?(r.total>r.last?'刷新纪录':'试刀完成'):mode===1?'守住 '+r.kills+' 波':r.won?(r.floor===G.waves.length?'深潮通关':'试炼胜利'):'试炼失利';
     const detail=brawl?(p.ended?'共通过 '+(p.round+(r.won?1:0))+' 轮　·　本局装备将在重开时清空':'下一轮可重新布置背包'):dummy?'每秒伤害 '+(r.total/20).toFixed(1)+'　·　原纪录 '+r.last:
        mode===1?'最佳 '+p.best+' 波　·　晶砂 +'+r.dust:r.won?'第 '+r.floor+' 层　·　晶砂 +'+r.dust:'尝试补充防御、凑齐套装或强化装备';
     const summary=`
       <div class="tally battleTally"><div>伤害<b>${r.total}</b></div><div>承伤<b>${r.damageIn}</b></div>
        <div>治疗<b>${r.healing}</b></div><div>连击<b>${r.hits}</b></div></div>
       <p>${detail}</p>`;
     if(p.offers)choose(summary,title);
     else arena.innerHTML='<div class="settle"><small>'+round+'　 /　 BATTLE RECORD</small><h2>'+title+'</h2>'+summary+(brawl?act('fresh','再来一局','launch')+act('exitBrawl','返回远征','full'):act('dismiss','返回装备','launch'))+'</div>';
     mechanical(r.won?'lock':'close');arena.querySelector('button').focus({preventScroll:true});
   };
   function step(now){
      if(stopped)return;
      while(cue<tracks.length&&tracks[cue].t<=now-start){
        const track=tracks[cue++];model.play(track.k,start+track.t,track.rate);
      }
      if(!finalPose&&now>start+duration+140){
        finalPose=true;model.play(r.hp>0&&r.won?5:4,now,2.3);
      }
      const tick=Math.max(0,Math.min(r.duration,Math.floor((now-start)/duration*r.duration)));
      if(last!==tick){
        for(const cell of triggers){
          const interval=effects[+cell.dataset.kind];
          if(interval)cell.querySelector('i').style.transform='scaleX('+((tick%interval)/interval)+')';
        }
        $('fightTime').textContent=(tick/10).toFixed(1)+' s';last=tick;
        while(at<r.log.length&&r.log[at].time<=tick)event(r.log[at++]);
      }
      if(now>start+duration+1510)restore();else anim=requestAnimationFrame(step);
   }
   if(!duration)restore();else anim=requestAnimationFrame(step);
 }
 window.addEventListener('pet-page',()=>{if(!active())p=null;sync();});
 window.addEventListener('pet-snapshot',()=>{if(active())sync();});
 api.onGardenChange?.(()=>{if(!brawl&&active()&&!busy&&arena.hidden)sync(true);});
 function startGuest(id){
   requestedPort=false;
   guest=d.snapshot.characters.some(c=>c.id===id)?id:myId(d);
   if(active())startBrawl();else{requested=true;d.openPage('trial');}
 }
 function harbor(){
   if(brawl){notify('请先退出本局乱斗，再带远征装备出战');return;}
   requestedPort=true;
   if(active()&&p)enterPort();else if(!active())d.openPage('trial');
 }
 return {brawl:startGuest,harbor,refreshPatrol:()=>{if(active()&&!brawl)sync(true);},back:()=>port?.back()};
}
