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

// The atlas owns the WebGL scene for the lifetime of the settings window.
// Reuse its lights, materials and orthographic camera. Only the water moves
// at rest, on a separate, lower-frequency canvas behind the transparent map.
window.TideStudio.attachAtlas = function (root, scene, renderer) {
  const $ = id => root.getElementById(id);
  const map = $('tab-map'), water = $('tidalWater'), field = $('sea'), pins = $('pins');
  const doc = document.documentElement, motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => motion.matches || doc.matches('[data-motion=off],[data-motion=reduced]');
  const visible = () => !document.hidden && window.OmniAtlas.page === 'map' &&
    !doc.matches('[data-game-paused],[data-window-hidden],[data-ts-view],.v38-arcade-open') &&
    !root.querySelector('#islePlay:not([hidden])');
  const palettes = {
    day:   ['#82b9d9','#ffeaca','#e2f2ec','#82c9cd','#378da8','#20668e','#ffffeb','#577e94'],
    dusk:  ['#676e9a','#ffb997','#ffe1b0','#cc9390','#636f94','#2e456d','#fff6c9','#755d78'],
    night: ['#071634','#244b75','#8facc1','#275b7b','#123d60','#071e39','#ffedc7','#132d50']
  };
  const ctx = water.getContext('2d', {alpha:false});
  const plate = document.createElement('canvas'), coast = plate.getContext('2d', {alpha:false});
  const reflection = document.createElement('canvas'), mirror = reflection.getContext('2d');
  const tau = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const groups = scene?.children.filter(n => n.isGroup) || [];
  const [chart,...isles] = groups;
  const stations = [];
  const windowLight = {value:0}, waterEdge = {value:0};
  let tone, w = 0, h = 0, horizon = 0, raf = 0, last = 0, waterTime = 0, tick = 0;
  let moving = false, redraw = false, paused = false, waves = true, dirty = true, reflectAt = 0;
  let camera, target, pose, lastPose = 0, ownDraw = false, nativeFrame = false, skyCrop = 0;
  const glow = (c,x,y,rx,ry,color) => {
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g = c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle = g;c.fillRect(-1,-1,2,2);c.restore();
  };
  const sunX = () => w * (tone === 'dusk' ? .66 : .31);
  function paintSky() {
    const p = palettes[tone], c = coast, night = tone === 'night', x = sunX();
    let seed = 421;
    const rand = () => (seed = Math.imul(seed,1664525)+1013904223>>>0) / 4294967296;
    const air = c.createLinearGradient(0,0,0,h);
    const line = horizon/h;
    [0,line*.77,line,line+.024,.56,1].forEach((u,i) => air.addColorStop(u,p[i]));
    c.fillStyle = air;c.fillRect(0,0,w,h);
    if (night) for (let i=0;i<w*.14;i++) {
      const x=rand()*w, y=rand()*horizon*.91, r=.45+rand()**4*1.55;
      c.fillStyle='#def1ff';c.globalAlpha=(.16+rand()*.71)*(1-y/horizon);
      c.fillRect(x,y,r,r);
      if (r>1.6) { c.fillRect(x-2,y+.6,6,.65);c.fillRect(x+.6,y-2,.65,6); }
    }
    c.globalAlpha=1;
    const sunY = horizon * (tone === 'dusk' ? .78 : .57), r = Math.min(w,h)*.024;
    glow(c,x,sunY,r*8,r*6,night?'#c4dffc54':'#fff6cecf');
    glow(c,x,sunY,r*2.7,r*2.7,night?'#b5d8ff64':'#ffe4aaba');
    c.fillStyle=p[6];c.beginPath();c.arc(x,sunY,r,0,tau);c.fill();
    for (let i=0;i<43;i++) {
      const u=rand()*w, v=horizon*(.22+rand()*.74);
      glow(c,u,v,(.025+rand()*.17)*w,1+rand()**2*h*.017,night?'#bcd8f716':'#fffaf343');
    }
    for (let j=0;j<3;j++) {
      c.beginPath(); c.moveTo(0,horizon+2);
      for (let u=0;u<=w+3;u+=3) {
        const q=u/w, slope=.53+.22*Math.sin(q*21+4*j)+.15*Math.sin(q*51+j)+.07*Math.cos(q*113-j)+.038*rand();
        const height=(.11+Math.abs(q-.5)**1.9*2.3)*horizon*(1.06-.22*j);
        c.lineTo(u,horizon+1-height*slope);
      }
      c.lineTo(w,horizon+2);c.closePath();c.globalAlpha=.21+j*.15;c.fillStyle=p[7];c.fill();
    }
    c.globalAlpha=1;
    glow(c,w*.5,horizon,w*.67,h*.071,night?'#d6e5ef50':'#fff5d693');
    // A wash of broken, oblique crests. Perspective changes the length and
    // density of the strokes. This layer is rebuilt only on light/size changes.
    for (let i=0;i<w*2.4;i++) {
      const z=rand()**1.4, u=rand()*w, v=horizon+z*(h-horizon), length=(2+rand()**3*42)*(.22+z);
      c.globalAlpha=(.03+rand()*.13)*(1-z*.5);
      c.fillStyle=i%3 ? '#d5f9ff' : p[5];
      c.fillRect(u,v,length,.5+z*.75);
    }
    c.globalAlpha=1;
    glow(c,x,horizon,w*.19,h*.42,night?'#f9edc535':'#fff0bd68');
    dirty=false;
  }
  function sea(time) {
    if (!w || !h || !tone) return;
    if (dirty) paintSky();
    const p=palettes[tone], c=ctx;
    // Pitch the horizon out of view on the way to a plan view. Crop the
    // cached plate rather than regenerating its mountains on every drag.
    const top = Math.round(plate.height*skyCrop);
    c.drawImage(plate,0,top,plate.width,plate.height-top,0,0,w,h);
    if (map.classList.contains('sliced')) return;
    // Each shore shares the camera projection used by native picking.
    for (const {x,y,rx,ry} of stations) {
      glow(c,x,y,rx*1.32,ry*1.36,tone==='day'?'#a3fffbc4':'#56dfdc69');
      glow(c,x,y+ry*.24,rx*1.09,ry,'#08253e70');
      if (reflection.width>1 && !moving && !reflectAt) {
        const left=x-rx, span=rx*2;
        c.save();c.beginPath();c.ellipse(x,y+ry*.89,rx,ry*.9,0,0,tau);c.clip();
        const height=Math.min(h*.25,ry*1.44);
        for(let j=0;j<42;j++) {
          const u=j/42, top=y+ry*.59-height*u;
          c.globalAlpha=.26*(1-u)**1.6;
          c.drawImage(reflection,left*.5,top*.5,span*.5,Math.max(1,height/84),
            left+(1+u*9)*Math.sin(time*1.8+j*2.57),y+ry*.56+u*height,span,height/42+1);
        }
        c.restore();
      }
      for (let i=0;i<4;i++) {
        const offset=(time*.077+i*.25)%1, a=i*2.39+time*.035, d=.91+offset*.26;
        c.globalAlpha=.46*Math.sin(offset*Math.PI); c.lineWidth=i%2?.95:1.55;
        c.strokeStyle='#d1ffff';c.beginPath();c.ellipse(x,y,rx*d,ry*d,0,a,a+.4+i*.24);c.stroke();
      }
    }
    const x=sunX(), skyline=(horizon-h*skyCrop)/(1-skyCrop);
    for (let i=0;i<Math.min(480,w*.5);i++) {
      const k=(i*.618034)%1, d=k*k, twinkle=Math.sin(i*8.38+time*(.59+.27*(i%5)));
      const u=i%3 ? x+(Math.sin(i*74.7)+.27*twinkle)*w*(.02+d*.12) : w*((i*.41421)%1);
      const y=skyline+d*(h-skyline);
      c.fillStyle=i%3===0?'#cffbff':p[6];c.globalAlpha=(.17+.16*twinkle)*(1-d*.7)*(i%3?1.72:.82);
      c.fillRect(u,y,(3+(i%9)*2.3)*(.4+d),.78+d*.83);
    }
    c.globalAlpha=1;
  }
  function resize() {
    const width=map.clientWidth,height=map.clientHeight;
    if (!width || !height || (width===w && height===h)) return;
    w=width;h=height;horizon=h*.199;
    const d=Math.min(1.5,devicePixelRatio,1800/w,1280/h);
    water.width=plate.width=Math.round(w*d);water.height=plate.height=Math.round(h*d);
    for (const c of [ctx,coast]) c.setTransform(water.width/w,0,0,water.height/h,0,0);
    reflection.width=1;dirty=true;wake();
  }
  function capture() {
    const source=renderer?.domElement;
    if (!source?.width || !w || !h) return;
    if (reflection.width!==Math.ceil(w/2) || reflection.height!==Math.ceil(h/2)) {
      reflection.width=Math.ceil(w/2);reflection.height=Math.ceil(h/2);
    }
    mirror.clearRect(0,0,reflection.width,reflection.height);
    mirror.drawImage(source,0,0,reflection.width,reflection.height);
  }
  function project() {
    const px=w/(camera.right-camera.left), tilt=Math.abs(camera.matrixWorld.elements[9]);
    const overhead=clamp((tilt-.66)/.26,0,1);
    skyCrop=.265*overhead*overhead*(3-2*overhead);
    waterEdge.value=renderer.domElement.height*.801/(1-skyCrop);
    const anchors=[];
    stations.length=0;
    for (const island of isles) {
      const p=island.position.clone().project(camera), rx=3.5*px*island.scale.x;
      stations.push({x:(p.x+1)*w/2,y:(1-p.y)*h/2,rx,ry:rx*tilt});
      anchors.push(island.position.clone().setY(.78*island.scale.y).project(camera));
    }
    // During damping the atlas has finished its own frame. Maintain its hit
    // targets, and move a label away from the other two if the islands align.
    queueMicrotask(() => {
      const used=[];
      for (const [i,p] of anchors.entries()) {
        const tag=pins.children[i];
        if (!tag || tag.hidden) continue;
        const x=clamp((p.x+1)*w/2,54,w-54), base=(1-p.y)*h/2;
        let y=clamp(base+(base>h*.73?-1:1)*h*.127,91,h-96);
        for(let n=0;n<3 && used.some(a=>Math.abs(a.x-x)<100&&Math.abs(a.y-y)<38);n++)
          y=clamp(y+(y>h*.68?-42:42),91,h-96);
        used.push({x,y});
        tag.classList.toggle('above',y<base);
        tag.style.left=x+'px';tag.style.top=y+'px';tag.style.setProperty('--reach',Math.abs(y-base)+'px');
      }
    });
  }
  function adaptCamera(view) {
    camera=view;
    const now=performance.now(), dt=Math.min(50,Math.max(1,now-lastPose));
    if (!ownDraw) {
      // Keep a small margin around the outer islands on a tall desktop.
      target ??= {at:view.position.clone(),rot:view.quaternion.clone()};
      target.at.copy(view.position);target.rot.copy(view.quaternion);
      const rise=clamp((Math.abs(view.matrixWorld.elements[9])-.66)/.31,0,1);
      target.half=view.top*(1.062+rise*.115);
      target.aspect=view.right/view.top;
      nativeFrame=true;
    }
    const snap = !pose || reduced() || paused || !visible() || Math.abs(target.aspect-pose.aspect)>.00001;
    pose ??= {at:target.at.clone(),rot:target.rot.clone(),half:target.half};
    pose.aspect=target.aspect;
    const t=snap ? 1 : 1-Math.exp(-dt/51);
    pose.at.lerp(target.at,t);pose.rot.slerp(target.rot,t);pose.half+=(target.half-pose.half)*t;
    moving=pose.at.distanceToSquared(target.at)>.000018 || Math.abs(pose.half-target.half)>.0008 ||
      pose.rot.angleTo(target.rot)>.00014;
    if (!moving) {pose.at.copy(target.at);pose.rot.copy(target.rot);pose.half=target.half;}
    view.position.copy(pose.at);view.quaternion.copy(pose.rot);
    view.right=pose.half*pose.aspect;view.left=-view.right;view.top=pose.half;view.bottom=-view.top;
    view.updateProjectionMatrix();view.updateMatrixWorld();
    lastPose=now;reflectAt=now+90;project();
    if (!ownDraw) wake();
  }
  if (scene && renderer && isles.length === 3) {
    // Preserve the terrain's existing topographic shader and clipping plane.
    // Rim and aerial perspective live on the same mesh, with no extra passes.
    const lit=new Set();
    for (const island of isles) island.traverse(({material:m}) => {
      if (!m?.isMeshStandardMaterial || lit.has(m)) return;
      lit.add(m);
      const compile=m.onBeforeCompile, key=m.customProgramCacheKey();
      // Pavilion colours (including the lamp caps) are baked into three
      // vertex batches. Tint the brass only, preserving the blue glass.
      const finish = m.vertexColors && m.flatShading ? `
          float shore = 1.0 - smoothstep(.0, .105, summit);
          outgoingLight += shore * vec3(.11, .35, .33);
          outgoingLight += vec3(.27, .42, .42) * (1.0 - smoothstep(.0, .022, summit));`
        : m.vertexColors ? `
          float brass = smoothstep(.45, .76, diffuseColor.r) * smoothstep(.28, .58, diffuseColor.r - diffuseColor.b);
          outgoingLight += brass * uWindowLight * vec3(1.15, .58, .15);` : '';
      m.customProgramCacheKey=()=>key+'-coast'+finish;
      m.onBeforeCompile=function(program,...args) {
        compile.call(this,program,...args);
        const marker='#include <opaque_fragment>';
        program.uniforms.uWindowLight=windowLight;
        program.fragmentShader='uniform float uWindowLight;\n'+program.fragmentShader.replace(marker,`
          ${finish}
          float coastRim = pow(1.0 - clamp(normal.z, 0.0, 1.0), 3.0);
          outgoingLight += vec3(.19, .29, .32) * coastRim * smoothstep(-.45, .65, normal.y);
          outgoingLight = mix(outgoingLight, vec3(.21, .43, .57), .22 * smoothstep(33.0, 42.0, vViewPosition.z));
          ${marker}`);
      };
      m.needsUpdate=true;
    });
    // The native survey plane extends past the shoreline. Fade its grid
    // at the waterline so it cannot leave grid marks across the sky.
    const grid=chart.children.find(o=>o.material?.map)?.material;
    if (grid) {
      const compile=grid.onBeforeCompile;
      grid.onBeforeCompile=function(program,...args) {
        compile.call(this,program,...args);
        program.uniforms.uWaterEdge=waterEdge;
        const marker='#include <opaque_fragment>';
        program.fragmentShader='uniform float uWaterEdge;\n'+program.fragmentShader.replace(marker,
          `diffuseColor.a *= 1.0 - smoothstep(uWaterEdge - 48.0, uWaterEdge, gl_FragCoord.y);
           ${marker}`);
      };
      grid.needsUpdate=true;
    }
    const before=scene.onBeforeRender;
    scene.onBeforeRender=function(...args) {
      before.apply(this,args);
      if (args[2].isOrthographicCamera) adaptCamera(args[2]);
    };
  }
  function light(value) {
    tone=map.dataset.light=value;dirty=true;
    const [key,fill,sky]=scene?.children.filter(n=>n.isLight) || [];
    const [sun,power,cold,bounce,ambient] = {
      day:[0xffecd0,2.38,0xc3ecff,1.08,1.48],
      dusk:[0xffbf87,2.54,0xafa5ec,1.21,.91],
      night:[0xb2daff,1.35,0x76c3ff,1.35,.59]
    }[tone];
    if (key && fill && sky) {
      key.color.setHex(sun);key.intensity=power;fill.color.setHex(cold);fill.intensity=bounce;
      sky.intensity=ambient;sky.color.setHex(cold);
      key.position.set(tone==='dusk'?-8:6,tone==='day'?12:7,5);
      renderer.shadowMap.needsUpdate=true;
      windowLight.value=tone==='night' ? 1.12 : tone==='dusk' ? .5 : .035;
    }
    redraw=true;wake();
  }
  function wake() {
    if (!raf && !paused && visible()) raf=requestAnimationFrame(frame);
  }
  function frame(now) {
    raf=0;
    if (paused || !visible()) return;
    const animate=waves && !reduced() && !map.classList.contains('sliced');
    // Native pointer/zoom frames already advance the damped pose. Only
    // render here for the residual coast or an independent lighting edit.
    if (camera && ((moving && !nativeFrame) || redraw)) {
      ownDraw=true;
      try { renderer.render(scene,camera); } finally { ownDraw=false; }
    }
    nativeFrame=false;
    if (reflectAt && !moving && (now>=reflectAt || !animate)) {capture();reflectAt=0;}
    if (dirty || redraw || moving || !tick || !animate || now-tick>=40) {
      if (animate && last) waterTime+=clamp(now-last,0,100)*.001;
      last=tick=now;sea(waterTime);redraw=false;
    }
    if (moving || animate || reflectAt) wake();
  }
  function sync() {
    cancelAnimationFrame(raf);raf=last=tick=0;
    if (paused || !visible()) return;
    resize();wake();
  }
  function layer(name,on) {
    if (name==='pins') pins.hidden=!on;
    if (name==='waves') waves=on;
    if (name==='chart' && chart) for (const el of chart.children) {
      if (el.material?.map || el.isLine) el.visible=on;
    }
    redraw=true;sync();
  }
  const observer=new MutationObserver(sync);
  observer.observe(doc,{attributes:true,attributeFilter:['data-motion','data-window-hidden','data-game-paused','data-ts-view','class']});
  observer.observe(map,{attributes:true,attributeFilter:['class']});
  if ($('islePlay')) observer.observe($('islePlay'),{attributes:true,attributeFilter:['hidden']});
  new ResizeObserver(resize).observe(map);
  motion.addEventListener('change',sync);
  window.addEventListener('pet-page',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(raf);raf=0;});
  window.addEventListener('pageshow',sync);
  resize();
  return {light,layer,pause(on){paused=on;sync();}};
};
