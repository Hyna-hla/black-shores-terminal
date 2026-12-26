'use strict';
// Tidal Lines and Letterforms. The selectors and SVG identifiers stay inside this view.
// All portraits, names, greetings and confirmation results come from the running terminal.
window.TideStudio=(()=>{
 const views=window.TideViews;
 function open(id){
   const items=views.roster();if(!items.length)return;
   const screen=views.show('tsSwitch','换人 · 潮线与字间');if(!screen)return;
   const current=window.__BS_CONTROL__.getSnapshot().current.character;
   const primary=items.findIndex(c=>c.id===current),idx=Math.max(0,items.findIndex(c=>c.id===(id||current)));
   const cast=items.map(c=>({entry:c,n:c.name||c.id,en:c.nameEn||c.id,text:c.greet||c.gameName||''}));
   const host=document.createElement('div'),root=host.attachShadow({mode:'open'});
   const esc=s=>{const node=document.createElement('span');node.textContent=s;return node.innerHTML.replaceAll('"','&quot;')};
   root.innerHTML="<style>*{box-sizing:border-box}:host{display:block;margin:0;width:100%;height:100%;overflow:hidden;overscroll-behavior:none}\n:host{--grotesk:\"Noto Sans SC\",\"Microsoft YaHei\",sans-serif;--serif:\"Noto Serif SC\",\"SimSun\",serif;--roman:\"Times New Roman\",Georgia,serif;--num:Bahnschrift,\"Segoe UI\",Arial,sans-serif;--bg:#f4f7fd;--fg:#10204d;--accent:#325bfc;--on:#fefdff;--wash:#e8f0ff}\n:host{background:var(--bg);color:var(--fg);font-family:var(--grotesk);-webkit-font-smoothing:antialiased;user-select:none}\n:host(.dark){--bg:#141529;--fg:#faf6df;--accent:#dafa53;--on:#17172c;--wash:#2b2a47}\nbutton{font:inherit;border:0;padding:0;color:inherit;cursor:pointer;background:none;-webkit-tap-highlight-color:transparent}\nbutton:focus-visible{outline:3px dashed var(--accent);outline-offset:6px}button:disabled{cursor:default}button svg{display:block}\n#space{position:fixed;inset:0;overflow:hidden;isolation:isolate}\n#work{width:1440px;height:900px;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(var(--scale,1));container-type:inline-size}\n.scene,.plane{position:absolute;inset:0}.scene{cursor:grab;touch-action:none}.scene.hold{cursor:grabbing}.scene.hold *{cursor:grabbing!important}.scene .plane{pointer-events:none}\n.sheet{position:absolute;inset:0;overflow:visible;pointer-events:none}.front{z-index:3}\n.wind #ink,.wind #super,.type #tide,.type #front{display:none}\n.airy{inset:-38% -56%;background:radial-gradient(ellipse 23% 38% at 68% 53%,#c6ddfc96,transparent),radial-gradient(ellipse 28% 56% at 58% 58%,#d6e7f8b5,transparent),radial-gradient(ellipse 28% 39% at 35% 39%,#fffcf4 13%,#fffef98a 55%,transparent),radial-gradient(ellipse 22% 34% at 31% 65%,#ffdac840,transparent),linear-gradient(150deg,#c0d8f8,#f6fbff 44%,#e8f6ff 70%,#eaeaf8)}\n.inkpaper{inset:-38% -56%;background:radial-gradient(ellipse 31% 35% at 50% 51%,#353086 3%,#202059 46%,#151731a6 77%,transparent),#10132a}\n#paper{inset:-20% -40%;mix-blend-mode:multiply;z-index:4;opacity:.052}.type #paper{mix-blend-mode:screen;opacity:.063}\nheader,footer{position:absolute;display:flex;align-items:center;justify-content:space-between;left:72px;right:72px;z-index:6}\nheader{top:34px;height:51px}footer{bottom:34px;height:64px}\n.brand,.grid,nav,.help,.arrows,.idx,#choose,.edition{display:flex;align-items:center}\n.brand{gap:15px;margin-right:auto;font-size:16px;font-weight:580;letter-spacing:1px}\n.brand svg{width:47px;height:41px;overflow:visible}\n.brand i{height:21px;width:1px;background:currentColor;opacity:.34;margin:0 7px}\n.brand>span{font-size:15px;letter-spacing:.12em;font-weight:540;opacity:.74}\n.ident{font-size:19.5px;font-weight:840;letter-spacing:.04em;line-height:1}\n.ident small{font:600 9.6px var(--num);letter-spacing:2.1px;margin-top:4px;display:block}\nnav{gap:32px}\nnav button{padding:8px 1px 9px;font-size:18px;font-weight:540;position:relative;letter-spacing:.12em;line-height:1}\nnav button i{font:500 13px var(--num);margin-right:9px;vertical-align:5px;letter-spacing:1px}\nnav button[aria-pressed=true]{font-weight:820}\nnav button[aria-pressed=true]:after{content:\"\";position:absolute;bottom:-6px;background:var(--accent);height:3px;left:0;right:2px;transform:skewX(-30deg)}\n.expand{width:42px;height:44px;margin-left:44px;display:grid;place-items:center;margin-right:-6px}\n.expand svg{width:24px}.expand svg,.help svg,.arrows svg,#choose svg{stroke:currentColor;fill:none;stroke-width:1.9}\nbutton:not(:disabled):hover{color:var(--accent)}\n.grid{gap:14px;font-size:18px;font-weight:630;letter-spacing:.07em;height:50px}\n.grid svg{width:23px}.grid sup{font:500 14px var(--num);margin:-9px 0 0 -9px;color:var(--accent);letter-spacing:.02em}\n.help{gap:12px;font-size:15px;letter-spacing:.12em;opacity:.62;position:absolute;left:238px;white-space:nowrap;font-weight:520}\n.help svg{width:24px;stroke-width:1.6}\n.arrows{margin-left:auto;gap:19px}.arrows button{padding:17px 7px}.arrows svg{width:42px}\n.idx{font:500 16px var(--num);letter-spacing:.06em;gap:13px;font-variant-numeric:tabular-nums}\n.idx strong{font-size:23px}.idx b{font-size:16px;transform:skewX(-10deg);font-weight:350;opacity:.55}\n#choose{min-width:192px;justify-content:center;gap:22px;margin-left:56px;background:var(--fg);color:var(--bg);height:56px;padding:0 24px 0 28px;font-size:18px;font-weight:560;letter-spacing:.18em;clip-path:polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%)}\n#choose:disabled{background:var(--fg);color:var(--bg)}#choose:not(:disabled){background:var(--accent);color:var(--on)}#choose:not(:disabled):hover{background:var(--fg);color:var(--bg)}\n#choose svg{width:25px;stroke-width:2.3}\n#announcement{position:absolute;bottom:131px;left:50%;transform:translateX(-50%);background:var(--fg);color:var(--bg);padding:12px 23px;font-weight:600;font-size:16px;letter-spacing:.08em;opacity:0;pointer-events:none;z-index:7}\n/* 前景只放原包角色。背景线、纸纹、标题、提示和所有装饰始终在其下。 */\n#cast{z-index:20;isolation:isolate}\n.pet{position:absolute;top:0;left:0;width:500px;height:500px;transform-origin:0 0;pointer-events:auto;cursor:pointer;will-change:transform}\n.pet img{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;-webkit-user-drag:none}\n.pet:before{content:\"\";position:absolute;inset:16% 16% 4% 6%;background:radial-gradient(closest-side,#1138af35,transparent);filter:blur(12px);transform:translateY(11%)}\n.pet.active{cursor:grab}.pet:not(.active):hover img{translate:0 -5%}\n.pet img{transition:translate .22s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(1px 1px 0 #ffffff80) drop-shadow(0 13px 13px #05245825)}.hold .pet img{translate:0 0}\n#nameplate{position:absolute;left:94px;top:218px;transform:rotate(-6.5deg);transform-origin:180px 160px;color:#0d2356}\n.edition{height:26px;margin:0 0 6px 19px;gap:13px;font:italic 23px var(--roman)}\n.edition i{width:99px;height:1px;background:currentColor}.edition .tagn{font:580 14px var(--grotesk);letter-spacing:.33em}\n.edition b{font:500 22px var(--roman);color:var(--accent)}\nh1{display:block;font:780 153px/1.15 var(--serif);margin:0;letter-spacing:-.08em;transform-origin:0 70%;transform:skewX(-9deg);white-space:nowrap}\n#hand{font:italic 60px/.91 var(--roman);color:var(--accent);letter-spacing:-.072em;white-space:nowrap;position:absolute;top:175px;left:92px;transform-origin:left;transform:rotate(-3deg) skewX(-7deg)}\n.motto{font-size:19px;font-weight:510;letter-spacing:.15em;position:absolute;left:8px;top:280px;white-space:nowrap}\n#dialog{border:0;outline:none;padding:0;max-width:min(96vw,1020px);max-height:88vh;background:var(--bg);color:var(--fg);box-shadow:0 22px 120px #0d1d4c33}\n#dialog::backdrop{background:var(--bg)}\n.catalog{padding:24px 32px 32px}.heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;background:var(--bg)}\nh2{font-size:22px;letter-spacing:.06em;margin:0}h2 sup{font:600 12px var(--num);color:var(--accent)}\n#close{font-size:30px;width:44px;height:40px;line-height:38px}\n.catalog section{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}\n.catalog section button{padding:7px 6px 12px;font-size:14px;font-weight:530;white-space:nowrap}.catalog img{width:min(78%,98px);display:block;margin:auto auto 5px;pointer-events:none}\n.catalog section button:hover,.catalog section button[aria-current=true]{background:var(--wash);color:var(--accent)}.catalog section button[aria-current=true]{box-shadow:inset 0 -3px var(--accent)}\n@media(max-width:850px){.catalog section{grid-template-columns:repeat(5,1fr)}.catalog{padding:14px}.catalog section button{font-size:13px}}\n@media(max-width:575px){.catalog section{grid-template-columns:repeat(4,1fr)}.catalog section button{font-size:12px}}\n@media(max-width:381px){.catalog section{grid-template-columns:repeat(3,1fr)}}\n@media(prefers-reduced-motion:reduce){*{transition:none!important}}\n\n#nameplate{top:205px;left:103px}\n.motto{top:274px;left:26px}\n#hand{-webkit-text-stroke:2.75px #fdfeffce;paint-order:stroke fill}\n.letterlay{white-space:nowrap}\n.bigchar{position:absolute;text-align:center;line-height:1;font-family:var(--serif);font-weight:900;color:#faf3dc;transform-origin:50% 50%;font-synthesis:weight}\n.bigchar b{font:inherit;display:block;position:relative}\n.bigchar:before{content:attr(data-label);position:absolute;inset:0;display:block;transform:translate(9px,10px);color:transparent;-webkit-text-stroke:1.1px #c4bfe592}\n\n#super .song{position:absolute;left:224px;top:583px;color:var(--accent);font:italic 118px/.9 var(--roman);letter-spacing:-.075em;white-space:nowrap;transform-origin:20% 76%;transform:rotate(-9deg) skewX(-8deg);text-shadow:0 4px 0 #15163a}\n#super .song em{font:inherit}\n#super .spine{position:absolute;right:67px;top:467px;writing-mode:vertical-rl;letter-spacing:.25em;font:540 18px var(--serif);letter-spacing:.25em}\n#super .deco{position:absolute;left:80px;top:145px;display:flex;align-items:flex-end;gap:14px;transform:rotate(-7deg)}\n.deco span{font:italic 26px var(--roman);letter-spacing:-.04em;color:var(--accent)}\n.deco b{font:580 13px var(--num);letter-spacing:.22em;line-height:1.5}\n.type .pet img{filter:drop-shadow(2px 4px #121330) drop-shadow(0px 14px 13px #06001766)}\n.type .pet:before{display:none}\n#super .spine i{font:italic 22px/1 var(--roman);letter-spacing:0;margin-bottom:16px;color:var(--accent)}\nh1{line-height:173px}\n#super .song{left:240px;top:607px;-webkit-text-stroke:3px #181838;paint-order:stroke fill}\n#super .spine{top:405px;right:63px;letter-spacing:.21em;font-size:17px}\n#calm{width:40px;height:44px;display:grid;place-items:center;margin-left:39px}\n#calm svg{width:27px;fill:none;stroke:currentColor;stroke-width:2.2}\n#calm .slash{opacity:0}#calm[aria-pressed=true] .slash{opacity:1}\n.expand{margin-left:14px}\n.scene.hold .pet{pointer-events:none}\n#paper{opacity:.039}.type #paper{opacity:.055}\n#front svg text,#back svg text{pointer-events:none}\n\n.scene:before{content:\"\";position:absolute;inset:0 -32%}\n#super .spine{white-space:nowrap}\n#space.covered{visibility:hidden}\n#super .song{left:232px;top:616px}\n.motto{font-size:17.5px}\n\n#exit{margin-left:18px;display:grid;place-items:center;cursor:pointer;width:45px;height:45px;border:1px solid currentColor;border-radius:50%}#exit svg{stroke:currentColor;width:24px;stroke-width:2;fill:none}.catalog{overflow:auto;max-height:86vh}.catalog section button{overflow:hidden;text-overflow:ellipsis}.catalog img{aspect-ratio:1;object-fit:contain}.heading{position:sticky;top:0;z-index:9;background:var(--bg);padding-block:5px}.pet[hidden]{display:none}#choose[aria-busy=true]{opacity:.72}.motto{max-width:478px;overflow:hidden;text-overflow:ellipsis}.spine{max-height:350px;overflow:hidden;text-overflow:ellipsis}#choose{white-space:nowrap}.ident{white-space:nowrap}</style>\n<main id=\"space\">\n  <div id=\"work\" class=\"wind\">\n    <div class=\"scene\" id=\"scenery\">\n    <div id=\"tide\" class=\"plane\">\n      <div class=\"plane airy\"></div>\n      <div id=\"back\" class=\"plane\"></div>\n      <div id=\"nameplate\">\n        <div class=\"edition\"><span id=\"edname\">N° 01</span><i></i><span class=\"tagn\">黑海岸</span><b>✦</b></div>\n        <h1></h1><div id=\"hand\"></div>\n        <div class=\"motto\"><span id=\"hello\"></span></div>\n      </div>\n    </div>\n    <div id=\"ink\" class=\"plane\">\n      <div class=\"plane inkpaper\"></div>\n      <div id=\"inkbase\" class=\"plane\"></div><div class=\"plane letterlay\" id=\"rear\"></div>\n    </div>\n\n    <div class=\"plane front\" id=\"front\"></div>\n\n    <div class=\"plane front\" id=\"super\"></div>\n    <div id=\"paper\" class=\"plane front\"></div>\n    <div id=\"cast\" class=\"plane\" aria-label=\"角色前景\"></div>\n    </div>\n    <header>\n    <div class=\"brand\"><svg viewBox=\"0 0 60 48\" aria-hidden=\"true\">\n    <path fill=\"currentColor\" d=\"M3 33Q12 27 18 14L21 23Q29 19 37 3L39 15Q47 11 56 7L45 27Q36 25 24 32Q13 39 3 33Z M0 37Q10 41 25 34Q41 26 53 32Q40 31 31 37Q13 49 0 37Z\"/>\n    <path fill=\"var(--accent)\" d=\"M7 4Q8 12 16 13Q8 14 7 22Q6 14 -2 13Q6 12 7 4Z\"/></svg>\n    <div class=\"ident\">黑海岸终端<small>BLACK SHORES</small></div><i></i><span>陪伴　 /　 换人</span></div>\n    <nav aria-label=\"切换构图\"><button data-style=\"0\"><i>01</i>潮线</button><button data-style=\"1\"><i>02</i>字间</button></nav>\n    <button id=\"calm\" aria-label=\"暂停背景流动\" title=\"暂停背景流动\"><svg viewBox=\"0 0 32 32\"><path d=\"M1 12Q7 5 15 11T31 10M1 21Q7 14 15 20T31 19\"/><path class=\"slash\" d=\"M5 3L27 29\"/></svg></button>\n    <button class=\"expand\" id=\"expand\" title=\"切换全屏\" aria-label=\"切换全屏\"><svg viewBox=\"0 0 32 32\"><path d=\"M4 12V4H12M20 4H28V12M28 20V28H20M12 28H4V20\"/></svg></button>\n    <button id=\"exit\" title=\"返回  Esc\" aria-label=\"关闭换人\"><svg viewBox=\"0 0 24 24\"><path d=\"M5 5L19 19M5 19L19 5\"/></svg></button></header>\n    <footer>\n      <button class=\"grid\" id=\"grid\" aria-haspopup=\"dialog\"><svg viewBox=\"0 0 26 26\" fill=\"currentColor\"><path d=\"M2 2H11V11H2ZM15 2H24V11H15ZM2 15H11V24H2ZM15 15H24V24H15Z\"/></svg>全部角色<sup></sup></button>\n      <div class=\"help\"><svg viewBox=\"0 0 27 27\"><path d=\"M8 7L2 13L8 19M19 7L25 13L19 19M2 13H25\"/></svg><span>拖线回弹　·　横拖角色换人</span></div>\n      <div class=\"arrows\">\n      <button id=\"prev\" aria-label=\"上一位\" title=\"上一位  ←\"><svg viewBox=\"0 0 42 22\"><path d=\"M40 11H3L15 2 M3 11L15 20\"/></svg></button>\n      <div class=\"idx\"><strong>01</strong><b>/</b><span id=\"total\"></span></div>\n      <button id=\"next\" aria-label=\"下一位\" title=\"下一位  →\"><svg viewBox=\"0 0 42 22\"><path d=\"M2 11H39L27 2 M39 11L27 20\"/></svg></button>\n      </div>\n      <button id=\"choose\" title=\"将预览中的角色设为主宠\"><span></span><svg viewBox=\"0 0 32 32\"><path d=\"M6 17L13 24L27 8\"/></svg></button>\n    </footer>\n    <div id=\"announcement\" role=\"status\" aria-live=\"polite\"></div>\n  </div>\n</main>\n<dialog id=\"dialog\"><div class=\"catalog\"><div class=\"heading\"><h2>全部角色 <sup></sup></h2><button aria-label=\"关闭全部角色\" id=\"close\">×</button></div><section></section></div></dialog>\n";
   screen.el.append(host);
const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)],N=cast.length,mod=(n,m=N)=>((n%m)+m)%m,pad=n=>String(n).padStart(2,'0'),lim=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(x,y,t)=>x+(y-x)*t;
const scene=$('.scene'),art=$('#work'),dialog=$('#dialog'),reduce={get matches(){return views.reduced()}};
 let artStarted=false,busy=false;for(const el of $$('.grid sup, .heading sup,#total'))el.textContent=N;
const svg=code=>'<svg class="sheet" aria-hidden="true" viewBox="0 0 1440 900" width="1440" height="900" xmlns="http://www.w3.org/2000/svg">'+code+'</svg>';
const grad=(id,colors,a='')=>'<linearGradient id="'+id+'" '+a+'>'+colors.map((s,i)=>'<stop offset="'+(s[0])+'%" stop-color="'+s[1]+'" stop-opacity="'+(s[2]??1)+'"/>').join('')+'</linearGradient>';
const draw=(d,f,stroke='none',w=0,more='')=>'<path d="'+d+'" fill="'+f+'" stroke="'+stroke+'" stroke-width="'+w+'" '+more+'/>';
const pen=(d,s,w=1,more='')=>draw(d,'none',s,w,more);
const star=(x,y,r,t,col,stretch=1.28)=>'<g transform="translate('+x+' '+y+') rotate('+t+') scale('+r/30+' '+r*stretch/30+')">'+draw('M0 -30 Q2 -2 30 0 Q2 2 0 30 Q-2 2 -30 0 Q-2 -2 0 -30Z',col)+'</g>';
function prism(x,y,w,t=0,alt=0){
 let a=alt?['#ff964f','#ff5d30','#ffca6d','#ffedaa']:['#6385fe','#1c45de','#b1f8fb','#eefeff'];
 return '<g transform="translate('+x+' '+y+') rotate('+t+') scale('+w/56+')"><path d="M-41-5L-4-9 3-58 9-6 41 3 4 10 -3 58 -10 6Z" fill="#13275820" transform="translate(2 6)"/>'+draw('M0-56L9-7 41 0 0 1Z',a[1])+draw('M0-56L-10-7 -41 0 0 1Z',a[2])+draw('M0 0L41 0 9 8 0 56Z',a[0])+draw('M0 0L-41 0 -9 8 0 56Z',a[1])+draw('M0-56L4-7 41 0 0 0Z',a[0])+draw('M0 0L-41 0 -7-4 0-56Z',a[3])+draw('M0 0L41 0 4 4 0 56Z',a[2])+draw('M0 0L-41 0 -4 4 0 56Z',a[0])+'</g>'
}
function paper(){
 const a=document.createElement('canvas');a.width=196;a.height=196;const c=a.getContext('2d'),t=c.createImageData(196,196);let seed=983;for(let j=0;j<t.data.length;j+=4){seed=(seed*16807)%2147483647;let v=(seed%255);t.data.set([v,v,v,255],j)}c.putImageData(t,0,0);$('#paper').style.backgroundImage='url('+a.toDataURL()+')'
}
const spread=(u,v,t)=>u.map((x,j)=>Math.round(lerp(x,v[j],t)*100)/100);
function curve(arr){return 'M'+arr.slice(0,2).join(' ')+' C'+arr.slice(2).join(' ')}
function backwards(b){let p='L'+b.slice(-2).join(' ')+' C';for(let j=b.length-4;j>=0;j-=2)p+=b[j]+' '+b[j+1]+' ';return p+'Z'}
const tape=(u,v,t=0)=>curve(spread(u,v,t)), strip=(u,v,i,j)=>tape(u,v,i)+' '+backwards(spread(u,v,j));
const over=(u,v,t,col,w,attrs='')=>pen(tape(u,v,t),col,w,attrs);
function trim(u,v,id,opacity=1){
 let c='<g opacity="'+opacity+'">'+draw(strip(u,v,0,1),'url(#'+id+')');
 c+=draw(strip(u,v,.86,1),'#0817871a')+draw(strip(u,v,.22,.36),'#ffffff10')+draw(strip(u,v,.02,.055),'#ffffff70')+draw(strip(u,v,.75,.758),'#ffffff7c');
 for(let j=0;j<11;j++){c+=over(u,v,.01+j*.093,'#fff',.5,'opacity="'+(j%3==1?.16:.28)+'"')}
 c+=over(u,v,.01,'#fff',1.6)+over(u,v,.997,'#6184fd',1)+over(u,v,.94,'#fff',1)+over(u,v,.086,'#fff',.9)+over(u,v,.14,'#fff',2.8,'stroke-dasharray="0.8 7" opacity=".73"');
 return c+'</g>'
}
function flow(id,d,txt,fill,size,sp=4,off=0){
 return '<path id="'+id+'" fill="none" d="'+d+'"/><text fill="'+fill+'" style="font:600 '+size+'px Bahnschrift,Arial;letter-spacing:'+sp+'px"><textPath href="#'+id+'" startOffset="'+off+'%">'+txt+'</textPath></text>'
}
function compose(){
 const a=[-330,312, -20,358, 154,857, 525,646],b=[-330,550, -40,584, 220,839, 525,646],
 c=[525,646, 676,543, 769,113, 1115,263, 1244,319, 1390,290, 1740,118],
 d=[525,646, 688,577, 949,464, 1115,437, 1320,404, 1460,196, 1740,138],
 e=[549,395, 647,648, 920,646, 1117,556, 1311,468, 1413,302, 1780,405],
 f=[549,395, 629,684, 947,755, 1117,682, 1340,587, 1499,357, 1780,405];
 const blue='#3152f5',ink='#0f2554',coral='#ff6933';
 let defs=grad('r1',[[0,'#3e5ee4'],[24,'#7591ff'],[33,'#ccf9ff'],[43,'#8ddfff'],[60,'#3767ff'],[76,'#052fc9'],[93,'#182978'],[100,'#191951']]);
 defs+=grad('r2',[[0,'#304cde'],[8,'#679dfd'],[23,'#98e9fa'],[33,'#bbdfff'],[40,'#848ffa'],[52,'#2b469d'],[65,'#3863da'],[76,'#83b6f7'],[86,'#def7ff'],[100,'#6ca7e9']]);
 defs+=grad('r3',[[0,'#c1e1ff',.3],[11,'#eaf9ff',.55],[19,'#abcded',.7],[26,'#aeeafa',.88],[36,'#648bfa'],[48,'#174dff'],[61,'#1823a2'],[69,'#585bea'],[78,'#9eecff'],[88,'#e1fbff'],[100,'#f5bca6']]);
 defs+=grad('edge',[[0,blue,0],[17,blue],[57,'#8be9ff'],[90,'#fff'],[100,blue]],'');
 defs+=grad('flair',[[0,'#fff',.1],[34,'#fff',.8],[100,'#fff',.1]]);
 let u=pen('M-260 375 Q155 907 514 635 T1240 166 Q1525 276 1670 166','#bdceff',1.2);
 u+=pen('M-320 240 C-18 394 80 657 296 707 C714 839 760 165 1058 190 S1384 383 1700 22','#9cbafb',1.25,'stroke-dasharray="3 6"');
 u+=trim(c,d,'r2',.92);
 u+=trim(a,b,'r1')+draw(strip(a,b,.47,.80),'#fff1');
 u+=flow('mark1',tape(a,b,.65),'✦　BLACK　SHORES　　 /　　 COMPANION　　　　 ✧　　', '#ffffff',16,3,28);
 u+=pen('M-90 642C141 698 270 861 539 651','#799dff',1.25);
 u+=pen('M533 667C1011 458 1206 542 1649 78','#94bcfb',1);
 u+=prism(631,216,39,-13)+star(617,287,9,17,blue)+star(1128,148,7,7,blue)+prism(1177,488,48,21,1)+prism(1226,443,20,11)+star(266,599,14,31,blue)+star(449,545,9,16,blue)+star(1295,394,19,-15,'white')+star(71,439,10,-15,coral)+prism(61,720,22,8);
 u+=pen('M594 481 C651 303 809 154 1027 170', '#95baef',.95);
 $('#back').innerHTML=svg('<defs>'+defs+'</defs>'+u);
 let w=trim(e,f,'r3',.95);
 w+=draw(strip(e,f,.04,.22),'#ffffff25')+flow('flowline',tape(e,f,.63),'✦　　　B L A C K　 S H O R E S　　　／　　　C O M P A N I O N　　　✦　　', '#fff',15,2.5,32);
 w+=pen('M533 433 C675 821 1036 774 1223 650 S1470 366 1820 398','url(#edge)',1.9);
 w+=pen('M643 544 C880 839 1270 472 1348 446 T1618 389','url(#flair)',1.5);
 w+=prism(587,610,54,15)+star(610,550,12,16,coral)+star(1110,669,9,12,'#fff')+star(1354,409,8,12,blue);
 $('#front').innerHTML=svg(w);
}
paper();compose()

const lime='#daff59';
function spark(x,y,r,col,t=0){
 return '<g transform="translate('+x+' '+y+') scale('+r+') rotate('+t+')">'+draw('M-.995 0 L-.24 -.114 -.516 -.503 -.11 -.25 0 -1 .12 -.236 .526 -.58 .246 -.107 1 0 .242 .107 .589 .536 .107 .243 0 1 -.11 .236 -.599 .554 -.246 .104 Z',col)+'</g>'
}
function inkBack(){
 const u=draw('M-152 720 L277 549 355 570 665 372 527 522 1115 215 990 333 1675 58 1106 391 1154 332 730 579 759 501 413 635 485 589 -154 841Z','#5c52e5');
 const v=pen('M-184 757 L551 428 481 547 1347 163 1256 252 1740 50','#8786ff',1.5);
 let ticks='';for(let i=0;i<46;i++)ticks+=pen('M'+(i*6)+' 0v'+(i%5===0?12:5),'#dbf19e',1.2)
 $('#inkbase').innerHTML=svg('<defs>'+grad('st',[[0,lime],[50,'#ffffdf'],[100,lime]])+'</defs>'+u+v+
 '<g transform="translate(1004 739) rotate(-8)">'+ticks+'</g>'+
 spark(937,562,208,lime,-14)+spark(373,191,27,lime,-10)+spark(1252,300,42,lime,10)+star(1238,575,17,5,lime)+
 pen('M-120 506Q142 746 590 680T1590 159','#8883e7',1.4,'stroke-dasharray="2 6"')+
 pen('M375 133L1005 71','#7776ae',1,'stroke-dasharray="2 6"')+
 star(79,260,17,5,lime)+star(416,160,8,4,'white')+star(924,124,14,14,'white')+star(245,749,14,5,lime)+star(1076,623,18,22,'#fff'));
}
inkBack();
function typeLayout(i){
 const c=cast[i],n=[...c.n].slice(0,4).map(esc),k=n.length;
 const places=[
 [],
 [[398,376,467,-8]],
 [[362,399,435,-8],[1101,367,414,-7]],
 [[251,412,366,-9],[575,326,344,-7],[1107,389,417,-6]],
 [[211,418,300,-9],[466,362,296,-8],[727,236,257,-7],[1118,384,342,-7]]
 ][k];
 let before='';
 n.forEach((q,j)=>{
 const [x,y,size,r]=places[j],tag='<span class="bigchar" data-label="'+q+'" style="left:'+(x-size/2)+'px;top:'+(y-size/2)+'px;width:'+size+'px;font-size:'+size+'px;transform:rotate('+r+'deg) skewX(-6deg) scaleY(1.09)"><b>'+q+'</b></span>';
 before+=tag;
 })
 $('#rear').innerHTML=before;
 if(!$('#super .deco'))$('#super').innerHTML='<div class="deco"><span>№ '+pad(i+1)+'</span><b>BLACK SHORES</b></div>'+svg(
 pen('M-95 771C321 736 891 692 1305 318Q1333 297 1303 294Q1281 290 1159 308','#deff64',2.3)+
 pen('M1131 313Q1286 281 1300 296Q1324 322 1240 395','#deff64',.95)+
 spark(494,690,23,lime,-5)+spark(583,550,17,lime,5)+star(988,575,14,6,'#fff')+star(163,713,7,12,'white'))+
 '<div class="song"><em></em></div><div class="spine"><i>✦</i></div>';
 $('.deco span').textContent='№ '+pad(i+1);$('.spine').replaceChildren(Object.assign(document.createElement('i'),{textContent:'✦'}),c.text);
 const side=$('.spine');side.style.top=Math.min(405,760-side.offsetHeight)+'px';
 const sig=$('.song em'),dom=$('.song');sig.textContent=c.en;dom.style.fontSize='118px';dom.style.fontSize=lim(401/sig.offsetWidth*118,42,136)+'px';
}
let style=0,active=idx,chosen=primary,phase=idx,goal=idx,velocity=0,state=null,scale=1,last=-1,timer=0;
const imgs=cast.map((ch,i)=>{
 const b=document.createElement('button');b.className='pet';b.hidden=true;
 b.setAttribute('aria-label','预览'+ch.n);b.dataset.pet=i;b.tabIndex=-1;
 const im=new Image();im.alt='';im.draggable=false;b.append(im);$('#cast').append(b);return b;
});
function load(c,img){
 if(img.dataset.loaded)return;
 img.dataset.loaded='true';
 views.portrait(c.entry).then(src=>{
  if(screen.signal.aborted||!img.dataset.loaded)return;
  if(src){img.src=src;return}
  img.alt=c.n;
 }).catch(()=>{img.alt=c.n});
}
const knots=[
[[-310,428,29,-22],[-125,443,64,-22],[54,539,100,-16],[373,636,181,11],[880,367,508,-6],[1265,221,170,12],[1494,192,84,11],[1616,166,49,-14],[1800,66,23,7]],
[[-400,766,45,-14],[-210,780,70,-22],[-140,760,105,-20],[147,637,148,8],[807,473,440,8],[1270,195,147,10],[1494,192,84,11],[1616,166,49,-14],[1800,66,23,7]]];
function pos(d){
 let x=d+4,i=lim(Math.floor(x),0,7),v=x-i,ps=knots[style],a=ps[i],b=ps[i+1],p=ps[Math.max(0,i-1)],q=ps[Math.min(8,i+2)];
 return a.map((y,k)=>k===2||k===3?lerp(y,b[k],v*v*(3-2*v)):y+.5*v*((b[k]-p[k])+v*(2*p[k]-5*y+4*b[k]-q[k]+v*(3*(y-b[k])+q[k]-p[k]))))
}
function label(i,fast=false){let c=cast[i];
 $('#edname').textContent='N° '+pad(i+1);$('h1').textContent=c.n;$('.tagn').textContent=c.entry.gameName||'黑海岸';$('h1').style.fontSize=([...c.n].length>3?Math.min(125,480/[...c.n].length):c.n.length===2?170:c.n.length===1?180:153)+'px';
 $('#hand').textContent=c.en;$('#hand').style.fontSize=(c.en.length>=18?46:c.en.length<8?67:60)+'px';$('#hand').style.left=(c.n.length===1?126:92)+'px';$('#hello').textContent=c.text;
 const sig=$('#hand');if(sig.offsetWidth>421)sig.style.fontSize=(parseFloat(sig.style.fontSize)*421/sig.offsetWidth)+'px';
 $('.idx strong').textContent=pad(i+1);
 $('#choose').disabled=busy||chosen===i;$('#choose span').textContent=chosen===i?'正在陪伴':'设为主宠';
 $('#choose path').setAttribute('d',chosen===i?'M6 17L13 24L27 8':'M6 26L25 7M9 7H25V23');
 if(style===1)typeLayout(i);
 if(!fast&&!reduce.matches){let n=style?$('#super'):$('#nameplate');n.getAnimations().forEach(a=>a.cancel());n.animate([{opacity:.5,translate:'0 7px'},{opacity:1,translate:'0 0'}],{duration:184,easing:'ease-out'})}
}
function drawFrame(hard=false){
 let rnd=Math.round(phase);active=mod(rnd);if(active!==last||hard){last=active;label(active,hard)}
 for(let j=0;j<N;j++){
 let who=imgs[j],d=mod(j-phase+N/2)-N/2,u=Math.abs(d);if(u>=3.4){if(!who.hidden){who.hidden=true;const im=who.firstElementChild;im.removeAttribute("src");delete im.dataset.loaded}continue}
 let [x,y,w,r]=pos(d);load(cast[j],who.firstElementChild);who.hidden=false;who.classList.toggle('active',j===active);who.style.zIndex=Math.round(100-u*25);who.pose={x,y,w,angle:r*Math.PI/180};who.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+r+'deg) scale('+w/500+') translate(-50%,-50%)'
 }
}
function size(){scale=Math.min(innerWidth/1440,innerHeight/900);art.style.setProperty('--scale',scale)}
function setMode(k){if(state)return;style=k;host.classList.toggle('dark',!!k);art.className=k?'type':'wind';$$('[data-style]').forEach((b,i)=>b.setAttribute('aria-pressed',i===k));drawFrame(true);if(artStarted){localStorage.setItem('ts-layout',String(k));onMode()}}
$$('[data-style]').forEach((b,i)=>b.onclick=()=>setMode(i));
screen.listen(window,'resize',size);size();setMode(Number(localStorage.getItem('ts-layout'))===1?1:0)


// 每条折带仍由原来的两条贝塞尔边界生成。控制点按距离分段，拖拽响应只作用在附近。
const wind={sheets:[],t:0,active:!reduce.matches&&localStorage.getItem('ts-calm')!=='1',raf:0,stamp:0,rest:2,force:false,redraw:false},panes=[['#back','#front'],['#inkbase','#super']];
function readLines(node,point){
 const s=node.getAttribute('d'),tok=s.match(/[MQCTSLZ]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi);
 const a=[],refs=[];let p=0,x=0,y=0,U=0,V=0,cmd='',prev='',xStart=0,yStart=0;
 function put(kind,X,Y){a.push(kind);refs.push(point(X,Y))}
 const take=()=>Number(tok[p++]);
 function add(x0,y0,x1,y1,x2,y2,x3,y3){
 let len=Math.hypot(x1-x0,y1-y0)+Math.hypot(x2-x1,y2-y1)+Math.hypot(x3-x2,y3-y2);
 let n=Math.max(1,Math.min(28,Math.ceil(len/142)));
 function at(x0,x1,x2,x3,t){let h=1-t;return h*h*h*x0+3*h*h*t*x1+3*t*t*h*x2+t*t*t*x3}
 function diff(x0,x1,x2,x3,t){let h=1-t;return (h*h*(x1-x0)+2*t*h*(x2-x1)+t*t*(x3-x2))/n}
 let X=x0,Y=y0,dx=(x1-x0)/n,dy=(y1-y0)/n;
 for(let k=1;k<=n;k++){
 let t=k/n;put('C',X+dx,Y+dy);X=at(x0,x1,x2,x3,t);Y=at(y0,y1,y2,y3,t);dx=diff(x0,x1,x2,x3,t);dy=diff(y0,y1,y2,y3,t);
 put(' ',X-dx,Y-dy);put(' ',X,Y)
 }
 }
 while(p<tok.length){if(/[a-z]/i.test(tok[p][0]))cmd=tok[p++];
 if(cmd==='M'){x=xStart=take();y=yStart=take();put('M',x,y);prev='M';cmd='L';continue}
 let x1=0,y1=0,x2=0,y2=0,x3=0,y3=0;
 if(cmd==='Z'||cmd==='L'){x3=cmd==='Z'?xStart:take();y3=cmd==='Z'?yStart:take();x1=lerp(x,x3,1/3);y1=lerp(y,y3,1/3);x2=lerp(x,x3,2/3);y2=lerp(y,y3,2/3)}
 else if(cmd==='Q'||cmd==='T'){let qx=cmd==='Q'?take():/Q|T/.test(prev)?2*x-U:x,qy=cmd==='Q'?take():/Q|T/.test(prev)?2*y-V:y;U=qx;V=qy;x3=take();y3=take();x1=lerp(x,qx,2/3);y1=lerp(y,qy,2/3);x2=lerp(x3,qx,2/3);y2=lerp(y3,qy,2/3)}
 else if(cmd==='C'||cmd==='S'){x1=cmd==='C'?take():/S|C/.test(prev)?2*x-U:x;y1=cmd==='C'?take():/S|C/.test(prev)?2*y-V:y;U=x2=take();V=y2=take();x3=take();y3=take()}
 else return null;
 add(x,y,x1,y1,x2,y2,x3,y3);x=x3;y=y3;prev=cmd;
 }
 if(!refs.length||refs.some(r=>!Number.isFinite(r.x+r.y)))throw Error('折带路径读取失败');
 return {node,refs,a,end:prev==='Z'?'Z':'',dash:node.hasAttribute('stroke-dasharray')}
}
function setupLines(index){
 let points=[],lines=[],marks=[],shade=[],cache=new Map();
 const point=(x,y,layer)=>{
 let key=Math.round(x*100)+':'+Math.round(y*100)+':'+layer;
 if(cache.has(key))return cache.get(key);
 const r={x,y,layer,dx:0,dy:0,w:0,homeX:0,homeY:0,vx:0,vy:0,k1:.00555*x+.0017*y+.65*layer,k2:.009*x-.002*y+.31*layer,k3:.0033*x+.004*y-layer*.6};
 points.push(r);cache.set(key,r);return r};
 panes[index].forEach((sel,layer)=>{
 const el=$(sel+' > svg');if(!el)return;
 for(let n of el.children){
 if(n.tagName==='path'||n.tagName==='g'&&!n.hasAttribute('transform')){
 let paths=n.tagName==='path'?[n]:Array.from(n.querySelectorAll('path'));
 for(let p of paths){let a=readLines(p,(x,y)=>point(x,y,layer));if(a)lines.push(a)}
 }else if(n.tagName==='g'){
 let orig=n.getAttribute('transform'),m=orig.match(/translate\(([-.\d]+)[ ,]+([-.\d]+)/);if(m)marks.push({node:n,orig,ref:point(+m[1],+m[2],layer)})
 }
 }
 });
 if(index===0)shade=['#r1','#r2','#r3'].map(s=>$(s));
 return {points,lines,marks,shade};
}
function sheet(){return wind.sheets[style]||(wind.sheets[style]=setupLines(style))}
function primeField(cx,cy,amount=1){
 const list=sheet().points;
 for(let i=0;i<list.length;i++){
 let p=list[i],a=(p.x-cx)/300,b=(p.y-cy)/235;
 p.homeX=p.dx;p.homeY=p.dy;
 p.w=Math.exp(-.56*(a*a+b*b))*amount;
 p.spring=1.03-.18*Math.min(1,Math.hypot(a,b)/2);
 p.vx=p.vy=0;
 }
 wind.rest=2;
}
function carryField(dx,dy){
 const X=221*Math.tanh(dx/225),Y=174*Math.tanh((dy+dx*.115)/176);
 for(const r of sheet().points){r.dx=lim(r.homeX+r.w*X,-248,248);r.dy=lim(r.homeY+r.w*Y,-200,200)}
 wind.redraw=true;wake()
}
function releaseField(vx=0,vy=0,immediate=false){
 for(const r of sheet().points){
 r.homeX=r.dx;r.homeY=r.dy;r.vx=r.w*lim(vx*.36,-340,340);r.vy=r.w*lim(vy*.36,-300,300);
 if(immediate)r.homeX=r.homeY=r.dx=r.dy=r.vx=r.vy=0
 }
 wind.rest=immediate?2:0;wind.redraw=true;wake()
}
function impulse(k){if(reduce.matches||state)return;primeField(799,498,.8);releaseField(-k*950,550)}
function drawLines(dt){
 const field=sheet(),t=wind.t,rest=wind.rest,relax=rest<1.16,amount=style?.61:1;
 if(relax)wind.rest+=dt;
 const a=amount;
 for(const r of field.points){
 if(relax){
 let u=wind.rest*(r.spring||1),q=Math.exp(-7.1*u),c=Math.cos(u*10.2),s=Math.sin(u*10.2)/10.2;
 r.dx=q*(r.homeX*c+(r.vx+7.1*r.homeX)*s);r.dy=q*(r.homeY*c+(r.vy+7.1*r.homeY)*s);
 if(wind.rest>=1.16)r.dx=r.dy=0
 }
 const t1=r.k1-t*1.02,t2=r.k2-t*1.29,t3=r.k3+t*.69;
 let X=r.x+r.dx+a*(Math.sin(t3)*5.9+Math.cos(t2)*3.8);
 let Y=r.y+r.dy+a*((10+r.layer*2)*Math.sin(t1)+5.5*Math.sin(t2)+3.3*Math.cos(t3));
 r.X=X-r.x;r.Y=Y-r.y;r.str=(Math.round(X*10)*.1).toFixed(1)+' '+(Math.round(Y*10)*.1).toFixed(1)
 }
 for(const {node,a,refs,end,dash} of field.lines){
 let d='';for(let j=0;j<refs.length;j++)d+=a[j]+refs[j].str;
 node.setAttribute('d',d+end);if(dash)node.setAttribute('stroke-dashoffset',(-t*14.5).toFixed(2))
 }
 for(const {node,ref,orig} of field.marks){
 let rate=orig.includes('scale(208)')?.66:.74;
 node.setAttribute('transform','translate('+(ref.X*rate).toFixed(1)+' '+(ref.Y*rate).toFixed(1)+') '+orig)
 }
 field.shade.forEach((g,i)=>{if(!g)return;const shift=.06*Math.sin(t*.62-i*1.2);g.setAttribute('gradientTransform','translate('+shift.toFixed(4)+' 0)')})
 wind.redraw=false;
}
const wake=()=>{if(!wind.raf&&screen.visible()&&!dialog.open)wind.raf=requestAnimationFrame(play)};
function play(t){
 wind.raf=0;if(!screen.visible()||dialog.open){wind.stamp=0;return}
 if(wind.stamp&&t-wind.stamp<30&&!state&&!wind.redraw&&wind.rest>=1.16&&phase===goal){wake();return}
 let dt=wind.stamp?Math.min(.05,(t-wind.stamp)*.001):1/60;wind.stamp=t;
 const anim=wind.active&&!reduce.matches;
 if(anim)wind.t+=dt;
 if(anim||wind.rest<1.16||wind.redraw)drawLines(dt);
 let browse=!state&&(Math.abs(phase-goal)>.00008||Math.abs(velocity)>.0007);
 if(browse){let left=dt;while(left>0){let h=Math.min(.008,left);velocity+=((goal-phase)*204-23*velocity)*h;phase+=velocity*h;left-=h}
 if(Math.abs(phase-goal)<.0008&&Math.abs(velocity)<.009){phase=goal;velocity=0}
 drawFrame()}
 if(anim||wind.rest<1.16||browse||wind.redraw)wake();else wind.stamp=0
}
function syncCalm(){
 const a=$('#calm');a.hidden=reduce.matches;if(reduce.matches)a.style.display='none';a.setAttribute('aria-pressed',!wind.active);a.setAttribute('aria-label',a.title=wind.active?'暂停背景流动':'开启背景流动')
}
$('#calm').onclick=()=>{wind.active=!wind.active;localStorage.setItem('ts-calm',wind.active?'0':'1');syncCalm();wake()};
function onMode(){

 wind.rest=2;const f=sheet();
 for(const p of f.points)p.dx=p.dy=0;
 wind.redraw=true;wake()
}
artStarted=true;
syncCalm();wind.redraw=true;wake()

function jump(to,v=0,instant=false){
 if(state)return;
 goal=to;velocity=v;
 if(reduce.matches||instant){phase=goal;velocity=0;drawFrame(true)}else wake()
}
function turn(d){if(state)return;impulse(d);jump(goal+d)}
function focusRole(i,instant=false){let d=mod(i-Math.round(phase)+N/2)-N/2;impulse(Math.sign(d));jump(Math.round(phase)+d,0,instant)}
function tell(t){
 const a=$('#announcement');clearTimeout(timer);a.textContent=t;a.style.opacity='1';timer=setTimeout(()=>{a.style.opacity='0';a.textContent=''},1650)
}
async function choose(){
 if(state||active===chosen||busy||active!==mod(goal))return;
 const i=active;busy=true;$('#choose').disabled=true;$('#choose').setAttribute('aria-busy','true');
 const ok=await views.assign(cast[i].entry);
 if(screen.signal.aborted)return;
 busy=false;$('#choose').removeAttribute('aria-busy');
 if(ok)screen.close();
 else{label(active,true);tell('未能切换主宠，请重试')}
}
$('#prev').onclick=()=>turn(-1);$('#next').onclick=()=>turn(1);$('#choose').onclick=choose;
function launchCatalog(){
 if(state)return;const list=$('.catalog section');
 if(!list.children.length)cast.forEach((c,i)=>{
   const b=document.createElement('button'),im=new Image();
   im.draggable=false;im.alt='';im.loading='lazy';load(c,im);b.append(im,c.n);
   b.onclick=()=>{dialog.close();focusRole(i,true)};list.append(b)
 });
 [...list.children].forEach((b,i)=>b.setAttribute('aria-current',active===i));
 $('#space').classList.add('covered');dialog.showModal();list.children[active].focus({preventScroll:true});list.children[active].scrollIntoView({block:'nearest'})
}
$('#grid').onclick=launchCatalog;
$('#close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
dialog.onclose=()=>{$('#space').classList.remove('covered');wind.stamp=0;wake()};
$('#exit').onclick=screen.close;$('#expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await screen.el.firstElementChild.requestFullscreen()}catch{tell('当前窗口不支持全屏')}};
// 只让角色本身接收换人手势，矩形贴图中的空白仍可拉动折带。
const alphaMaps=new WeakMap();
function roleAt(b,x,y){
 if(!b||!b.pose||b.hidden)return -1;
 const {x:cx,y:cy,w,angle}=b.pose,dx=(x-cx)/w,dy=(y-cy)/w,cs=Math.cos(angle),sn=Math.sin(angle);
 let u=.5+dx*cs+dy*sn,v=.5+dy*cs-dx*sn;
 const child=b.firstElementChild;
 if(!b.classList.contains('active')&&b.matches(':hover')){const ty=getComputedStyle(child).translate.split(' ')[1]||'0';if(ty.endsWith('%'))v-=parseFloat(ty)/100}
 if(!child.complete||!child.naturalWidth)return -1;
 let grid=alphaMaps.get(child);
 const sz=104;
 if(!grid){
 const probe=document.createElement('canvas');probe.width=probe.height=sz;
 const ctx=probe.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(child,0,0,sz,sz);grid=ctx.getImageData(0,0,sz,sz).data;alphaMaps.set(child,grid)
 }
 const a=Math.floor(u*sz),c=Math.floor(v*sz);
 for(let yy=Math.max(0,c-2);yy<=Math.min(sz-1,c+2);yy++)
 for(let xx=Math.max(0,a-2);xx<=Math.min(sz-1,a+2);xx++)
 if(grid[(yy*sz+xx)*4+3]>=36)return +b.dataset.pet;
 return -1
}
function begin(e){
 if(e.button!==0||!e.isPrimary||state||dialog.open)return;
 const box=art.getBoundingClientRect(),pet=e.target.closest('.pet');
 const x=(e.clientX-box.left)/scale,y=(e.clientY-box.top)/scale;
 const id=roleAt(pet,x,y);
 state={id:e.pointerId,who:id,x:e.clientX,y:e.clientY,sx:0,sy:0,t:performance.now(),vx:0,vy:0,moved:false,base:phase,orig:goal,slide:id>=0};
 const start=state;
 if(start.slide){velocity=0;goal=Math.round(phase)}
 primeField(x,y,start.slide?.54:1);
 scene.classList.add('hold');scene.setPointerCapture(e.pointerId);e.preventDefault()
}
function motion(e){
 const p=state;if(!p||p.id!==e.pointerId)return;
 let now=performance.now(),dt=lim((now-p.t)*.001,.006,.1),dx=(e.clientX-p.x)/scale,dy=(e.clientY-p.y)/scale;
 if(!p.moved&&Math.hypot(dx,dy)<5)return;p.moved=true;
 let vx=(dx-p.sx)/dt,vy=(dy-p.sy)/dt;
 p.vx=lim(vx*p.vx<0?vx:p.vx*.42+.58*vx,-2000,2000);p.vy=lim(vy*p.vy<0?vy:p.vy*.42+.58*vy,-1700,1700);
 p.sx=dx;p.sy=dy;p.t=now;
 carryField(dx,dy);
 if(p.slide){
 phase=p.base-dx/394;velocity=0;drawFrame()
 }
}
function end(e,cancel=false){
 const p=state;if(!p||(e&&p.id!==e.pointerId))return;
 state=null;scene.classList.remove('hold');if(scene.hasPointerCapture(p.id))scene.releasePointerCapture(p.id);
 const stale=(performance.now()-p.t>82)||cancel||!p.moved;
 releaseField(stale?0:p.vx,stale?0:p.vy,reduce.matches&&!wind.active);
 if(cancel){jump(p.orig);return}
 if(p.slide){
 if(!p.moved){focusRole(p.who);return}
 let v=stale?0:lim(-p.vx/394,-5,5);let n=Math.round(phase+v*.127);
 if(Math.abs(p.sx)<56)n=Math.round(p.base);
 jump(n,v)
 }
}
scene.addEventListener('pointerdown',begin);scene.addEventListener('pointermove',motion);scene.addEventListener('pointerup',e=>end(e));scene.addEventListener('lostpointercapture',e=>end(e,true));scene.addEventListener('pointercancel',e=>end(e,true));
scene.ondragstart=e=>e.preventDefault();

 screen.listen(window,'blur',()=>end(null,true));
 screen.pause=()=>{end(null,true);cancelAnimationFrame(wind.raf);wind.raf=0;wind.stamp=0};
 screen.resume=()=>{wind.redraw=true;wake()};
 screen.signal.addEventListener('abort',()=>{
   if(dialog.open)dialog.close();screen.pause();clearTimeout(timer);
   if(document.fullscreenElement===host)document.exitFullscreen().catch(()=>{});
 });
 screen.key=e=>{
   if(dialog.open){if(e.key==='Escape'){e.preventDefault();if(!e.repeat)dialog.close()}return true}
   if(e.ctrlKey||e.altKey||e.metaKey)return true;
   if(e.key==='Escape'&&state){end(null,true);e.preventDefault();return true}
   if(e.key==='Escape')return false;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turn(e.key==='ArrowRight'?1:-1)}
   if(e.key==='Home'||e.key==='End'){e.preventDefault();focusRole(e.key==='Home'?0:N-1)}
   if(e.key==='1'||e.key==='2')setMode(+e.key-1);
   if(e.key==='Enter'&&!root.activeElement){e.preventDefault();choose()}
   return true;
 };

 }
 document.getElementById("tsStudio").addEventListener("click",()=>open());
 return {open};
})();
