'use strict';
// The launcher uses a shared scene, a selection rail and an optional setup sheet.
window.ArcadeGallery = (() => {
  const info={
    survivor:['动作生存','挡住涌上堤岸的守卫，击倒两位首领。','收集晶簇提升等级，靠近星碑可以占领。升级时选择适合当前局势的强化。',[['WASD','移动'],['左键','指向斩击'],['Q','角色技能'],['空格','闪避'],['E','奥义']],['标准讨伐','无尽狂潮']],
    rhythm:['节奏挑战','跟着潮声，在音符抵达判定线时出剑。接住首领的重击，守住连击。','看准上、下两条轨道。连击达到 15 次后会进入狂热状态，拼刀段注意观察长条。',[['D / J','上轨斩击'],['F / K','下轨突刺'],['空格','拼刀']],['晴岚夜曲','沉钟幻想曲','黑金莫比乌斯']],
    spire:['双塔竞速','用剑刃在塔壁搭起落脚点。踩准时机跳到对面，避开落星。','落脚点的时机决定攀升速度。留意双塔两侧的金币，切换塔壁还能躲开迎面落下的陨石。',[['空格 / 左键','投掷剑刃'],['A / D','切换塔壁'],['右键','切换塔壁']],['十二层竞速','无尽天梯']],
    tactics:['回合策略','两名角色轮流出招。击破敌人的韧性，打断蓄力，在反击前释放终结技。','普攻回复 1 点共享战技点，战技消耗 1 点。白条清空后，敌人会推迟行动并承受额外伤害。能量蓄满后，可在己方回合插入终结技，不占用当次行动。精英连战中，击退第一波后会恢复部分生命。',[['点击 / ← →','切换目标'],['Q','普攻'],['E','战技'],['1 / 2','对应队员终结技'],['R','当前角色终结技']],['海港遭遇','精英连战']],
    brawl:['策略布阵','把不同形状的装备拼进背包。相邻的武器会共鸣，排好阵再开战。','商店每轮都有新选择。能放下的空位有限，试试旋转装备，或使用自动摆放。',[['左键','选择装备与位置'],['R','旋转装备'],['开战','开始本轮对决']],['五轮锦标赛','守港大师赛']],
    harbor:['横版动作','穿过沉钟下的三片战区。用突刺击碎护甲，趁巨像失衡时打出连招。','护甲耗尽时敌人更容易受伤。金圈收紧时闪避可以重置突刺，留出反击的机会。',[['WASD','移动'],['J','连斩'],['K','破甲突刺'],['空格','闪避'],['L / E','终式']],['三战区突围','首领直讨']],
    patrol:['海岛巡游','带着六把飞剑越过海岸。击碎沿路的潮晶，迎战岛上的守卫。','飞剑会自动攻击。收集红色和绿色潮晶，分别提高本局的攻击力与生命上限。',[['WASD / 鼠标','移动'],['空格','闪身反击'],['J','飞剑齐射']],['风铃岬','沉月台']],
    tank:['生态造景','从一尾小鱼开始，亲手布置一片水下世界，观察鱼群穿过水草。'],
    drill:['地下探索','沿矿层向下开掘，找到埋在岩层深处的矿脉和星核。'],
    mint:['合成经营','让硬币沿着生产线碰撞升级，赶在时限前完成下一批冲压。'],
    dust:['自由实验','把砂砾、水和盐放进同一个立体沙盒，看它们如何沉积、结晶。'],
    legs:['手绘竞速','画出机械腿的轮廓，让小车翻越陡坡。卡住时就换一种画法。'],
    timber:['林场经营','伐木、装车、送货。为林场调度重卡，完成一笔笔运输委托。'],
    tribe:['背包策略','选择适合下一波敌人的装备，利用相邻格子组合出更强的阵容。']
  };
  const strokes={
    back:'M20 12H4m7-7-7 7 7 7',next:'M3 12h17m-7-7 7 7-7 7',
    left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',
    sound:'M4 9h4l5-4v14l-5-4H4zM16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12',
    mute:'M4 9h4l5-4v14l-5-4H4zM16 10l5 5m0-5-5 5',
    shake:'M5 4h14v16H5zM1.5 7v10m21-10v10M8 12h2l1-3 2 6 1-3h2',
    soft:'M5 4h14v16H5zM9 12h6',
    gem:'m12 2 2.7 7L22 12l-7.3 3L12 22l-2.7-7L2 12l7.3-3z',
    battle:'M14 7 17 4l4-1-1 4-3 3M9 14l-6 6 1 1 6-6m4-2L6 4 3 3l1 4 9 9m3-3 5 6-2 2-5-5m4-5-7 7M5 12l7 7',
    casual:'M7 5h10c3 0 4 4 5 11 0 3-3 4-5 1l-2-2H9l-2 2c-2 3-5 2-5-1C3 9 4 5 7 5ZM6 10h4m-2-2v4m7-1h.3m2.5-2h.3',
    award:'M6 4h12v5a6 6 0 0 1-12 0zM6 6H3q0 7 5 7m10-7h3q0 7-5 7m-4 2v5m-4 0h8',
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1V20',
    stage:'M3 5h18v14H3zM3 16l5-5 3 3 4-5 6 7M7 8h.3',
    close:'M6 6l12 12M18 6 6 18',
    team:'M15 20v-2c0-5-12-5-12 0v2M9 4a4 4 0 1 0 .05 0M16 5a3.6 3.6 0 0 1 0 7m1 2q5 1 4 6',
    spin:'M4 9a8 8 0 0 1 14-3l2 3m0-5v5h-5M20 15a8 8 0 0 1-14 3l-2-3m0 5v-5h5',
    yes:'m4 12 5 5L20 6',play:'M7 4v16l12-8Z',lock:'M5 10h14v11H5zM8 9V7a4 4 0 0 1 8 0v2m-4 5v3'
  };
  const icon=k=>'<svg aria-hidden="true" class="ar-icon" viewBox="0 0 24 24"><path d="'+strokes[k]+'"/></svg>';


  // Each cover is a small illustration. The same image is used on the workshop stage.
  const sky={
    survivor:['#121d49','#2977aa','#b8f6ff','#0d1a38'],rhythm:['#391854','#9c4383','#ffc3aa','#2a143a'],
    spire:['#41203d','#e57136','#ffe7a4','#2c1d38'],tactics:['#0c3445','#158b92','#bcffe7','#072637'],
    brawl:['#49243e','#c66244','#ffdc87','#251627'],harbor:['#252249','#5c5ca9','#ffe5b6','#191833'],patrol:['#072a44','#29837b','#b2fbd7','#0b2238'],
    tank:['#052043','#147594','#91ffe9','#061d38'],drill:['#1d1842','#5352ba','#b7f0ff','#15142e'],
    mint:['#44213c','#c76f38','#ffe891','#261a34'],dust:['#251544','#804ecb','#ffc0fb','#1a1334'],
    legs:['#382265','#d64d80','#ffe1aa','#251638'],timber:['#12353d','#438476','#ffed9c','#092632'],tribe:['#632733','#e48446','#fff198','#2f1b2b']
  };
  const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const star=(x,y,r)=>'<path transform="translate('+x+' '+y+') scale('+r+')" d="M0-1Q.1-.1 1 0Q.1.1 0 1Q-.1.1-1 0Q-.1-.1 0-1Z"/>';
  const tree=(x,y,s)=>'<path transform="translate('+x+' '+y+') scale('+s+')" d="M-3 0v-10h-21l13-19h-8l14-20h-6L0-75l11 26h-6l14 20h-8l13 19H3V0Z"/>';
  const blade='<path d="M-2 26V-29L0-38 3-29V26H7L0 30-7 26ZM-1 30h2v9h-2Z"/>';
  function cover(id,idx,large=false){
    const [a,b,c,d]=sky[id], ns='ga-'+id+(large?'-l':'-s');
    const gold='#ffe5a0', grad=k=>'url(#'+ns+k+')';
    let seed=idx*87+128;
    const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
    const group=(t,img)=>'<g transform="'+t+'">'+img+'</g>';
    const fill=(ink,v,opacity=1)=>'<g fill="'+ink+'" opacity="'+opacity+'">'+v+'</g>';
    const line=(col,v,w=1)=>'<path d="'+v+'" fill="none" stroke="'+col+'" stroke-width="'+w+'" stroke-linecap="round"/>';
    const dot=(x,y,r,col,opacity=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+col+'" opacity="'+opacity+'"/>';
    const bg='<defs><linearGradient id="'+ns+'g" x2="0" y2="1"><stop stop-color="'+a+'"/><stop offset=".5" stop-color="'+b+'"/><stop offset=".74" stop-color="'+c+'"/><stop offset="1" stop-color="'+d+'"/></linearGradient><radialGradient id="'+ns+'h"><stop stop-color="'+c+'" stop-opacity=".9"/><stop offset="1" stop-color="'+b+'" stop-opacity="0"/></radialGradient></defs>'+
      '<rect width="240" height="150" fill="'+grad('g')+'"/>'+dot(122,63,98,grad('h'),.8)+
      fill('#fff7d8',many(large?100:30,i=>i%10?dot(rnd()*239,rnd()*102,.22+rnd()*.6,'#fafaff',.32+rnd()*.64):star(rnd()*240,5+rnd()*81,rnd()*2+2)))+
      '<g opacity=".54">'+many(17,()=>line(c,'M'+rnd()*233+' '+rnd()*88+'l'+(6+rnd()*22)+' -1',rnd()*.65))+'</g>';
    const mountain=(color,h,alpha)=>'<path opacity="'+alpha+'" fill="'+color+'" d="M0 155V'+h+' '+many(32,i=>'L'+(i*8)+' '+(h+Math.sin(i*.46)*9-rnd()*17+Math.sin(i/10)*7))+'V154Z"/>';
    const glow=(x,y)=>dot(x,y,38,grad('h'),.86);
    const sun=dot(122,62,32,c,.22)+dot(122,62,27,c,.88)+dot(122,62,24,'#fff7ce',.54);
    const tower=(x,y,z)=>group('translate('+x+' '+y+') scale('+z+')',fill(d,'<path d="M-21 10l10-17 3-43-3-6 4-4 7-28 7 28 4 4-3 6L11-7l10 17Z"/>')+line(c,'M-8 -52h16m-15 4h12M-5-36l-1 12M0-39v9',1.5));
    let scenery=sun+mountain(a,93,.55),art='',extra='';
    switch(id){
     case 'survivor':
       scenery+=tower(172,100,.78)+tower(193,99,.48)+tower(44,115,.71);
       art=fill('#fffdf1',group('translate(120 61) rotate(37) scale(1.33)',blade))+fill(d,group('translate(120 61) rotate(-37) scale(1.33)',blade))+
        '<path d="M51 82Q117 143 199 26Q112 126 51 82Z" fill="#affeff"/>'+line('#fff1bf','M37 73Q98 135 202 43M57 37Q130 132 179 80',1.3)+fill('white',star(121,66,10)+star(171,72,5));break;
     case 'rhythm':
       scenery='';art=many(26,i=>{let x=9*i+7,h=5+16*Math.abs(Math.sin(i*.53));return line(c,'M'+x+' '+(71-h)+'v'+h*2,2.5)})+dot(122,62,40,d,.95)+dot(122,62,36,b,.7)+dot(122,62,33,a)+dot(122,62,18,'#ed86a4')+dot(122,62,6,gold)+line('#ffebbd','M152 16h21l-9 25-21 13',4);break;
     case 'spire':
       art=tower(93,114,1.13)+tower(154,110,.87)+tower(63,116,.58)+tower(198,121,.56)+line(gold,'M116 89l27-27-26-23 11-13',2)+fill('white',star(126,26,6));break;
     case 'tactics':
       art=dot(120,59,39,d,.8)+line(c,'M120 18l42 41-42 41-42-41Z M120 11l49 48-49 48-49-48Z',1.3)+fill(gold,star(120,59,27))+fill(d,star(120,59,13))+fill('#efffff',star(79,59,8)+star(161,59,8))+line(gold,'M61 59h37m45 0h37',1.5);break;
     case 'brawl':
       art=fill(d,'<rect x="86" y="28" width="68" height="74" rx="12"/>')+line(gold,'M107 29v-5a13 6 0 0 1 26 0v5',4)+many(12,i=>'<rect x="'+(93+i%3*19)+'" y="'+(35+Math.floor(i/3)*16)+'" width="16" height="14" rx="2" fill="'+['#f29b53','#f29b53','#83e3e6','#f29b53','#b58de7','#83e3e6','#f29b53','#b58de7','#83e3e6','#ffe5a0','#ffe5a0','#ffe5a0'][i]+'"/>');break;
     case 'harbor':
       art=tower(62,104,.69)+tower(85,104,.56)+tower(193,107,.65)+fill(d,'<path d="M91 78q15-3 17-39q0-14 14-14l2-8h6l1 8q13 2 14 19q1 31 17 35Z"/>')+dot(127,80,9,gold)+line(c,'M99 74h55M109 54l4-17M142 51l5 18',2);break;
     case 'patrol':
       art=fill(d,many(6,i=>group('translate('+((i-2.5)*19+120)+' '+(56+Math.abs(i-2.5)*9)+') rotate('+((i-2.5)*11)+')',blade)))+fill('#fffbd4',star(120,61,11));break;
     default:{
       scenery=id==='tank'?'<path fill="#9effec" opacity=".16" d="M91 0h12L33 121H4ZM127 0h36L85 131H48ZM191 0h9l-52 108h-23Z"/>':(sun+mountain(a,93,.32));
       if(id==='tank')extra+=many(39,i=>dot(22+rnd()*210,9+rnd()*107,.4+rnd()*1.8,'#bfffff',.15+rnd()*.55));
       if(id==='timber'||id==='tribe')extra+=fill(d,many(14,i=>tree(i*19,118,i>4&&i<9?.22:.36+rnd()*.63)));
       if(id==='dust'||id==='drill')extra+=fill(c,many(19,i=>group('translate('+rnd()*235+' '+(70+rnd()*36)+') rotate(25)', '<path d="M0 2l-4-13 3-7 5 4 1 10z"/>')),.38);
       const shape=workshopArt(id,c,d);
       art=glow(124,70)+group('translate(119 64)',shape);
     }
    }
    const base=mountain(d,114,.86)+mountain(d,128,1);
    return '<svg class="ar-cover" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+bg+scenery+extra+art+base+fill(c,many(10,()=>star(22+rnd()*201,15+rnd()*98,1+rnd()*2)),.72)+'</svg>';
  }

  function workshopArt(id,c,d){
   const colors=['#21a6c6','#e39745','#a774dc','#e3b35b'];
   const body={
    tank:'<path fill="#ec865d" d="M-29-9Q-11-50 7-8L-14 9Q-4 43 12 12L35 0L65-21Q56-4 64 24L33 10Z"/><path fill="#f9bc6b" d="M-46 2Q-14-41 38 1Q-8 38-46 2Z"/><path fill="#ff7b54" d="M-27-14Q-20-5-23 16L-11 19Q-7 4-14-20L-6-21Q7-5 4 18L19 12Q18 0 8-17L15-14L29 7L37 0Q0-36-27-14Z"/><path fill="#ffeabf" d="M-45 4Q-6 20 36 2Q-10 38-45 4Z"/><circle cx="-33" cy="0" r="3.5" fill="#302342"/><circle cx="-34" cy="-1" r="1" fill="white"/><path fill="#eb704b" d="M-8-1L10-10Q20 7-4 7Z"/>',
    drill:'<g transform="rotate(-35)"><rect x="-24" y="-37" width="48" height="40" rx="8" fill="#5565a1" stroke="#1d2549" stroke-width="3"/><path fill="#89ebff" d="M-18-33h33l6 12H-18Z"/><path fill="#f2a14e" d="M-23-17h46V1h-46Z"/><path fill="#bff3ff" d="M-24 4h48L0 48Z"/><path stroke="#4979a9" stroke-width="5" d="M-20 13L20 7M-13 23L14 18M-6 34l13-3"/></g>',
    mint:'<g transform="rotate(-14)"><circle cx="0" cy="4" r="39" fill="#9e4318"/><circle r="39" fill="#ffe7a0"/><circle r="33" fill="#d37823" stroke="#eda442" stroke-width="5"/><circle cy="1" r="30" fill="#fda734"/><path fill="#fff4b7" d="M0-25L7-7 23 0 7 7 0 25-7 7-23 0-7-7Z"/></g>',
    dust:'<g fill="#4a3880" stroke="#b9a5ff" stroke-width="1"><path d="M0-46 45-21 45 22 0 45-45 22-45-21Z"/><path fill="#9c6aea" d="M-45-21 0 3 45-21 0-46Z"/><path fill="#51a7e8" d="M0 3 45-21 45 22 0 45Z"/></g>'+many(24,i=>'<rect x="'+(i%6*6-40)+'" y="'+(Math.floor(i/6)*7+i%6*3-8)+'" width="5" height="6" fill="'+(i%3===0?'#f6c4ff':'#c188fc')+'"/>')+'<path fill="#ffd7fb" d="M-15-16l12-23 9 14-6 19zm21-1 16-16 4 13L9-6Z"/>',
    legs:'<path d="M-28 9l-12 22h-16M23 7l12 25h20" fill="none" stroke="#ffebc4" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><g transform="rotate(-9)"><rect x="-36" y="-23" width="72" height="42" rx="12" fill="#fc776b"/><path fill="#ffe998" d="M-28-23l4-10H5l6 10Z"/><rect x="-30" y="-17" width="60" height="30" rx="8" fill="#241e48"/><path d="M5-11V5m12-16V5" stroke="#9ffff1" stroke-width="6"/></g>',
    timber:'<path fill="#8f5134" d="M-46-14h70V7h-70Z"/><circle cx="-34" cy="-8" r="13" fill="#edba65"/><circle cx="-32" cy="-28" r="12" fill="#f7c771"/><circle cx="-12" cy="-11" r="12" fill="#ec9b4c"/><path fill="#f8b854" d="M-50-3H9v-28h26L50-6v25h-100Z"/><path fill="#235065" d="M16-25H32L43-7H16Z"/><path stroke="#bc5835" stroke-width="5" d="M-50 4H8M-50 13H7"/>'+[-32,-6,32].map(x=>'<circle cx="'+x+'" cy="20" r="14" fill="#102133"/><circle cx="'+x+'" cy="20" r="7" fill="#94b5bc"/>').join(''),
    tribe:'<path fill="none" d="M-16-24v-9q0-20 32 0v10" stroke="#512e27" stroke-width="8"/><rect x="-38" y="-30" width="76" height="68" rx="11" fill="#6c3056"/><rect x="-33" y="-26" width="66" height="59" rx="9" fill="#bf5a37"/><path fill="#ed8549" d="M-38-15Q-38-34-19-33H22Q38-32 38-12V2L0 12-38 2Z"/><path fill="#ffe7a4" d="M-23-17h9v40h-9Zm37 0h9v40h-9Z"/><path fill="#fff4a9" d="M0-13L12 2 0 16-12 2Z"/>'
   };
   return '<ellipse cy="42" rx="51" ry="5" fill="'+d+'" opacity=".37"/><g class="ar-object">'+body[id]+'</g>'+[[-59,-13],[39,-35],[56,24],[-40,38]].map(([x,y],i)=>'<g fill="'+c+'">'+star(x,y,i%2?3.3:5)+'</g>').join('');
  }
  const markup=`
   <header class="ar-top">
    <div class="ar-top-left">
     <button type="button" id="v38aBtnClose" title="返回终端  Esc" aria-label="返回终端">${icon('back')}<span>终端</span></button>
     <button type="button" id="v38aBtnBack" hidden>${icon('back')}大厅</button>
     <i></i><div><h2 id="v38aHeadTitle">星海游乐场</h2><small id="v38aHeadSub" hidden></small></div>
    </div>
    <nav id="arSections" aria-label="游戏分类">
      <button type="button" data-section="action" aria-pressed="true">${icon('battle')}演武挑战</button>
      <button type="button" data-section="workshop" aria-pressed="false">${icon('casual')}休闲工坊</button><button type="button" id="tsArcadeHall" title="走进星海长廊" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V10a8 8 0 0 1 16 0v11H4Z M8 21V11a4 4 0 0 1 8 0v10M2 21h20 M11 3v2 M2 12h5m10 0h5"/></svg>星海长廊</button>
    </nav>
    <div class="v38a-rtabs" id="v38aRunTabs" hidden></div>
    <div class="ar-top-right">
     <span class="ar-coins" title="辉晶余额">${icon('gem')}<b id="v38aCrysCount">0</b></span>
     <span class="v38a-pier-status" id="v38aPierStatus" hidden></span><button type="button" id="v38aBtnPierPause" hidden>暂停</button>
     <button type="button" id="v38aBtnAudio"></button>
     <button type="button" id="v38aBtnJuice"></button>
    </div>
   </header>
   <div id="v38aLobbyPane" class="ar-scene">
    <canvas aria-hidden="true" id="v38aLobbyCv"></canvas>
    <div id="arStudioArt" aria-hidden="true"></div>
    <div class="ar-shade"></div>
    <section class="ar-info" aria-live="polite">
      <div id="v38aBSub"></div>
      <h1 id="v38aBTitle"></h1>
      <p id="arSynopsis"></p>
      <div class="ar-insights"><span id="v38aBRec"></span><button id="arRules" type="button">${icon('book')}玩法说明</button></div>
      <div id="v38aBOpts" role="group" aria-label="挑战模式"></div>
      <div class="ar-enter"><button type="button" id="v38aBtnGo"></button><button type="button" id="arSetup">${icon('team')}出战整备</button></div>
    </section>
    <div id="arSceneTools">
      <button type="button" id="v38aBtnStageBg"></button>
      <button type="button" id="arShowPose">${icon('play')}动作预览</button>
    </div>
    <div id="arCast">
      <button type="button" data-crew="-1" aria-label="上一位角色">${icon('left')}</button>
      <button type="button" id="arIdentity" title="选择出战角色"><img id="arPortrait" alt=""><span id="v38aHeroTag"></span></button>
      <button type="button" data-crew="1" aria-label="下一位角色">${icon('right')}</button>
    </div>
    <button id="arEndPose" type="button" hidden>${icon('close')}退出预览</button>
   </div>
   <nav id="v38aModeDeck" class="ar-deck" aria-label="演武游戏"></nav>
   <nav id="v38aPierStrip" class="ar-deck" aria-label="工坊游戏" hidden></nav>
   <div id="arShade" hidden>
     <section id="arDrawer" role="dialog" aria-modal="true" aria-labelledby="arDrawerName">
       <header><h2 id="arDrawerName"></h2><button type="button" id="arDismiss" title="关闭" aria-label="关闭">${icon('close')}</button></header>
       <nav id="arKitTabs" aria-label="整备分类"><button data-kit="crew">出战角色</button><button data-kit="loadout">佩刀与赐福</button></nav>
       <div id="arKitBody">
        <section data-body="crew"><div id="arPair" role="group" aria-label="选择队员位置" hidden><button type="button" data-seat="0"></button><button type="button" data-seat="1"></button></div><div id="arCrewInfo"></div><div id="v38aHeroBar"></div><div class="ar-help" id="arPickHint"></div></section>
        <section data-body="loadout"><h3>佩刀外观</h3><div id="v38aWeaponStrip"></div><h3>星轨赐福</h3><div id="v38aBlessBar"><span hidden></span></div><p class="ar-help" id="arTip"></p></section>
        <section data-body="poses"><div id="v38aPoseBar"></div><span id="v38aPoseTag" hidden></span></section>
        <section data-body="guide"><p id="v38aBFeats"></p><div id="v38aBCtrl"></div><p id="v38aTalentPill"></p></section>
       </div>
       <button type="button" id="arDone">完成 ${icon('yes')}</button>
     </section>
   </div>`;
  return {info,icon,markup,cover,sky};
})();
