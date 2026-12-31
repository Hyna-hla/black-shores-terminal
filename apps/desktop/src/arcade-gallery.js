'use strict';
// The launcher uses a shared scene, a selection rail and an optional setup sheet.
window.ArcadeGallery = (() => {
  const info={
    tavern:['盲杯对弈','从「恋爱剧情」选一位来客。五位来客各有六夜故事，每个结局都会收到不同的第七夜邀约。','剧情中输赢都能继续，听见两次私语，第六夜可多选一种回答。在第七夜拼留言、挂灯签或叩窗，选好后确认。单席再见，完成她的新约定还能多听一句。每位来客独立续存。自由酒局里，醉意先满 6 点的一方落败。自饮清露可再行动。碰杯时先选自己的杯子，再选她的杯子，确认前可以对调。达成「本席约定」可额外查验一次并收藏专属信物；根据桌边小叙与羁绊深浅，胜负落幕时将展映五位来客三阶亲密度哥特画框终局 CG，手记「终幕画廊」与「窗边剧场」随时回看。「杯中幻夜」可五夜连播。「灯下残局」会保留你暂存的酒局。',[['← / →','翻阅剧情'],['1 / 2 / 3','选取盲杯'],['E','查验'],['D / R','自饮 / 递给她'],['C / X','发起或确认碰杯 / 对调'],['Space','按住快进 / 推进终幕'],['H / F','观景 / 宽幕切换'],['Esc','取消选杯 / 暂停 / 跳过终幕']]],
    blackice:['雨夜牌局','在霓虹雨夜中打出一手好牌。打磨破甲技巧，或去六门试炼里挑选强化，挑战限手通关。','按回车发牌，决定看牌还是闷跟。手动完成牌局可积攒印记，集齐五枚后领取奖励。自由牌局和六门试炼分别保存。',[['Enter','发牌 / 主操作'],['1','看牌'],['2','跟注'],['3 / 4','加注'],['5 / 6','比牌 / 全押'],['F','弃牌']]],
    pachinko:['物理弹珠','瞄准机关，让弹珠穿过磁极、传送环和旋转装甲。一路深入井底，或用有限的弹珠挑战八项试炼。','左右微调落点，观察弹珠被撞偏的轨迹。看准闸门开启的瞬间连续放珠，能量攒满后引爆狂热。主局进度与试炼成绩分别保存。',[['Z','按住连续放珠'],['← / →','移动发射器'],['↑ / ↓','切换楼层'],['E','释放技能'],['F','引爆狂热'],['P','局内暂停']]],
    road:['横版生存','在暮色中守住公路。瞄准薄弱处，绕开尸群，在休整时购买武器、合成配件。','停步点射可以缩小散布。迅捷丧尸会绕行，重型丧尸会砸毁路障。配件三合一升品，强化会保留。生存进度按天保存。',[['WASD','移动换道'],['鼠标左键','按住连射'],['Q / E','换枪 / 近战'],['R / 空格','换弹 / 脚踢'],['1 – 4','道具，回车投放'],['Esc / F','暂停 / 切换大画面']]],
    spaceport:['星港经营 · Roguelike','从地月轨道建起第一座发射场。调配物资、把握发射窗口，让航线一路延伸到比邻星。',
      '先看底部的库存和单次发射需求。三项物资备齐、转运和整备完成后就能点火。在绿色窗口内发射可增加收益，连续命中还有额外奖励。切到轨道视图，点选站点查看需要升级的设施。',
      [['点击 / Space','点火发射'],['G','切换基地与轨道视图'],['拖动星球','旋转轨道视图'],['点击站点','检视并升级设施'],['P / M','暂停 / 切换声音']]],
    sisyphus:['神话动作 · Roguelike','迎着神罚把巨石推上山巅。踩准节拍借力反震，向十五位山神逐一讨回旧债。',
      '点按起步，白针进入金区时再推一次，速度更快，也更省力。落石或山神来袭时，等「现在借势」亮起再格挡。精准反震能回气、加速，还能击破护盾。',
      [['点击 / Space / D','推石，长按可稳定推行'],['J / A / ←','格挡，抓准时机借势反震'],['K / W / Shift','冲刺，避开落石']]],
    frontier:['多级火箭 · Roguelike','点燃第一节火箭，在推力耗尽前精准分离。穿过冰巨星的环带，向暗星云深处的奇点进发。',
      '点火后，每一级的白针只从左向右移动一次。在蓝区分离可精准增推，金区能触发刀锋分离。连续命中会放大冲量，错过右端则会过热返航。遇到轨道异常时，选一枚模组继续飞行。',
      [['点击 / Space','点火，飞行中再次按下分离'],['1 / 2 / 3','选择轨道异常模组'],['装配台','配置引擎，保存三套方案'],['P','暂停飞行']]],
    breeze:['3D 海岛建造','在浅海铺一条小径，沿岸盖起白墙红瓦的小屋。等商船靠岸，或在落樱和珊瑚之间散步。',
      '把相邻建筑搭配起来，让小岛更繁荣。商船靠岸时可以挑选图纸，扬帆后还能保留珍藏图纸、明信片和图鉴。想慢慢布置一座岛，也可以切到自由创作。',
      [['拖动 / 滚轮','旋转视角 / 缩放'],['右键拖动','平移视角'],['点选建筑','移动、改色或拆除'],['拖动铺路','连续铺设道路'],['方向键 / E','漫步时移动 / 互动'],['Esc','逐层返回']]],
    zombie:['3D 战术防线','暮色压向营地，探照灯扫过林梢。调配补给，架起交叉火力，守住防线直到第十波撤离。',
      '防线会自动射击最近的敌人。点击目标集中火力，用榴弹清理密集的尸群。首领脚下出现蓄力红圈时，用脉冲打断它。守住十波即可撤离，用勋章升级永久科技。',
      [['点击敌人','集中火力'],['Q / E','投掷榴弹 / 释放脉冲'],['拖动 / 滚轮','转动镜头 / 缩放'],['R','镜头复位'],['Space / Esc','暂停 / 收起面板']]],
    pizza:['3D 窑烤经营','窑火正旺，第一批客人已经落座。从揉面到出炉，安排好六道工序，把街角小店开到海边。',
      '主厨会自动做完一整张披萨。观察六道工序，点亮起的那一步就能帮忙。等到窑烤末段再出手，可获得精准出炉奖励。留意客人的耐心，优先安排快要超时的订单。',
      [['点击工序 / Space','协助制作，窑烤末段可精准出炉'],['点击订单','调整尚未接单的先后顺序'],['经营手账','升级工位、雇用帮厨和拓店'],['拖动 / 滚轮','旋转视角 / 缩放'],['C / R / M','赏景 / 镜头复位 / 静音']]],
    survivor:['动作生存','挡住涌上堤岸的守卫，击倒两位首领。','收集晶簇提升等级，靠近星碑可以占领。升级时选择适合当前局势的强化。',[['WASD','移动'],['左键','指向斩击'],['Q','角色技能'],['空格','闪避'],['E','奥义']],['标准讨伐','无尽狂潮']],
    rhythm:['节奏挑战','跟着潮声，在音符抵达判定线时出剑。接住首领的重击，守住连击。','看准上、下两条轨道。连击达到 15 次后会进入狂热状态，拼刀段注意观察长条。',[['D / J','上轨斩击'],['F / K','下轨突刺'],['空格','拼刀']],['晴岚夜曲','沉钟幻想曲','黑金莫比乌斯']],
    spire:['双塔竞速','用剑刃在塔壁搭起落脚点。踩准时机跳到对面，避开落星。','落脚点的时机决定攀升速度。留意双塔两侧的金币，切换塔壁还能躲开迎面落下的陨石。',[['空格 / 左键','投掷剑刃'],['A / D','切换塔壁'],['右键','切换塔壁']],['十二层竞速','无尽天梯']],
    tactics:['回合策略','两名角色轮流出招。击破敌人的韧性，打断蓄力，在反击前释放终结技。','普攻回复 1 点共享战技点，战技消耗 1 点。白条清空后，敌人会推迟行动并承受额外伤害。能量蓄满后，可在己方回合插入终结技，不占用当次行动。精英连战中，击退第一波后会恢复部分生命。',[['点击 / ← →','切换目标'],['Q','普攻'],['E','战技'],['1 / 2','对应队员终结技'],['R','当前角色终结技']],['海港遭遇','精英连战']],
    brawl:['策略布阵','把不同形状的装备拼进背包。相邻的武器会共鸣，排好阵再开战。','商店每轮都有新选择。能放下的空位有限，试试旋转装备，或使用自动摆放。',[['左键','选择装备与位置'],['R','旋转装备'],['开战','开始本轮对决']],['五轮锦标赛','守港大师赛']],
    harbor:['横版动作','穿过沉钟下的三片战区。用突刺击碎护甲，趁巨像失衡时打出连招。','护甲耗尽时敌人更容易受伤。金圈收紧时闪避可以重置突刺，留出反击的机会。',[['WASD','移动'],['J','连斩'],['K','破甲突刺'],['空格','闪避'],['L / E','终式']],['三战区突围','首领直讨']],
    patrol:['海岛巡游','带着六把飞剑越过海岸。击碎沿路的潮晶，迎战岛上的守卫。','飞剑会自动攻击。收集红色和绿色潮晶，分别提高本局的攻击力与生命上限。',[['WASD / 鼠标','移动'],['空格','闪身反击'],['J','飞剑齐射']],['风铃岬','沉月台']],
    tank:['生态造景','从一尾小鱼开始，亲手布置一片水下世界，观察鱼群穿过水草。'],
    drill:['地下探索','沿矿层向下开掘，刷新每颗星球的深度纪录。蓝晶可以补充燃料，也能让钻头短时超频。','每次出舱穿过 10%、25%、50%、75% 深度和击碎星核各得一枚印记。单次采到三颗蓝晶再得一枚。返航后查看资源仓、出售矿物，再升级燃料舱。',[['A / D','横移'],['W','加力钻进'],['鼠标','按住指向钻进'],['返航整备','保存矿物并返回天赋树']]],
    mint:['合成经营','凑齐两枚同级硬币合成新币。挑战 30 秒冲压，跟着中线练准度、刷新连击。','手动合成一次得一枚印记。冲压挑战中，硬币靠近黄线时按对应按键，结束后每命中八枚得一枚印记。八连击可以点亮鱼缸金章。',[['A / S / D','左、中、右冲压'],['添加硬币','投放新硬币'],['合并','优先合成最高等级的一对']]],
    dust:['自由实验','把砂砾、水和盐放进同一个立体沙盒，看它们如何沉积、结晶。'],
    legs:['手绘竞速','画出机械腿的轮廓，让小车翻越陡坡。卡住时就换一种画法。'],
    timber:['林场经营','伐木、装车、送货。为林场调度重卡，完成一笔笔运输委托。'],
    tribe:['背包策略','选择适合下一波敌人的装备，利用相邻格子组合出更强的阵容。'],
    cabin:['团子家园','十位团子住进错层暖木宅。摸摸它们，陪它们追球，或一起在露台荡秋千。',
      '点头像找到团子，再点一块空地让它走过去。想把它抱到家具上，按住拖动，等落点光圈出现再松手。选中「羽毛棒」后，把羽毛移到团子头顶，等它跳起来扑中。',
      [['轻点团子','摸摸它，查看心情'],['按住拖动','抱起团子，松手放下'],['左键 / 右键拖动','旋转 / 平移视角'],['滚轮 / R','缩放 / 回到全景'],['H / Esc','隐藏界面 / 返回']]],
    wall60:['3D 越狱掘进','从一双拳套开始，凿穿六十米厚的巨墙。收集碎砖升级装备，在三面墙里找出藏着出口的那一条路。',
      '先用拳套击碎砖块，再把碎砖吸进粉碎机换取金币。去商店升级工具，遇到坚硬岩层就用炸药或激光钻。三面墙里只有一条出路，记得打开雷达查看挖掘进度。',
      [['左键 / 长按','挥拳掘壁 / 持续钻进'],['WASD / Space','移动 / 跳跃'],['1 – 4 / 滚轮','切换拳套、吸尘器、炸药和激光钻'],['B 或 Q / M','商店 / 三面巨墙雷达'],['H / E / F','往返挖掘点 / 交互 / 吹尘'],['T / P','转盘 / 设置']]],
    catomino:['3D 拼图解压','挑战装箱可以撤销、看提示，或试试每日一箱。选「互动版」可以轻抚猫耳、看它眨眼，再把猫咪抱进纸箱。','内置 11 道经典立体装箱关卡、每日更新的「每日一箱」以及原片彩蛋短剧。拎起猫咪可体验物理悬挂与划水爪，贴近相邻猫猫会弯折推挤；支持撤销、提示与分关自动记忆进度，装满后可来回抚摸撸出呼噜与爱心。',[['左键拖拽','拎起与摆放液体猫咪'],['单击 / 右键 / R','旋转猫咪朝向'],['Z / H','撤销上一步 · 获取装箱提示'],['顶部节点栏','自由切换 11 关与每日一箱'],['纯净模式','隐藏界面专注撸猫']]],
    overdrive:['第一人称射击','穿越 10 个战区，打通 60 关远征。自由搭配 22 项强化，保存 3 套配装，另有 7 种自由玩法。','按住 Tab 查看计分板。M 打开或收起战术地图，占点时沿青色箭头前进。击杀或占点传输信号，每段存档。紫标发令前打头、击杀或干扰，可抢断并提升射速。狙击红线可横移躲开或打头中断。首领开盾时进蓝圈。',[['WASD / Shift / C','移动 / 疾跑，跑动后按 C 滑铲'],['左键 / 右键','射击 / 瞄准'],['R / F','换弹，进入绿区再按 R 加速 / 检视'],['数字键 / 滚轮','切枪，远征按 1–3 选强化'],['靶场 B / Tab','切换配装 / 对比弹着，身后有试射墙'],['靶场 9 / 0 / T','调穿墙 / 抢断练习 / 重置'],['G / H','按住预瞄，松开投掷 / 切换战术装备'],['V / E','轻击，长按重击 / 子弹时间'],['空格 / Q','跳跃 / 传送'],['Tab / M','按住查看计分板 / 开关战术地图'],['B / P','强化 / 暂停'],['Esc','返回大厅，再按一次回游乐场']]]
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
    yes:'m4 12 5 5L20 6',play:'M7 4v16l12-8Z',lock:'M5 10h14v11H5zM8 9V7a4 4 0 0 1 8 0v2m-4 5v3',
    cube:'M12 2.5 20.5 7v10L12 21.5 3.5 17V7ZM12 2.5V12m0 0 8.5-5M12 12 3.5 7m8.5 5v9.5'
  };
  const icon=k=>'<svg aria-hidden="true" class="ar-icon" viewBox="0 0 24 24"><path d="'+strokes[k]+'"/></svg>';


  // Each cover is a small illustration. The same image is used on the workshop stage.
  const sky={
    tavern:['#160e20','#4a243b','#f0c078','#110b19'],
    blackice:['#072136','#075665','#f2c379','#081021'],
    pachinko:['#171335','#392586','#74e8fc','#0c102d'],
    road:['#321f42','#dd6846','#ffce78','#171329'],
    survivor:['#121d49','#2977aa','#b8f6ff','#0d1a38'],rhythm:['#391854','#9c4383','#ffc3aa','#2a143a'],
    spire:['#41203d','#e57136','#ffe7a4','#2c1d38'],tactics:['#0c3445','#158b92','#bcffe7','#072637'],
    brawl:['#49243e','#c66244','#ffdc87','#251627'],harbor:['#252249','#5c5ca9','#ffe5b6','#191833'],patrol:['#072a44','#29837b','#b2fbd7','#0b2238'],
    tank:['#052043','#147594','#91ffe9','#061d38'],drill:['#1d1842','#5352ba','#b7f0ff','#15142e'],
    mint:['#44213c','#c76f38','#ffe891','#261a34'],dust:['#251544','#804ecb','#ffc0fb','#1a1334'],
    legs:['#382265','#d64d80','#ffe1aa','#251638'],timber:['#12353d','#438476','#ffed9c','#092632'],tribe:['#632733','#e48446','#fff198','#2f1b2b'],
    spaceport:['#0a1a36','#1d5284','#7fd8ff','#071124'],sisyphus:['#2b1b15','#995332','#f5c67a','#18100d'],frontier:['#091727','#19556e','#9ef5e8','#050d19'],breeze:['#2c7b96','#66c6c4','#fdf6e3','#194557'],
    cabin:['#261b18','#b77242','#ffe0a6','#191311'],wall60:['#211218','#a94028','#ffb86b','#140c11'],catomino:['#153f2f','#4ca853','#fff1aa','#10281e'],zombie:['#161f1a','#355243','#c4d97a','#0d1411'],pizza:['#2a1510','#9e4326','#f7c97e','#1a0d0a'],overdrive:['#08131e','#1d4655','#d4ff36','#07131d']
  };
  const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const star=(x,y,r)=>'<path transform="translate('+x+' '+y+') scale('+r+')" d="M0-1Q.1-.1 1 0Q.1.1 0 1Q-.1.1-1 0Q-.1-.1 0-1Z"/>';
  const tree=(x,y,s)=>'<path transform="translate('+x+' '+y+') scale('+s+')" d="M-3 0v-10h-21l13-19h-8l14-20h-6L0-75l11 26h-6l14 20h-8l13 19H3V0Z"/>';
  const blade='<path d="M-2 26V-29L0-38 3-29V26H7L0 30-7 26ZM-1 30h2v9h-2Z"/>';
  function nightCover(id,large,ns){
    const card=id==='blackice';
    const paint=k=>'url(#'+ns+k+')',hot=card?'#f7c576':'#ff8365',neon=card?'#52ebdd':'#68e5ff';
    const bg=card?'#064752':'#362283';
    let svg='<svg xmlns="http://www.w3.org/2000/svg" class="ar-cover" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>'+
      '<linearGradient id="'+ns+'bg" x2=".8" y2="1"><stop stop-color="#071322"/><stop offset=".55" stop-color="'+bg+'"/><stop offset="1" stop-color="#060c21"/></linearGradient>'+
      '<linearGradient id="'+ns+'foil" x2=".55" y2="1"><stop stop-color="#fff6d6"/><stop offset=".58" stop-color="#efd5aa"/><stop offset="1" stop-color="#c17765"/></linearGradient>'+
      '<radialGradient id="'+ns+'orb" cx=".3" cy=".21" r=".84"><stop stop-color="#fff"/><stop offset=".19" stop-color="#ffeff7"/><stop offset=".43" stop-color="#6cebff"/><stop offset=".73" stop-color="#2270ce"/><stop offset="1" stop-color="#193060"/></radialGradient>'+
      '<radialGradient id="'+ns+'light"><stop stop-color="'+neon+'" stop-opacity=".5"/><stop offset="1" stop-color="'+neon+'" stop-opacity="0"/></radialGradient></defs>'+
      '<path fill="'+paint('bg')+'" d="M0 0h240v150H0z"/><circle cx="134" cy="71" r="88" fill="'+paint('light')+'"/>';
    for(let i=0;i<25;i++){
      const x=10*i,y=27+i*29%54;
      svg+='<g opacity=".54"><rect fill="#091427" x="'+x+'" y="'+y+'" width="12" height="140"/><path stroke="'+(i%3?neon:hot)+'" stroke-width="1.2" stroke-dasharray="4 3" d="M'+(x+4)+' '+(y+2)+'v26"/></g>';
    }
    const cx=large?127:120;
    svg+='<g transform="translate('+cx+' '+(large?76:69)+') scale('+(large?1:.88)+')">';
    if(card){
      svg+='<path d="M-140 10Q0 75 140 5V95H-140Z" fill="#0d5559" stroke="#d89748" stroke-width="2"/><path d="M-135 19Q10 82 142 12" fill="none" stroke="#7dd9ca" stroke-width=".65"/>';
      for(const [dx,deg,top,col,symbol] of [[-22,-29,-1,'#b22838','M0 12L-11-1C-17-13-3-16 0-8C4-16 17-13 11-1Z'],[24,27,0,'#c03634','M0-15L11 0L0 15L-11 0Z'],[0,-3,-9,'#122a39','M0-15C-6-7-15-3-13 5Q-10 12-2 6L-5 13H5L2 6C17 14 17 0 8-7Z']]){
        svg+='<g transform="translate('+dx+' '+top+') rotate('+deg+')"><rect x="-23" y="-34" width="50" height="76" rx="5" fill="#031023" opacity=".76"/><rect x="-25" y="-38" width="50" height="76" rx="4" fill="'+paint('foil')+'" stroke="#fff0ba"/><rect x="-22" y="-35" width="44" height="70" rx="3" stroke="#925135" stroke-width=".65" fill="none"/><g fill="'+col+'"><path d="'+symbol+'"/><path d="'+symbol+'" transform="rotate(180) translate(-16 -18) scale(.28)"/><path d="M-19-24L-16-32L-13-24M-18-27H-14" fill="none" stroke="'+col+'" stroke-width="1.4"/><path d="'+symbol+'" transform="translate(-16 -18) scale(.28)"/></g></g>';
      }
      for(const [u,v,n] of [[-46,43,3],[43,36,4],[59,45,2]]){
        for(let k=0;k<n;k++)svg+='<g transform="translate('+u+' '+(v-k*4)+')"><ellipse cy="2" rx="13" ry="5" fill="#712636"/><ellipse rx="13" ry="5" fill="#d44c42" stroke="#ffd590" stroke-dasharray="4 4" stroke-width="2"/><ellipse rx="8" ry="3" fill="#9f3139" stroke="#ffb06c"/></g>';
      }
    }else{
      svg+='<circle cy="-11" r="46" fill="#ff8361"/><path fill="#522566" d="M-39 6H39V9H-39ZM-42-1H42V1H-42ZM-46-7H46V-5H-46Z"/><path fill="#110f34" stroke="#57e8fb" stroke-width="2" d="M-52 74L-69-22L-56-44L-47-35L-40 10L-15 36H15L40 10L47-35L56-44L69-22L52 74Z"/>';
      for(const d of [-1,1])svg+='<g transform="scale('+d+' 1)"><path d="M55 58L62-19L55-29L49 8L24 39" stroke="#f1569d" stroke-width="5" fill="none"/><path d="M22 44L47 25L45 44L24 53Z" fill="#ffae57" stroke="#fff1a8"/><path d="M30 15L48-14" stroke="#fff1e2" stroke-width="1.8"/></g>';
      svg+='<path d="M-32-47Q51-38 7 5" fill="none" stroke="#ffcf9b" stroke-width="4" stroke-linecap="round"/><path d="M-28-55Q54-47 17-5" fill="none" stroke="#fff0a3" stroke-width="1.2"/>';
      for(let j=0;j<3;j++)for(let i=-2;i<=2;i++)svg+='<circle cx="'+(i*17+(j%2)*7)+'" cy="'+(16+j*13)+'" r="2.5" fill="'+(j%2?hot:neon)+'" stroke="#fff8e1" stroke-width=".8"/>';
      svg+='<circle cy="-3" r="18" fill="#0f3166"/><circle cy="-6" r="17" fill="'+paint('orb')+'" stroke="#affaff" stroke-width="1.6"/><path d="M-11-10Q-10-15-5-16" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>';
    }
    svg+='<g fill="#fff5bc">';
    for(const [x,y,r] of [[-53,-34,4],[30,-41,3],[ -62,12,2.6],[51,-8,4],[22,27,2]])svg+=star(x,y,r);
    return svg+'</g></g></svg>';
  }

  // Illustrated scenes for the 3D studio and the three workshop campaigns.
  const posterScenes = {
    timber: logging,
    tribe: expedition,
    dust: sandbox,
    legs: runner,
    tank: reef,
    drill: bore,
    mint: mintworks,
    zombie: outpost,
    pizza: pizzeria,
    cabin: lodge,
    wall60: breach,
    catomino: cats,
    breeze: island,
    spaceport, sisyphus, frontier,
  };

  function sceneCover(id, ns, large) {
    const [night, mid, light, ink] = sky[id];
    const paint = name => `url(#${ns}${name})`;
    let defs = '';
    // Keep the focal point near the middle of the 360 × 220 canvas for narrower cards.
    function gradient(name, colors, axis = 'x2="0" y2="1"') {
      const tag = axis === 'halo' ? 'radialGradient' : 'linearGradient';
      const stops = colors.map((stop, i) => {
        const [color, opacity = 1, offset = i / (colors.length - 1)] = Array.isArray(stop) ? stop : [stop];
        return `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`;
      }).join('');
      defs += `<${tag} id="${ns}${name}" ${axis === 'halo' ? '' : axis}>${stops}</${tag}>`;
      return paint(name);
    }
    const p = (fill, d, opacity = 1) => `<path fill="${fill}" d="${d}" opacity="${opacity}"/>`;
    const stroke = (color, width, d, opacity = 1) =>
      `<path fill="none" d="${d}" stroke="${color}" stroke-width="${width}" opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const oval = (x,y,rx,ry,fill,opacity = 1) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${opacity}"/>`;
    const dot = (x,y,r,color,alpha) => oval(x,y,r,r,color,alpha);
    const rect = (x,y,w,h,fill,r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
    const group = (t,content) => `<g transform="${t}">${content}</g>`;
    const at = (x,y,content,scale = 1) => group(`translate(${x} ${y}) scale(${scale})`,content);
    const skyFill = gradient('sky',[night, [mid,1,.44], [light,1,.73], ink]);
    const glow = gradient('light',[[light,.84],[light,.29],[light,0]],'halo');
    const haze = gradient('haze',[[light,0],[light,.35],[light,0]]);
    const shade = gradient('ground',[[ink,0],[ink,.8],ink]);
    const hills = (color,y,amp,phase = 0) => p(color,`M0 226V${y}` + many(37,i =>
      `L${i*10} ${Math.round(y + amp*(.54*Math.sin(i*.54+phase)+.32*Math.sin(i*1.23)+.14*Math.sin(i*3.4)))}`) + 'V226Z');
    const glints = (color,n,y,h) => `<g fill="${color}">` + many(large ? n : Math.ceil(n/3),i => {
      const x = (i*79+13)%352, cy = y+(i*i*13+37*i+4)%h;
      return i%9 ? dot(x,cy,(i%4+1)*.21,color,.35+(i%6)*.1) : star(x,cy,1.6+i%4);
    }) + '</g>';
    const d = {night, mid, light, ink, gradient, glow, haze, shade, p, stroke, oval, dot, rect, group, at, hills, glints, large};
    const scene = posterScenes[id](d);
    return `<svg xmlns="http://www.w3.org/2000/svg" class="ar-cover" data-poster="${id}" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>${defs}</defs>${rect(0,0,360,220,skyFill)}${scene}</svg>`;
  }

  function outpost({ink, light, gradient, glow, haze, shade, p, stroke, oval, dot, rect, group, at, hills, glints}) {
    const beam = gradient('lamp',[['#f8f9a2',0],['#ffe898',.14],['#fff8ac',.79]],'x1="0" x2="1" y1=".65" y2=".35"');
    const moon = gradient('moon',['#faf3af','#acbf69']);
    const forest = (y,color,n,s) => `<g fill="${color}">` + many(n,i =>
      tree(Math.round(i*370/(n-1)),Math.round(y+Math.sin(i*1.7)*5),(s*(.34+(i*7%13)/16)).toFixed(3))) + '</g>';
    const mast = at(243,48,
      stroke('#14241f',3,'M-11 17l-7 93m29-93 7 93M-16 85H16M-13 55H13') +
      stroke('#253a2f',1.7,'M-11 24l25 31-30 30 32 25M11 24l-25 31 30 30-32 25') +
      stroke('#86916b',.8,'M-12 24l-6 84M-15 84H15M-12 54H12M-6 25v80m6-80v80') +
      many(12,i=>rect(-6,29+i*6,6,.9,'#495d47')) +
      p('#16251e','M-16 1H16V22H-16ZM-23 21H23L21 25H-21Z') +
      p('#3d5942','M-17 12H9V21H-17Z') +
      p('#0a1615','M-22 1l8-6h27l9 6v2h-44z') +
      p('#718064','M-22 0l8-6h27L9 0Z') +
      stroke('#abb375',.65,'M-22 0H9M-16 12H8M-21 21H16') +
      many(4,i=>rect(-14+5.3*i,4,4,6,i===3?'#9caf66':'#ffe78c')) +
      rect(9,4,5,6,'#6e7749') +
      stroke('#17221e',1,'M-21 21v-7h42v7M-3 14v7M8 14v7M7-5v-16m5 16v-9M3-15h8') +
      dot(7,-21,1.6,'#ff7253')+dot(7,-21,6,glow,.47));
    const barrier = (x,y,s) => at(x,y,
      p('#566348','M-1 0H41L39-4V-9H2V-4Z') + p('#262f26','M-1 0H41L39-4H2Z') +
      rect(2,-9,37,4,'#161f1b') + many(5,i=>p('#e2bb56',`M${3+i*7}-5l3-4h3l-3 4z`)) +
      stroke('#bdc27c',.55,'M2-9H39'),s);
    const walker = (x,y,s) => at(x,y,
      p('#0e1918','M-3-25l2-3 5 1 1 5-3 2 4 2 4 6 9-2 1 2-10 4-5-3 1 6-1 9 3 7H4L0 3v-4l-4 4-2 7h-4l3-11 4-5-2-9-5 4-6 1v-2l6-3 4-5 5-1Z') +
      stroke('#7b874d',.6,'M-3-25l2-3 5 1M2-20l4 2 4 6 9-2') + dot(3,-24,.55,'#ffac52'),s);
    return dot(164,88,107,glow,.65) + dot(164,88,44,moon) +
      p('#cbd488','M0 68l132 4 39 3-83 1 86 7-132-4ZM178 62l75-6 107 6-122 1zm-65 35 107-6-67 9z',.39) +
      hills('#53694d',115,22,1) + forest(130,'#3b5948',53,.44) + rect(0,86,360,65,haze) +
      hills('#32493e',140,10,3) + forest(146,'#263e34',32,.58) +
      stroke('#374436',.9,'M117 66q4-2 7 2 2-5 6-5m6-9q4-1 6 2 1-4 5-4m19 14q3-1 5 2l5-4') +
      stroke('#172920',1.1,'M0 32Q83 105 99 87Q175 113 243 57Q292 85 366 16M-5 40Q76 115 99 91Q178 122 242 59Q296 95 365 33') +
      stroke('#1c3028',3,'M98 144V79m-8 6h16M310 136V63m-8 9h16') +
      p('#253b2d','M0 144L83 133 221 142 282 136 360 125V220H0Z') +
      p('#5f7144','M221 142L284 155 238 162 288 182 85 200 178 166 215 158 198 149Z',.82) +
      rect(0,146,360,74,shade) + mast +
      p(beam,'M232 57 47 141 65 90Z') + dot(231,56,22,glow) + dot(231,56,3,'#fff9b8') +
      stroke('#26392c',1,'M60 145v-18h255v18M55 135h272M55 131h272') +
      many(16,i=>rect(66+i*16,125,1.5,20,'#1d3026')) +
      p('#182a23','M107 151v-29l12-14h74l16 13v31z') +
      p('#526451','M102 123l12-16h75l13 16z') +
      p('#253731','M189 107h8l17 15h-12Z') +
      stroke('#bac77c',1,'M104 121l10-14h76M108 124h93M120 106V94m-5 4h10') +
      rect(110,125,85,26,'#425340')+rect(118,130,38,9,'#101e19',1) +
      many(5,i=>rect(120+i*7.2,132,5.4,4.5,i===1?'#839954':light)) +
      rect(168,126,18,25,'#15231e') + stroke('#99a868',1,'M170 149v-21h14v21m-7-20v20') +
      rect(173,123,8,2,'#f1cb76') + oval(177,125,16,9,glow,.68) +
      many(4,i=>rect(198,127+5*i,9,2,'#0d1d19')) +
      barrier(98,158,1.28) + barrier(156,154,.85) + barrier(245,154,1.1) +
      glints('#f0cc66',31,115,67) + group('translate(272 167) scale(-1 1)',walker(0,0,.48)) +
      walker(93,180,.86) + walker(126,196,1.13) + group('translate(302 189) scale(-1 1)',walker(0,0,1.37)) +
      `<g fill="${ink}">${tree(26,172,1.94)}${tree(60,177,1.08)}${tree(348,169,1.65)}${tree(329,175,.89)}</g>` +
      p(ink,'M0 155l71 16 35 19 30-3 50 21 61-21 20 3 34-18 59-17v65H0Z') +
      stroke('#101815',2.2,'M0 103l77 58-9 44m-5-61 11 9 7-4m235 42 5-54 46-40M7 114l69 56m247-20 43-38');
  }

  function pizzeria({ink, light, gradient, glow, shade, p, stroke, oval, dot, rect, group, at, glints}) {
    const clay = gradient('clay',['#f39854','#c4522c','#62271f']);
    const oven = gradient('oven',['#2a1214','#5f2216','#ff9232']);
    const wooden = gradient('table',['#f0ae63','#a7552b','#3a1919']);
    const fire = gradient('fire',[['#fff5b3',.95],['#ffa027',.56],['#f55923',0]],'halo');
    const arch = (r,w,color) => stroke(color,w,`M${164-r} 135a${r} ${r} 0 0 1 ${2*r} 0`);
    const basil = (x,y,r) => group(`translate(${x} ${y}) rotate(${r})`,
      p('#49703a','M0 0Q-4-9-17-5Q-11 4 0 0M0 0Q3-7 13-5Q10 3 0 0') + stroke('#9eae54',.7,'M-13-4L0 0l10-4'));
    const tomato = (x,y,s) => at(x,y,
      dot(0,1,8,'#9a271d') + dot(-1,-1,7,'#e74924') + stroke('#ff9b62',1.3,'M-6-2q1-3 4-3') +
      p('#53643a','M0-4l-6-3 5 1 2-6 1 6 6-1-5 3z'),s);
    const pizza = group('translate(232 160) rotate(-8)',
      oval(6,7,68,22,'#4b1e17',.72) + rect(33,0,82,6,'#6a3020',3) + rect(33,-2,82,5,'#f6ba6b',2) +
      oval(0,3,65,21,'#bb6232') + oval(0,0,65,21,'#f9cc85') +
      oval(0,-3,57,19,'#ab451f') + oval(-1,-6,57,19,'#efa042') + oval(-1,-7,54,17,'#ffd47c') +
      oval(-1,-7,50,15,'#ce4324') + oval(-2,-7,47,13,'#ffbf4d') +
      p('#ffe295','M-45-8Q-21-20-13-16T13-17Q43-16 42-7Q37-3 32-4T18 1Q-3 6-14 3T-37 0Z') +
      [[-34,-7],[-16,-14],[-23,0],[6,-12],[30,-8],[17,0],[-4,-4]].map(([x,y])=>
        oval(x,y,7.6,3.7,'#c93a23') + oval(x-1,y-1,5.9,2.3,'#ec5b29') + oval(x+1,y-1,1.4,.7,'#ffab46')).join('') +
      basil(-12,-6,10) + basil(24,-13,-6) + basil(6,1,13) +
      many(15,i=>oval(Math.cos(i*.41)*52,Math.sin(i*.41)*16-6,1+i%3,.85,'#b85826',.76)) +
      stroke('#ffe59d',1.2,'M-53-11Q-42-25-2-25M-43 9Q-23 18 17 13'));
    return p('#3b1a1b','M0 0h360v220H0Z',.89) + dot(167,112,170,glow,.65) +
      p('#f8b767','M238 136V80a50 50 0 0 1 100 0v56Z') + dot(284,79,23,'#ffe39e') +
      p('#de7941','M239 105l32-19 13 3 10-6 19 2 20-11v58h-94Z') +
      p('#a5462b','M238 140V102l18-9 20 9v-9l10-5v-9h1v9l9 5v11h8V71h12v29l16-9 7 6v43ZM302 71l8-14 8 14Z') +
      many(8,i=>rect(248+i*11,106-i%3*6,4,8,'#ffc469',1)) +
      stroke('#692e22',5,'M239 132V81a49 49 0 1 1 98 0v51M289 31v103M240 83h98') +
      stroke('#e78944',1.8,'M235 130V80a54 54 0 0 1 108 0v50') +
      p('#6e2e20','M0 0H360V12H0ZM0 44H126V53H0ZM0 97H128V107H0Z') +
      many(6,i=>rect(23+i*14,72-i%3*6,10,24+i%3*6,['#d1773f','#823628','#4f4732'][i%3],3)) +
      rect(149,0,35,78,'#6d2c21') + rect(151,0,24,75,'#99462b') +
      stroke('#2d1817',1.6,'M38 4Q113 68 186 28Q267-11 356 44') +
      [[83,29],[113,39],[143,40],[198,24],[226,16],[258,14],[290,18],[323,28]].map(([x,y])=>
        stroke('#381f1a',1.4,`M${x} ${y-5}v9`)+dot(x,y+5,14,glow)+dot(x,y+5,2.6,'#fff7bc')).join('') +
      p('#7a3020','M76 139a88 84 0 0 1 176 0Z') + p(clay,'M80 136a84 83 0 0 1 168 0Z') +
      arch(83,1.4,'#ffc17a') + arch(71,1,'#913623') + arch(60,1.25,'#7d2f1c') +
      many(17,i=>group(`rotate(${i*10.6} 164 135)`,stroke('#843420',1.2,'M82 135h11M94 140l11-1',.8))) +
      arch(51,15,'#74271b') + arch(51,12,'#ffb95c') +
      many(13,i=>group(`rotate(${i*15} 164 135)`,stroke('#a33d24',1.7,'M106 135h14'))) +
      p(oven,'M120 136a44 44 0 0 1 88 0Z') + oval(164,128,63,44,fire) +
      p('#ff7b20','M128 135q-4-12 6-24 2 10 8 10-2-15 12-26 0 14 7 16c6-8 17-10 15-21q16 14 7 32l11-10q7 13 3 23z') +
      p('#ffd65a','M130 135q8-6 10-15 7 13 13 6-6-8 4-18 2 9 8 9 12-3 13-14 6 13 0 21 10-1 11-6 4 9 0 17Z') +
      p('#fff5b1','M143 135q11-3 16-17l4 9q10 0 11-8 5 9 2 16Z') +
      stroke('#552219',4,'M135 133l27-4m-9 6 34-6') + stroke('#ff9c37',1.2,'M142 131l14-2m10 2 16-3') +
      rect(70,135,189,8,'#f9bf77',2) + rect(74,141,181,10,'#863720') + rect(0,149,360,71,wooden) +
      stroke('#8f4021',1,'M0 164H360M0 182H360M141 150l-86 65m222-65 67 66') +
      p('#3e3721','M98 162v-38q0-6 6-11v-18h8v18q6 5 6 11v38Z') + rect(102,93,12,5,'#e5a054',1) +
      rect(99,130,18,21,'#f3c676',2) + stroke('#ac7843',1.3,'M105 114l-4 9v5M110 136q-9 5 0 9 7-6 0-9') +
      tomato(135,158,1.21) + tomato(150,164,.87) + basil(136,170,18) + pizza +
      stroke('#ffebc3',1.1,'M225 128c-13-10 11-11-1-25m15 20c-9-10 10-13 4-23m6 27q7-5 4-11',.58) +
      glints('#ffce69',27,74,63) + rect(0,176,360,44,shade) +
      p(ink,'M358 0H329q8 19-16 40 22-3 28-24c-1 24-24 28-25 48q22-10 26-28c-3 34-17 33-18 48q17-3 24-29v93h12Z',.88);
  }

  function lodge({night, light, ink, gradient, glow, shade, p, stroke, rect, oval, dot, at, group, hills, glints}) {
    const lit = gradient('window',['#ffdc84','#fff9c7','#ed9345']);
    const timber = gradient('cedar',['#532d2c','#a4572f','#703523']);
    const pines = (n,y,h,color) => `<g fill="${color}">` + many(n,i=>
      tree(Math.round(i*365/(n-1)),y+i%4*3,(h*(.64+(i*7%9)*.08)).toFixed(2))) + '</g>';
    const tent = at(185,146,
      p('#3a2323','M-72 5V-49L-5-110 64-51V5Z') + p(timber,'M-64 0v-54l59-52 59 52V0Z') +
      many(7,i=>stroke('#5a3027',.85,`M-64 ${-5-i*7}h118`)) +
      rect(24,-103,13,40,'#63332d') + rect(22,-105,17,5,'#341e1f') +
      p('#341f24','M-84-49l78-72 88 72-8 9-80-64-72 64Z') +
      p('#d67941','M-85-50l79-72 89 72-5 2-84-66-74 67Z') +
      stroke('#ffe1a0',1.6,'M-85-51l79-71 89 72M-60-50l54-47 56 47') +
      p(lit,'M-46-53l40-35 42 35Z') + rect(-46,-48,82,19,lit) + rect(-46,-24,82,25,lit) +
      many(5,i=>rect(-44+i*19,-49,2.8,50,'#603428')) +
      stroke('#4a2e29',2.8,'M-6-88v89m-18-74v20M13-72v18M-45-39h79M-44-15h78') +
      rect(-15,-24,18,25,'#78402b') + rect(-12,-21,12,12,'#f9cd78') + dot(-1,-6,1,light) +
      p('#432126','M-71-31H60V-27H-71ZM-72 0H64V6H-72Z') +
      stroke('#d48a4a',1.7,'M-70-30H58M-69 0H63') +
      many(11,i=>rect(-55+i*10,-40,1.8,11,'#4b2b25')) + rect(-55,-41,102,2,'#78402a') +
      many(5,i=>rect(-19-i*2,5+i*2.85,28+i*4,2.4,i%2?'#b97240':'#e39955')));
    const friend = (x,y,s) => at(x,y,
      oval(1,4,9,2,'#442225',.55) + p('#fff2c3','M-8 0Q-8-10 0-10T8 0Q7 5 0 5T-8 0') +
      dot(-3,-2,.96,'#47262a') + dot(3,-2,.96,'#47262a') + stroke('#ca5a41',1.6,'M-7 2Q0 4 7 2l-2 5'),s);
    return dot(258,61,72,glow) + dot(258,61,29,'#ffdda0') + glints('#ffdfb0',46,5,77) +
      hills('#955746',110,34,1.7) + hills('#6d4240',131,20) + pines(30,149,.71,'#4e3432') +
      rect(0,146,360,74,shade) + oval(189,153,114,28,'#bb7745') + oval(177,154,95,23,glow,.81) +
      pines(6,153,1.1,'#3a2a28') + tent + oval(181,120,68,48,glow,.23) +
      stroke('#ffe2c0',2.4,'M215 36C202 21 238 25 222 8M221 35q-3-6 8-11',.32) +
      p('#d99554','M171 163Q186 169 140 176T163 226H285Q142 189 192 176 209 168 183 163Z') +
      stroke('#372321',1.1,'M22 77q57 74 105 31M237 100q47 38 111-39') +
      many(20,i=>{
        const j=i%10/10, x=i<10?22+114*j-9*j*j:237+94*j+17*j*j;
        const y=i<10?77+148*j-117*j*j:100+76*j-115*j*j;
        return dot(x,y+2,7,glow)+dot(x,y+2,1.4,'#ffed9c');
      }) + friend(143,155,.83) + friend(202,161,1.1) + friend(219,154,.72) +
      group('translate(265 113)',stroke('#4c302a',3,'M-14 44 0 0h30l12 43M22 43 30 0') +
        stroke('#70412b',1,'M5 1v30M20 1v30') + rect(4,29,18,3,'#fea653')) +
      `<g fill="${night}">${tree(89,171,1.22)}${tree(302,177,1.47)}</g>` +
      `<g fill="${ink}">${tree(48,202,2.36)}${tree(341,200,2.42)}</g>` +
      p(ink,'M0 153l105 28 25 39H0ZM360 165l-85 13-43 42h128Z') +
      rect(0,183,360,37,shade) + glints('#ffc673',27,140,52);
  }

  function breach({night, ink, light, gradient, glow, shade, p, stroke, rect, dot, at, group, glints}) {
    const dawn = gradient('dawn',['#882633','#ff833c','#ffec96','#fff8cf','#f19c40']);
    const breakLight = gradient('edge',['#ffdb74','#fa7537','#862622']);
    const hole = 'M141 59l15-5 13-22 2 12 30-6 14 18 39 10-10 17 17 16-19 9 11 25-33 2-6 23-28-3-23 13-14-15-23 1-1-21-22-9 10-21-12-11 24-11-4-18Z';
    const brick = (x,y,w,h,c) => at(x,y,rect(0,0,w,h,c,1.3) +
      p('#ffc276',`M1 0h${w-2}l-4 1.6H2L0 ${h-1}Z`,.43) + p('#250f19',`M0 ${h}l4-2H${w-3}L${w} 1v${h-1}Z`,.45));
    const fragment = (x,y,r,s) => group(`translate(${x} ${y}) rotate(${r}) scale(${s})`,
      p('#4a1820','M-10 5v-9L-4-9 11-6 10 5-6 9Z') + p('#b64127','M-10-4L6-1 5 9-10 5Z') +
      p('#ff9d44','M-10-4L-4-9 11-6 6-1Z') + stroke('#ffdf80',1,'M-9-4L6-1 11-6'));
    const cracks = 'M145 58l-14-16-12 3-20-19-15 4-27-23m67 90-25-10-14 5-23-17-28 4m183-14 18-19 21 1 24-20 9 4 26-17m-68 89 36-16 17 3 25-15 37-1M135 124l-18 16-16-2-23 28m156-46 29 4 10 13 32 6';
    return p(night,'M0 0h360v220H0Z',.85) +
      many(10,row=>many(10,col=>brick(col*41-(row%2)*21,row*19,39.6,17.6,
        ['#7e2e24','#9c3925','#ab4626','#912e23','#73302a'][(col*7+row*3+row*col)%5]))) +
      dot(182,95,120,glow,.77) + stroke('#38171c',3.1,cracks) + stroke('#ff8e3c',.63,cracks) +
      p(ink,hole) + group('translate(10 5) scale(.94)',p(breakLight,hole)) +
      group('translate(25 15) scale(.86)',p(dawn,hole)) + dot(186,99,25,'#fff5bd') +
      p('#ffdb63','M125 116l22-9 22 11 34-5 31-15 3 11-24 24-47 18-26-5Z') +
      p('#ca5228','M136 120l20-3 1-14 3-1v-8h12v9h4v22l23-7 3-29 19-1 4 24 8-1-2 11-19 18-22-1-18 9-26-5Z') +
      stroke('#853528',1.1,'M146 121l43-7 32-17m-15-8V75h10v13m-16 1h23m-24 5h25m-18-14h10m-14 42 18-27m-14-2 13 24') +
      p('#fff7b4','M183 126L63 213h142l-5-86Z',.23) +
      p('#3a1720','M0 152l67-7 23 6 29-7 19 12 17 1 22-13 29-3 11 4 21-13 23 8 23-11 76 16v75H0Z') +
      p('#803124','M94 214l78-64 29-8 16 6 29 66Z') +
      p('#fd8b3b','M124 209l64-60 10-4-32 64Z',.6) +
      [[96,48,22,1.2],[128,67,-20,.64],[262,46,43,.81],[249,88,-27,.55],[284,113,26,1.1],
       [102,116,-27,1.2],[80,146,21,.7],[128,155,-8,1.5],[248,142,15,1.2],[293,160,-24,2.1],[226,167,-8,.85]]
        .map(args=>fragment(...args)).join('') +
      many(21,i=>group(`rotate(${i*17} 182 102)`,p(i%2?light:'#f76327',`M182 ${18+i%5*5}l${i%3+1}-6 ${3+i%4} 11Z`,.8))) +
      group('translate(251 150) rotate(32)',
        rect(-4,-28,8,89,'#451d1a',2) + rect(-3,-26,4,78,'#e79645') + rect(-5,20,10,44,'#361a1a',2) +
        p('#392332','M-55-5Q-40-37-7-34L-6-38H6L8-33Q42-29 52-2L43-5Q20-22 6-19L5-16H-7L-8-21Q-34-23-55-5Z') +
        p('#a08a7a','M-55-5Q-37-37-7-34V-29Q-29-31-55-5M7-33Q42-29 52-2 28-26 7-27Z') +
        stroke('#ffd87b',1.6,'M-55-5Q-40-37-7-34M7-33Q42-29 52-2M-6-36H6') + rect(-5,-32,10,11,'#695050',1)) +
      glints('#ffce61',43,44,127) + rect(0,167,360,53,shade);
  }

  function cats({light, gradient, glow, shade, p, stroke, rect, oval, dot, at, group, glints}) {
    const paper = gradient('kraft',['#ffd081','#dd8745','#af5832']);
    const orange = gradient('tabby',['#ffd784','#ffae4d','#f4813e']);
    const heart = p('#ff8b84','M0 5C-23-8-6-18 0-9C6-18 23-8 0 5Z');
    const cat = (x,y,s,r,coat,stripe,sleepy) => group(`translate(${x} ${y}) rotate(${r}) scale(${s})`,
      p(coat,'M-33-10L-34-32Q-33-37-27-34L-12-25Q1-29 14-25L28-34Q34-37 34-30L32-8C44 22 19 28 0 28S-43 22-33-10Z') +
      p('#e98b7d','M-29-29l12 7-11 6ZM29-29l-12 7 11 6Z') +
      p(stripe,'M-13-25l4 1-1 9-7-8ZM-4-26h8L0-12Zm13 1 8 2-7 8ZM-34-4l9 4-10 3Zm68 0-9 4 10 3Z') +
      p('#ffedd1','M-25 19Q-29 9-13 9Q-6 11-4 4Q0-5 5 4Q8 11 13 9Q29 9 25 19C13 31-14 31-25 19Z') +
      [-1,1].map(sign=>group(`scale(${sign} 1)`,
        (sleepy ? stroke('#44283a',2.3,'M9 0q5 6 10-1') : oval(14,-1,4.3,5.5,'#382434') + dot(12.8,-3,1.6,'white')) +
        oval(21,7,4.6,2.2,'#fa9580',.85) + stroke('#583238',.9,'M27 6l11-2m-11 6 10 2'))).join('') +
      p('#934840','M-3 5q3-2 6 0L0 8Z') + stroke('#562f35',1.2,'M-6 9q3 5 6-1 3 6 6 1'));
    const paw = (x,y,color) => at(x,y,
      oval(0,0,10,7,'#6e3929',.32)+oval(0,-2,9,7,color)+stroke('#ac7146',.84,'M-3 4v-3m5 3V1'));
    const leaf = at(0,0,p('#25574b','M0 0Q0-43 18-48Q31-17 0 0Z')+stroke('#649665',.9,'M0 0l15-37'));
    return dot(179,71,154,glow) + dot(179,71,67,light,.24) +
      p('#e8eb93','M36 0h40l-76 108V48ZM161 0h68L87 162H24ZM260 0h22L129 172h-17Z',.11) +
      glints('#fff9c8',45,18,119) + p('#789756','M0 160q96-18 173-8t187-5v73H0Z') +
      oval(193,170,100,20,'#255445',.53) + oval(191,169,79,15,'#153d38',.75) +
      p('#f5b55d','M116 102l-29-27 72-16 29 16 34-18 75 18-34 31Z') +
      p('#9c5630','M116 102l72-27 75 28-8 46H128Z') +
      stroke('#965535',16,'M246 121q50-5 41-43-4-11-13-4') + stroke('#ffab4a',12,'M246 121q50-5 41-43-4-11-13-4') +
      stroke('#dc6e38',5,'M282 96l11 3m-11-16 10-2') +
      cat(218,91,.94,12,'#748897','#425163',true) + cat(161,84,1.14,-8,orange,'#dc7336',false) +
      p(paper,'M115 102l73 18 75-18-7 57-68 25-67-24Z') +
      p('#b66534','M188 120l75-18-7 57-68 25Z') +
      p('#ffde94','M115 102l73 18 75-18 25 21-77 19-23-22-20 22-76-19Z') +
      stroke('#fff3c1',1.8,'M94 122l21-20 73 18 75-18 25 21M187 123v54') +
      p('#ffd77d','M130 133l15 4 2 31-14-5Z',.72) +
      stroke('#713b2a',1.5,'M223 154v-13l-4 6m4-6 4 3m6 7v-13l-4 6m4-6 4 3m-18 17 20-6') +
      paw(142,110,'#ffedce') + paw(179,117,'#ffedce') + paw(227,111,'#dce3d6') +
      at(196,40,heart,1.13) + at(217,31,heart,.52) +
      dot(109,169,14,'#df6552') + stroke('#ffbb85',1.3,'M96 165q12 1 18 16m-14-22q14 6 18 16m-14-19q16 7 17 18m-24-1q-21 17-39 1') +
      many(8,i=>group(`translate(${i<4?61:323} ${181+i%3*7}) rotate(${i%4*35-69}) scale(${1+i%3*.5})`,leaf)) +
      rect(0,177,360,43,shade);
  }

  function island({gradient, glow, light, p, stroke, rect, oval, dot, group, at, hills, glints}) {
    const water = gradient('ocean',['#7bd9cc','#32afb7','#12607e','#143850']);
    const sand = gradient('sand',['#b4e093','#90bc72','#ffe7a8','#dfa360']);
    const cloud = (x,y,s) => at(x,y,p('#fff9e4','M-38 0q1-9 18-7 2-9 12-8 12-18 24 4 10-1 14 6 10 0 13 5Z',.72),s);
    const blossom = (x,y,s) => at(x,y,
      stroke('#855348',3,'M0 2v-15l-8-11m8 10 8-16') + dot(-8,-23,10,'#ed919b') +
      dot(5,-25,12,'#ffb0aa') + dot(0,-32,11,'#ffcebc') + dot(-8,-29,7,'#ffe1c8') +
      dot(13,-23,6,'#f49ba0') + dot(7,-32,2.7,'#fff1d7'),s);
    const villa = (x,y,s) => at(x,y,
      p('#fff1cb','M-18 0v-24L0-41 18-24V0Z') + p('#e6b486','M18 0v-24h20V0Z') +
      p('#bd4a35','M-23-23L0-45H20L43-23H19L0-39-17-23Z') + p('#f67247','M0-45H22L43-23H20Z') +
      stroke('#ffaf67',1,'M2-44H22L42-23M-22-23 0-44') +
      p('#33798b','M-5 0v-12a5 5 0 0 1 10 0V0Zm-8-22h5v6h-5zm21 0h5v6H8zm15 3h9v8h-9z') +
      dot(0,-29,3.2,'#3b9296') + rect(21,-10,13,1.6,'#fff1cd',.65),s);
    const sail = (x,y,s) => at(x,y,
      stroke('#8e5945',1.5,'M0 0v-37') + p('#fff9dd','M-2-34Q-13-21-16-8H-2ZM2-26Q12-13 16-8H2Z') +
      p('#dc6040','M0-38l10 3-10 3ZM-19-6H19L12 1H-12Z') +
      stroke('#fff2c7',1.4,'M-21 2h35m-22 4H6'),s);
    return dot(145,48,88,glow,.78) + dot(145,49,25,'#fff7cf') +
      cloud(100,59,1.11) + cloud(274,50,1.3) + cloud(308,83,.72) +
      hills('#84c9b9',94,19,1.3) + hills('#5eb3a7',105,16,2.7) + rect(0,111,360,109,water) +
      many(47,i=>stroke(i%3?'#b6fff0':'#eaffd2',.5+i%3*.27,`M${(i*67)%360} ${114+(i*29)%81}h${4+(i*17)%19}`,.56)) +
      oval(192,148,112,33,'#69dfce',.67) + oval(190,148,103,28,'#dcfff0',.83) + oval(190,145,98,27,'#53b9ab') +
      p(sand,'M94 144q4-21 36-25l18-15 66-7 30 19q31-1 41 21 12 16-29 21-75 22-147-3Z') +
      p('#70ad69','M103 139q6-18 31-22c9-15 41-21 51-14 19-23 55-13 60 11q29 3 28 21c-36 14-133 20-170 4Z') +
      p('#fff4c0','M213 118q29 10-5 15t-8 25l-22-1q-24-20 20-27 22-3 9-11Z') +
      blossom(240,115,1.1) + blossom(162,115,.85) +
      at(202,113,p('#fff9da','M-15 0l7-65H8L15 0Z') + p('#db5640','M-10-50h20l1 10h-22Zm-3 25h26l1 10h-28Z') +
        rect(-9,-74,18,11,'#326780',1) + rect(-6,-73,12,7,'#ffe494') +
        p('#df523b','M-12-74l12-10 12 10ZM-13-64H13V-61H-13Z') + stroke('#73504a',1.5,'M0-84v-6m-15 29h30') +
        rect(-3,-10,6,11,'#3f7485',2),.9) +
      villa(162,133,.99) + villa(226,132,.75) + blossom(129,140,1.08) + blossom(263,138,.75) +
      p('#ae6b46','M184 151h12l-14 25h-23Z') + many(6,i=>stroke('#ffcf8d',2,`M${184-i*4} ${152+i*4.3}h${11+i*1.9}`)) +
      stroke('#875638',2.2,'M164 177v-9m18 9v-8m-6-7v-9m17 8v-7') +
      sail(291,162,.91) + sail(80,125,.54) + stroke('#397b90',1.35,'M243 67q5-2 8 3 1-5 8-6m-121 9q5 0 7 4 3-5 8-5') +
      glints('#fffad6',24,148,47) +
      group('translate(355 214) rotate(-23)',p('#164b57','M0 0Q-4-35-44-40q3 21 34 37-23-14-58 1Q-32 18 0 8C2-31 21-41 38-43Q40-13 0 0Z'));
  }

  function spaceport({ink,mid,light,gradient,glow,shade,p,stroke,rect,oval,dot,group,at,hills,glints}) {
    const hull = gradient('hull',['#5080af','#e7fcff','#ffffff','#9dc6dd','#3f709d'],'x2="1" y2="0"');
    const exhaust = gradient('exhaust',['#fff6ce','#ffbc57',['#f18448',0]]);
    const gantry = (x,y,s) => at(x,y,
      rect(-9,0,18,106,'#123056') + rect(-6,2,12,102,'#285785') +
      many(6,i=>stroke('#6997b3',.8,`M-6 ${i*16+4}l12 16m0-16-12 16`)) +
      many(5,i=>rect(-11,i*16+9,22,3,'#081c36')) +
      rect(-5,-11,10,11,'#154679') + stroke('#90c9ec',.8,'M0-11v-18m-9 30v104M7 1v104') +
      dot(0,-29,1.7,'#ff9762') + dot(0,-29,5,glow,.58) +
      stroke('#6595af',1.5,'M3 8h37l-4 4H5ZM5 42h26v4H5M6 39l16-9h10M7 64h26') +
      stroke('#112542',2,'M5 13h30M5 48h26M6 67h28'),s);
    const booster = (x,y) => at(x,y,
      p(hull,'M-5 0v-39l5-14 5 14V0Z') + rect(-5,-37,10,5,'#27668c') +
      rect(-5,-10,10,3,'#24557a') + p(ink,'M-4 0H4L6 5H-6Z') + p(exhaust,'M-4 5H4L0 23Z'));
    const ship = at(192,133,
      p(hull,'M-12 0v-76Q-9-93 0-103 10-92 12-76V0Z') +
      p('#1a4674','M-7-92 0-104 7-92ZM-12-65H12V-58H-12ZM-12-12H12V-8H-12Z') +
      rect(-12,-80,24,5,'#ed985a') + rect(-12,-32,24,5,'#ed985a') +
      rect(-3.5,-54,7,14,'#276a95',3.5) + rect(-2,-53,2.5,10,'#81ecf2',1) +
      stroke('#e8fcff',.6,'M-9-74v13m0 7v18M-9-25v9') +
      p('#275881','M-10-34l-17 26v11l18-4ZM10-34 27-8V3L9-1Z') +
      p(ink,'M-9-5H9L12 3H-12Z') + booster(-14,2) + booster(14,2) +
      p(exhaust,'M-9 3H9L15 48H-15Z') + p('#fff6ca','M-7 3H7L0 33Z'));
    const gantryLight = stroke('#a9e6ff',.65,'M110 158h163m-150-5h141M175 39h-30m63 86h43M191 19V7m80 70h30m-20-11v23',.8);
    return dot(198,98,135,glow,.66) + glints('#e0f5ff',94,4,116) +
      many(19,i=>stroke(light,.35,`M${i*20} 0v170M0 ${i*12}h360`,.19)) +
      dot(257,65,38,'#86c8df',.81) + dot(264,62,37,'#346b9e') +
      group('rotate(-24 202 99)',stroke('#8bd2fa',.62,'M53 99a149 44 0 1 1 298 0 149 44 0 1 1-298 0',.78) +
        dot(110,64,2.4,'#ffeab7') + dot(308,68,2.6,'#d9faff')) +
      hills('#32658e',134,16,.3) + hills('#193d65',153,11,1) +
      many(33,i=>rect(10.8*i,135-i*17%16,10,42,i%2?mid:'#133557') +
        rect(10.8*i+1,137-i*17%16,4,1.5,i%3?'#93c9d3':'#ffbd67')) +
      p('#102a46','M0 168l115-17 145 4 100 21v44H0Z') + gantry(144,55,.96) +
      group('translate(251 87) scale(-.7 .7)',gantry(0,0,1)) + ship + gantryLight +
      oval(192,151,54,35,glow,.86) +
      many(19,i=>dot(184+(i%2?1:-1)*i*5,162+(i*9)%13,7+(i*7)%12,i<8?'#ffdbad':i<13?'#a3c3d1':'#668fac',.92)) +
      p(ink,'M0 165h71l22 9h47l22 11h75l23-12h62v-9h38v56H0Z') +
      many(19,i=>rect(29+i*17,188,6,1.1,i%4?light:'#ffb66c')) +
      stroke('#70a6c9',.75,'M100 210l63-25h74l87 25m-169-1 28-24m52 24-16-24M53 208h283') +
      rect(0,186,360,34,shade);
  }

  function sisyphus({ink, light, gradient, glow, p, stroke, rect, dot, at, group, hills, glints}) {
    const gold = gradient('gold',['#ffdf94','#ea9b4b','#ab4a29']);
    const obsidian = gradient('stone',['#623227','#2c1a19','#130f14'],'x2=".62" y2="1"');
    const frieze = many(19,i=>stroke('#f1b35f',1.4,`M${i*20} 0v-9h16v6h-11v-3h7`,.83));
    const temple = at(291,90,
      p('#53261b','M-37 0V-5H37V0ZM-33-38L0-56 33-38Z') + rect(-32,-37,64,4,'#53261b') +
      many(6,i=>at(-27+i*11,-32,rect(-3,0,6,28,'#61301d') + rect(-4,0,8,2,'#47241b') +
        stroke('#e7993f',.85,'M-2 3V25'))) + stroke(light,.95,'M-27-40 0-54 26-40ZM-36-6h70'),.9);
    const rock = at(211,93,
      dot(0,0,39,'#f2b969') + dot(0,0,37.5,obsidian) +
      p('#834630','M-35-9Q-20-41 15-33L2-31-4-25-15-24-22-12-31-11-35 6Z') +
      stroke('#c2783d',1.1,'M-35-5l7-7 6 1 7-13 11-1 15-9M30 21l-14 4-8 9-13-4-7 3M-29 18l10 3 2 4m29-46L2-12l1 9-7 10') +
      stroke('#ae7540',.8,'M-17-12l7-2 5-6m21 10 7-4 5 2M-5 21l10-3 9 3') +
      p('#130f14','M-18-2l10-8 6 7-2 10-12-1ZM4 5l8-8 9 2-4 9-11 3Z',.62));
    const figure = at(143,137,
      p(ink,'M-15-6q4-12 15-19l11-4 5 3-2-8 9-6 6 2 2 4-2 4 3 2-4 1-1 5-6 1-2 7-9 3-10 10 4 5-6 9-15-5Z') +
      p(ink,'M-3-21L10-31l8-3 13-16 6-4 1 4-4 5-8 15-16 13Zm9 7 10-4 10-7 4-1 8-7 2 2-5 10-13 9-10 8Z') +
      p(ink,'M-15-1l13 5-8 14-15 8-11 18-9 3 2-7 3-4 8-17 10-9ZM-6 4L1-2l18 9-1 6-5 12 10 1-17 6-1-3 4-16-13 2Z') +
      p('#9c3520','M-12-13l15 8-15 19-9-9-9 3 9-14Z') +
      p('#a8381e','M10-28Q-8-42-21-34T-49-35Q-32-19-16-25T6-21Z') +
      stroke('#ffce78',1,'M-7-19q6-8 15-10l8-2 10-12M14-31q3-12 14-8m-29 30 8-6 10-3 8-7 4-1M-23 9l16-1 8-12M8 15 4 29m-37-10-8 21') +
      stroke('#6c3521',1.3,'M-13-9l5 5-9 9m13-8-3 6M11-20l-14 7'));
    return dot(189,98,132,glow) + dot(189,98,78,gold) +
      many(48,i=>group(`rotate(${i*7.5} 189 98)`,stroke('#f6bc6a',.8,`M189 17v-${i%3?5:11}`,.76))) +
      hills('#ba6634',122,24,.7) + hills('#8f4427',135,21,1.3) + temple +
      p('#74371e','M218 140l22-32 26-17 64-2 30-14v94Z') +
      p(ink,'M0 188l28 2 56-19 38-4 19-11 35-12 14-11 35-8 19-12 27-12 58-10 31-17v146H0Z') +
      p('#6e311e','M72 200l71-44 97-40 60-16-63 34-4 26-36-20-50 35Z') +
      stroke('#ffcf7c',1.7,'M17 199l99-30 79-35 41-16 61-23 64-13') +
      stroke('#b37442',.85,'M113 179l53-20 23-13M255 120l25-10 23-2M181 172l26-16 6-12') +
      rock + figure + glints('#ffd081',29,69,98) +
      at(0,200,frieze) + stroke('#d98f4f',.95,'M0 188H360M0 203H360');
  }

  function frontier({ink, night, light, gradient, glow, p, stroke, rect, oval, dot, group, at, glints}) {
    const ice = gradient('giant',['#cdfcea','#5bcac9','#186a88','#123859','#0b1e3d'],'x1=".2" y1="0" x2=".72" y2="1"');
    const shell = gradient('silver',['#94b8d3','#fcfff7','#a2ebeb','#277299'],'x2="0" y2="1"');
    const tail = gradient('plume',[['#81ffe8',0],'#47deef','#fffdd2'],'x2="1" y2="0"');
    const ring = (rx,ry,w,c,alpha) => stroke(c,w,`M${-rx} 0a${rx} ${ry} 0 0 1 ${2*rx} 0`,alpha);
    const gasGiant = at(233,87,group('rotate(-19)',
      ring(107,18,5,'#87e8d9',.84) + ring(115,21,.8,'#ccf8d0',.8) + dot(0,0,60,ice) +
      p('#a7edda','M-58-16q40 20 116 2l1 7C10 9-40-4-59-12ZM-46-38q46 21 96 4l4 8Q5-10-51-31Z',.28) +
      stroke('#cff9e4',1.2,'M-55-24Q-10 1 58-17M-56-22Q-10 3 58-15M-49 34Q-8 53 51 32',.49) +
      stroke('#98d5ba',.6,'M-56 20Q5 39 57 19M-41 42Q0 62 42 41',.66) +
      group('rotate(180)',ring(108,18,5,'#a6edce',.8) + ring(115,21,.8,'#ecffd7',.9) +
        ring(99,15,1.6,'#e9febd',.96) + ring(86,12,.7,'#59c1be',.88))),.91);
    const vehicle = group('translate(174 112) rotate(-38)',
      p(tail,'M-147-14-38-6V6L-147 15Z') + p('#feefa6','M-103 0l61-5V5Z') +
      p('#2b4c70','M-95-16l-14-12 34 4 20 13ZM-95 16l-14 12 34-4 20-13Z') +
      p(shell,'M-102-12h42l12 6V7l-12 5h-42Z') + rect(-96,-12,7,24,'#128795') +
      rect(-73,-12,6,24,'#268691') + p(ink,'M-107-9h5V9h-5l-6 4V-13Z') +
      p('#387699','M-18-8l-8-13L-1-14 12-6ZM-18 8l-8 13L-1 14 12 6Z') +
      p(tail,'M-67 0l49-7V7Z') + p('#ffffcc','M-45 0l28-4V4Z') + p('#1f4568','M-23-8l11 2V6l-11 2Z') +
      p(shell,'M-16-10H42Q62-9 79 0 62 9 42 10H-16Z') +
      p('#ff975a','M51-9Q70-5 79 0 67 5 51 9Z') +
      rect(-13,-10,7,20,'#246b91') + rect(15,-10,3,20,'#239997') + rect(33,-7,11,12,'#143656',5) +
      dot(39,-2,3.5,'#61e7ed') + stroke('#fff8ce',1,'M-8-9H44L61-6M-94-11h29') +
      stroke('#fcf4bb',.9,'M-69-16l-30-11m43 44-26 20m50-23-14 11M-32-21l-12-12') +
      `<g fill="#efffd3">${star(-39,12,4)}${star(-67,-19,3)}</g>`);
    return p(night,'M0 0h360v220H0Z',.87) + oval(212,81,201,111,glow,.39) +
      p('#1e7090','M0 176Q72 60 360 0V40Q158 51 0 210Z',.16) + glints('#d9fffb',118,5,204) +
      stroke('#87e6da',.5,'M13 220Q59 54 277 7M80 220Q148 124 348 107M121 72l61-34m122 105 54-17',.7) +
      dot(140,47,15,glow) + dot(140,47,7,'#8ac4b6') + dot(142,48,6.5,'#24557b') +
      gasGiant + dot(293,149,16,glow) + dot(293,149,8,'#84cec0') + dot(295,151,7,'#24526b') +
      p('#6ad7da','M0 151Q173 128 300 220H0Z') + p('#1f7293','M0 153Q171 130 297 220H0Z') +
      p('#10345a','M0 158Q177 135 287 220H0Z') +
      p(ink,'M0 162Q156 142 282 220H0Z') +
      many(26,i=>rect(24+(i*91)%163,177+(i*37)%22,1+i%5,.85,i%3?light:'#ffcb70')) +
      vehicle + glints('#fff4c0',15,105,77);
  }

  function reef({ink, light, gradient, glow, shade, p, stroke, oval, dot, group, at, glints}) {
    const scales = gradient('scales',['#ffda85','#ff904c','#dc5542']);
    const fish = (x,y,s) => at(x,y,
      p('#fc8055','M-32-13Q-8-48 15-11L28 2 8 13Q0 38-14 14ZM35 0Q54-8 65-23 58-1 62 22 50 12 32 7Z') +
      p(scales,'M-47 2Q-15-41 40 1Q-5 44-47 2Z') +
      p('#fff1c0','M-46 3Q-1 21 39 0-6 43-46 3ZM-26-14Q-19-7-23 15L-15 17Q-9 0-17-18ZM-5-19Q4-4 1 18L10 15Q13 3 5-17ZM16-13Q23-2 23 9L29 6Q30 1 25-8Z') +
      stroke('#ffcf79',.8,'M-42-3Q-14-30 28-6M37 3l23-18M39 4l19 2M38 5l19 10') +
      p('#da5344','M-9 1Q5-1 11-10 21 5-2 8Z') + dot(-33,0,4,'#37203b') + dot(-34,-1.3,1.4,'#fffde7'),s);
    const kelp = (x,y,s,c) => at(x,y,p(c,'M0 0C-22-13-11-37-33-53Q-4-47 1-7C1-32-13-55 10-79-1-47 18-36 7-9Q14-42 30-41C18-32 24-14 12 0Z') +
      stroke('#a0fce0',.7,'M3-11Q3-23-2-34M10-4Q13-17 21-30',.35),s);
    return oval(215,98,142,98,glow,.7) +
      p('#9ffff1','M115 0h42L57 164H0ZM186 0h14l-90 155H66ZM238 0h89L188 187H100ZM341 0h12l-80 143h-27Z',.14) +
      many(10,i=>stroke(light,.8,`M${i*36} ${17+i*13%12}q10 3 23 0l14 1`,.46)) +
      glints('#d7fff2',60,20,140) +
      many(10,i=>at(80+i*29,66+i*43%71,p('#125270','M-10 0Q-5-6 6 0L10-4V4L6 1Q-4 6-10 0Z',.44),.56+i%4*.14)) +
      p('#1c657b','M0 134l26-22 48 32 22-4 37 22 92-14 40 6 48-41 47 16v91H0Z') +
      kelp(77,173,1.5,'#197478') + kelp(286,164,1.1,'#23777a') +
      fish(139,135,.55) + fish(251,135,.36) + fish(201,87,1.37) +
      many(9,i=>at(106+i*17%28,92-i*8,stroke('#c3fff6',.74,`M${-2-i%3} 0a${2+i%3} ${2+i%3} 0 1 0 .1-1`,.7) + dot(-.8,-1,.65,'#fff'))) +
      p('#103955','M0 151l41 1 54 22 77 4 13-6 78-4 37-16 25 3 35-25v90H0Z') +
      kelp(104,195,.77,ink) + kelp(325,196,1.5,ink) + kelp(30,199,1.7,ink) +
      many(23,i=>oval(7+i*16,184+(i*23)%17,4+i%9,4+i%5,i%2?ink:'#1b5166')) +
      oval(180,222,310,57,shade);
  }

  function bore({ink, mid, light, gradient, glow, shade, p, stroke, rect, dot, oval, at, group, glints}) {
    const glass = gradient('glass',['#cdfeff','#76dfff','#4a7abd']);
    const steel = gradient('metal',['#6485bf','#e5fbff','#81befe','#384881'],'x2="1" y2="0"');
    const gem = (x,y,s,r) => at(x,y,group(`rotate(${r})`,dot(0,-8,29,glow,.8) +
      p('#4695d9','M-8 0v-23l7-11 8 10V-1L1 5Z') + p('#9bfaff','M-7-23-1-34 7-24-1-19-1 4-6-2Z') +
      p('#e6ffff','M-7-23-1-34-2-21Z') + stroke(light,.8,'M6-24V0L0 5')),s);
    const rig = group('translate(187 99) rotate(-35)',
      p('#1d214f','M-45-32l9-13h72l10 13V8l-7 9h-76l-8-11Z') +
      rect(-35,-51,70,65,'#5e77b5',12) + rect(-30,-46,60,45,'#283961',9) +
      p(glass,'M-27-24v-11l5-7h42l7 6v12Z') + p('#f2ffff','M-18-41h16l-12 16h-15ZM4-41h5L-3-25h-5Z',.67) +
      many(2,i=>at(i?38:-38,-8,rect(-7,-23,14,42,'#2a3159',5) +
        many(6,j=>rect(-5,-19+6*j,10,3,'#728ec1',1)) + dot(0,21,4,'#ffdc78') + dot(0,21,13,glow))) +
      rect(-33,-17,66,19,'#f4a039',3) + rect(-33,-16,66,3,'#ffda7f') +
      many(6,i=>rect(-16+i*6,-9,3,7,'#664059',1)) + dot(-26,-7,3,'#fff2aa') + dot(26,-7,3,'#fff2aa') +
      rect(-31,5,62,11,'#202750',3) + p(steel,'M-29 15H29L0 70Z') +
      many(4,i=>stroke('#384e89',5,`M${-25+i*6} ${23+i*12}l${51-i*12} ${-10+i*2}`)) +
      stroke('#daf8ff',1.4,'M-25 27l51-10M-17 39l35-7M-10 50l22-4'));
    return dot(203,105,136,glow) + glints('#deefff',65,14,186) +
      p('#39366f','M0 0h360v123l-32-40-15 28-17-82-24 27-20-33-27 9-7 35-8-26-27-20-5 14-25-1-26 29-31 2-29 44-36-16L0 119Z') +
      p('#252457','M0 0h360v85l-23-54-5 23-29-40-35 9-23-11-19 11-36-8-53 9-11 22-15-13-44 56L44 73 0 141Z') +
      stroke('#8e95f1',1.1,'M114 22L63 128m60-85L75 144m101-115-19 29M135 34 98 112',.65) +
      gem(102,153,1.5,-20) + gem(115,159,.8,14) + gem(291,137,1.45,18) + gem(269,159,1.2,5) +
      p(mid,'M0 180l90-42 31 15 64 23 40-12 7-12 63-27 65-28v123H0Z') +
      rig + oval(228,156,50,26,glow) + `<g fill="#fff9ab">${star(228,156,17)}${star(247,147,6)}</g>` +
      many(15,i=>group(`rotate(${i*24} 228 156)`,stroke('#ffeaac',.6+i%3*.3,`M228 ${137-i%3*4}v-${4+i*9%23}`))) +
      p(ink,'M0 99l45 29 54 31 35-1 37 14 43 2 13-12 16 4 25-17 35-6 57-49v126H0Z') +
      p('#34356a','M245 166l23-17 35-6-12 23 69-46v24l-48 23-31 16Z') +
      gem(322,179,1.19,-18) + gem(333,182,.94,12) + rect(0,163,360,57,shade);
  }

  function mintworks({ink, night, light, gradient, glow, shade, p, stroke, rect, dot, oval, group, at, glints}) {
    const gold = gradient('gold',['#fff9bf','#ffc354','#ef842e','#a04121'],'x2=".45" y2="1"');
    const coin = (x,y,s) => at(x,y,
      dot(0,5,49,'#762927') + dot(0,0,49,gold) + dot(0,0,46,'#fff5af') + dot(0,0,43,gold) +
      dot(0,0,37,'#bd5721') + dot(0,1,35,'#ffad35') +
      many(28,i=>group(`rotate(${i*360/28})`,stroke('#ac5126',1.25,'M0-39v-3',.78))) +
      p('#c9641c','M0-25 8-6 26 2 8 10 0 29-8 10-26 2-8-6Z') +
      p('#fff4ab','M0-28 8-8 26 0 8 8 0 26-8 8-26 0-8-8Z') +
      p('#ffda7a','M0 0V-28L8-8 26 0ZM0 26-8 8-26 0H0Z'),s);
    const gear = (x,y,s,c) => at(x,y,
      many(12,i=>group(`rotate(${i*30})`,rect(-6,-44,12,18,c,2))) +
      dot(0,0,36,c) + dot(0,0,27,night) + dot(0,0,16,c) + dot(0,0,7,ink),s);
    const stack = (x,y,n) => at(x,y,many(n,i=>
      oval(0,3-i*5,24,7,'#9a3f1b') + rect(-24,-i*5,48,3,'#eda13b') +
      oval(0,-i*5,24,6,'#ffe493') + oval(0,-i*5,20,4,'#ec9a33')));
    return dot(190,93,131,glow) + gear(103,83,1.3,'#853e36') + gear(290,71,1.08,'#813e36') +
      many(5,i=>rect(i*71,10,3,145,'#713238')) +
      p(night,'M0 0h360v28H254v-9H144v9H0ZM0 53h71v113H0ZM326 43h34v113h-34Z') +
      gear(55,139,1.6,ink) + gear(348,106,1.3,ink) +
      rect(156,0,80,29,'#5e2830',3) + rect(145,23,102,13,'#803c2a',3) + rect(143,35,106,4,'#f4b74e') +
      glints('#fff4af',53,39,131) + rect(0,152,360,68,ink) + rect(0,153,360,4,'#e58d39') +
      many(13,i=>dot(30*i,175,12,'#804331') + dot(30*i,175,7,'#421e2d') + dot(30*i,175,3,light)) +
      stack(104,151,5) + stack(278,151,7) + stack(309,155,3) +
      dot(197,101,89,glow) + group('rotate(12 197 97)',coin(197,97,1.06)) +
      `<g fill="#ffffdc">${star(162,60,11)}${star(244,106,8)}${star(267,118,5)}</g>` +
      stroke('#ffbe4c',1,'M0 192h360M0 196h360',.62) + rect(0,177,360,43,shade);
  }

  function sandbox({ink, light, gradient, glow, p, stroke, rect, dot, oval, group, at, glints}) {
    const brine = gradient('brine',['#7befff','#3596ed','#65439e']);
    const salt = gradient('salt',['#fff5f1','#ffcaea','#af72fb'],'x2=".6" y2="1"');
    const crystal = (x,y,r,s) => at(x,y,group(`rotate(${r})`,
      p(salt,'M-10 4v-35L0-48 10-32V6L1 12Z') + p('#ffffff','M-10-31 0-48-1-27 0 10-10-2Z',.62) +
      p('#b378ff','M0-27 10-32 10 4 0 10Z',.57) + stroke('#fff6fe',.8,'M-10-31 0-26 10-32 0-48Z')),s);
    const cube = (x,y,s,c) => at(x,y,p(c,'M-5-3 0-6 5-3V3L0 6-5 3Z') +
      p('#fff','M-5-3 0-6 5-3 0 0Z',.59) + p(ink,'M0 0 5-3V3L0 6Z',.36),s);
    return p(ink,'M0 0h360v220H0Z',.34) + dot(191,107,129,glow,.84) +
      many(17,i=>stroke('#f9cdff',.55,`M${i*32-285} 220l440-220M${i*32+85} 220l-440-220`,.18)) +
      glints('#e0f1ff',69,19,156) + oval(189,183,115,13,ink,.55) +
      p('#492f82','M111 98l79-42 79 42v49l-79 42-79-42Z') +
      p(brine,'M190 139l79-41v49l-79 42Z') +
      p('#b797ff','M111 98l79-42 79 42-79 42Z') +
      many(6,i=>many(9,j=>p(i<2?'#e2bdf2':(i+j)%5===0?'#f2aee0':'#ae88f5',`M${114+j*8.25} ${104+i*7.1+j*4.38}l7 3.6v6l-7-3.7Z`,.5+(i+j)%4*.12))) +
      p('#79f8ff','M122 99l60-35 78 35-71 36Z') + p('#439ee7','M137 100l57-33 58 32-60 32Z') +
      stroke('#f5f6ff',1.1,'M111 98l79 42 79-42M190 140v49l79-42V98m-79 91-79-42V98',.85) +
      stroke('#93ebff',1,'M199 149l30-16m-10 14 39-21m-42 33 22-12',.85) +
      crystal(180,94,-34,.85) + crystal(206,96,28,.9) + crystal(189,101,-5,1.39) +
      crystal(172,109,-49,.57) + crystal(203,112,45,.56) +
      many(18,i=>cube(184+(i%2?1:-1)*(15+(i*29)%85),40+(i*31)%85,.42+(i%5)*.15,i%3?'#d899ff':'#6de5ee')) +
      group('rotate(-14 184 111)',stroke('#edc6ff',.85,'M83 101Q49 130 183 128T292 95',.72)) +
      `<g fill="#fff9fe">${star(190,36,7)}${star(156,92,5)}${star(268,98,6)}</g>`;
  }

  function runner({ink, light, gradient, glow, shade, p, stroke, rect, dot, oval, group, at, glints, hills}) {
    const enamel = gradient('enamel',['#ffce83','#ff7957','#ce3960']);
    const post = (x,y,s) => at(x,y,
      rect(-2,-54,4,54,'#492240') + many(4,i=>many(3,j=>rect(j*7,-54+i*6,7.1,6.1,(i+j)%2?ink:'#fff1c0'))),s);
    const chassis = group('translate(191 94) rotate(-12)',
      stroke('#422144',6,'M-44-2l-18-10v-12') + dot(-62,-25,6,'#f49646') + dot(-62,-26,3,'#fffaa2') +
      p('#ffe193','M-31-27l6-11H8l11 12Z') + rect(-48,-28,96,59,'#73284c',15) +
      rect(-48,-30,96,56,enamel,15) + rect(-41,-24,82,43,'#392548',11) + rect(-36,-21,73,35,'#1e2346',9) +
      p('#37527a','M-15-21h17l-27 35h-8ZM6-21h5l-27 35h-4Z',.63) +
      rect(5,-14,7,19,'#88fff3',3) + rect(22,-14,7,19,'#88fff3',3) +
      stroke('#ffe5ac',1.25,'M-29-28H32Q45-27 46-11M-44 15q3 8 12 8h60') +
      many(3,i=>rect(-37+i*6,20,3,3,'#792747',1)));
    const limbs = 'M169 111l-30 35-32-11M222 105l16 28 16 2 15-6';
    return dot(234,92,117,glow) + dot(236,88,58,light) +
      many(9,i=>rect(168,83+i*7,136,1.2+i*.57,'#ed897a')) +
      glints('#ffe4ca',38,18,93) + hills('#b76786',125,22,1) + hills('#733d71',137,17,2.4) +
      many(18,i=>stroke('#ffe0a6',.45+i%4*.28,`M${52+i*17%84} ${46+i*41%93}l${-20-i%6*6} 5`,.73)) +
      post(287,123,.87) + post(72,169,.64) +
      p(ink,'M0 165l90-8 64 20 60-38 97-22 49-19v122H0Z') +
      p('#a43a63','M0 165l90-8 64 20 60-38 97-22 49-19v14l-44 16-96 24-63 39-76-25-81 8Z') +
      stroke('#ffdc88',2.2,'M0 165l90-8 64 20 60-38 97-22 49-19') +
      many(4,i=>stroke('#e96057',3,`M${229+i*17} ${161-i*4}l7 3-4 6`)) +
      stroke(ink,14,limbs) + stroke('#ffebbd',9,limbs) + dot(139,146,6,'#ff8062') +
      dot(238,133,6,'#ff8562') + oval(114,138,11,6,'#d94359') + chassis +
      stroke('#fff5c7',1.55,'M250 127l-6-9m13 6 5-11m11 5 6-7M84 146l20 9m-8-16-17-5') +
      `<g fill="#fffba4">${star(265,128,7)}${star(231,59,4)}</g>` + rect(0,174,360,46,shade);
  }

  function logging({ink, light, gradient, glow, shade, p, stroke, rect, dot, oval, group, at, glints, hills}) {
    const cab = gradient('cab',['#ffe294','#fea936','#d5622e']);
    const pine = (color,n,y,s) => `<g fill="${color}">${many(n,i=>tree(i*360/(n-1),y+5*Math.sin(i*2),s*(.62+i%4*.17)))}</g>`;
    const wheel = x => at(x,23,
      dot(0,0,17,ink) + dot(0,0,11,'#536473') + dot(0,0,9,'#a9bfc4') + dot(0,0,4,'#243746') +
      many(6,i=>group(`rotate(${i*60})`,dot(0,6.5,.94,ink))));
    const log = (x,y) => at(x,y,
      rect(0,-12,47,24,'#653b2a',5) + rect(0,-10,46,6,'#a5562b',2) +
      stroke('#d78244',1,'M9-6h27M20 0h20M28 6h15') + dot(0,0,13,'#633025') +
      dot(0,0,11.5,'#ffc477') + dot(0,0,8,'#e3883d') + dot(0,0,6.5,'#ffc477') +
      dot(0,0,3,'#cc6f32') + stroke('#9a5b30',1,'M3 1l8-4M-7 4l-3 4'));
    const truck = at(191,112,
      rect(-84,-6,158,32,ink,5) + log(-65,-17) + log(-39,-17) + log(-52,-39) +
      rect(-79,-6,100,14,'#9b482d',2) + rect(-83,-8,103,5,'#ffcf69') +
      stroke('#342e32',4.8,'M-82 6v-39m95 37v-43') + rect(-79,10,95,4,'#c27a39') +
      p(cab,'M18 15v-53l5-6h33L72-15l10 3v31H16Z') +
      p('#1d4054','M25-37h27l13 23H25Z') + p('#67afb1','M28-34h21l9 16H28Z') +
      p('#c5f2d6','M46-34l-8 16h-7l8-16Z',.67) +
      rect(27,-9,10,3,'#523031',1) + rect(67,-6,15,7,'#fff9b2',1) + rect(65,9,21,9,'#8c4732',2) +
      stroke('#f47a33',2,'M20 0H58M23 6H41') + wheel(-58) + wheel(-21) + wheel(49),1.01);
    return dot(237,68,112,glow) + dot(237,68,41,'#fff2b5') +
      hills('#73a987',90,30,.32) + hills('#407668',119,24,1.1) +
      pine('#255959',27,143,.97) + pine('#103b41',13,157,.66) +
      `<g fill="${ink}">${tree(316,167,1.82)}${tree(59,163,1.5)}${tree(356,158,1.15)}</g>` +
      rect(0,149,360,71,'#987047') + rect(0,149,360,3,'#f3d78a') +
      stroke('#ffd987',1.5,'M58 162h96m45-4h110M34 175h82m112-3h34m12-4h61',.72) +
      oval(196,154,99,6,ink,.63) + p('#fff09b','M265 105l96-1v36l-98-29Z',.23) +
      many(8,i=>dot(77+i*8,137+i%3*3,12-i,'#ffd989',.28)) +
      truck + glints(light,20,42,70) + hills(ink,190,13,.66) + rect(0,163,360,57,shade);
  }

  function expedition({ink, light, gradient, glow, shade, p, stroke, rect, dot, oval, group, at, hills, glints}) {
    const leather = gradient('leather',['#e78b46','#ac4b34','#643036']);
    const flap = gradient('flap',['#ffbd64','#ed7843','#bf462e']);
    const steel = gradient('steel',['#fff4bb','#a4d6cd','#477d88'],'x2="1" y2=".3"');
    const blade = group('translate(232 85) rotate(36)',
      p(steel,'M-10 3v-40L0-65 10-37V3Z') + p('#628999','M0-65 10-37V3H0Z') +
      stroke('#ffefb8',1,'M-8-32 0-55V0') + rect(-18,0,36,6,'#f4a447',2));
    const satchel = at(187,117,
      stroke('#542939',9,'M-18-41v-14q18-16 36 0v14') + stroke('#eda358',2,'M-20-51q4-15 20-15t20 15') +
      rect(-60,-23,120,68,'#4c2937',12) + rect(-55,-42,110,90,'#411e2d',15) +
      rect(-50,-43,100,85,leather,14) + rect(-63,-5,18,38,leather,5) + rect(45,-5,18,38,leather,5) +
      rect(-65,-9,20,14,flap,4) + rect(45,-9,20,14,flap,4) +
      rect(-34,11,68,27,'#8f3628',7) + rect(-34,9,68,10,'#f09a4c',4) +
      p(flap,'M-54-17Q-52-49-34-48H35Q53-48 54-17V-5L0 10-54-5Z') +
      stroke('#ffcf7f',1.1,'M-51-22Q-49-46-34-45H33Q48-45 51-22M-50-9 0 5 50-9') +
      [-31,31].map(x=>at(x,0,rect(-5,-45,10,71,'#653027',3) + rect(-4,-46,8,65,'#ffca6a',2) +
        rect(-8,-9,16,14,'#7a3621',3) + rect(-7,-9,14,12,'#ffda77',2) + rect(-4,-6,8,6,'#a3552a'))).join('') +
      p('#6b3027','M0-27 18-6 0 16-18-6Z') + p('#ffd176','M0-29 16-8 0 13-16-8Z') +
      p('#1e847e','M0-24 12-8 0 7-12-8Z') + p('#92fbe1','M0-24 12-8H0L-8-3-12-8Z') +
      dot(0,25,3,'#ffdc8b'));
    return dot(199,88,125,glow) + dot(199,88,59,light) +
      hills('#b24937',122,35) + hills('#793335',141,27,1.2) +
      `<g fill="#512538">${many(17,i=>tree(i*23,164,.65+i%3*.2))}</g>` +
      `<g fill="${ink}">${tree(301,179,1.67)}${tree(345,173,2.1)}${tree(71,180,1.45)}</g>` +
      p('#532334','M0 167l89-6 47-1 42-14 54 9 54 3 74 20v42H0Z') +
      oval(191,165,98,11,ink,.8) + blade +
      group('translate(145 81) rotate(-22)',rect(-35,-24,61,37,'#f2ba6e',7) +
        dot(-28,-5,18,'#9d5333') + dot(-28,-5,15,'#ffd990') + dot(-28,-5,10,'#d67d42') +
        dot(-28,-5,7,'#ffe4a0') + rect(-4,-25,9,39,'#91503a',2)) +
      satchel + glints('#ffd68b',49,38,142) + `<g fill="#fff7bf">${star(187,105,6)}${star(261,46,6)}</g>` +
      p(ink,'M0 178l64-11 26 7 39 17 45-8 103 4 83-30v63H0Z') + rect(0,164,360,56,shade);
  }

  // Stage, tile and collection can display independent copies of the same artwork.
  let coverSerial=0;
  function cover(id,idx=0,large=false){
    if(id==='tavern')return '<img class="ar-cover" src="../vendor/pier/tavern-cover.jpg" alt="" draggable="false">';
    if(id==='overdrive')return '<img class="ar-cover" src="../vendor/pier/overdrive-cover.png" alt="" draggable="false">';
    const ns='ar-'+id+(large?'-stage-':'-tile-')+(++coverSerial)+'-';
    if (posterScenes[id]) return sceneCover(id,ns,large);
    if (id==='blackice'||id==='pachinko') return nightCover(id,large,ns);
    if(id==='road')return "<svg xmlns=\"http://www.w3.org/2000/svg\" class=\"ar-cover\" viewBox=\"0 0 240 150\" preserveAspectRatio=\"xMidYMid slice\" aria-hidden=\"true\"><defs><linearGradient id=\"rrSky\" x2=\"0\" y2=\"1\"><stop stop-color=\"#452a54\"/><stop offset=\".36\" stop-color=\"#f36b46\"/><stop offset=\".60\" stop-color=\"#ffc572\"/></linearGradient></defs><path fill=\"url(#rrSky)\" d=\"M0 0H240V150H0Z\"/><circle cx=\"136\" cy=\"59\" r=\"35\" fill=\"#ffd57a\" opacity=\".42\"/><circle cx=\"136\" cy=\"59\" r=\"31\" fill=\"#fff2b3\"/><g shape-rendering=\"crispEdges\"><path fill=\"#ffb077\" opacity=\".68\" d=\"M2 28h51v-4h16v4h19v3H2zm158 12h31v-3h20v2h29v4h-80zM67 55h57v2H67zm80-7h27v2h-27z\"/><path fill=\"#a25253\" d=\"M0 46h20v7h9v6h13v-3h17v6h17v-7h6v-2h6v-6h4v6h9v9h6v6h14v3h30v-4h9v-8h6V47h4v9h5v5h8v-8h8v3h7v-3h9V41h8v10h8v5h17v33H0Z\"/><path fill=\"#522d44\" d=\"M0 32h6v8h8v17h12V46h9v14h12v6h21v-5h9v9h29v4h38v-2h19v-4h12v-5h7v2h9v-9h11v3h20V42h4V30h6v19h8v51H0Z\"/><path fill=\"#37243b\" d=\"M0 92h240v58H0z\"/><path fill=\"#634154\" d=\"M0 85h240v7H0z\"/><path fill=\"#c66c53\" d=\"M0 90h240v2H0zm0 34h240v3H0z\"/><path fill=\"#ffc874\" d=\"M5 107h26v2H5zm54 0h26v2H59zm54 0h26v2h-26zm54 0h26v2h-26zm54 0h19v2h-19z\"/><g stroke=\"#272037\" fill=\"none\"><path stroke-width=\"3\" d=\"M39 91V29M24 35h30M200 90V42m-10 5h21\"/><path stroke-width=\"1.3\" d=\"M-5 39q11 27 35-5 42 15 69 0M198 46q21 21 47-30M48 34q28 13 55 2\"/></g><path fill=\"#241e32\" d=\"M5 91v-9h12l6-6h15l6 6h9v9zM208 90V78h9l10-12h13v25z\"/><path fill=\"#2c2032\" d=\"M134 34l5 2 4-3-4 5zm30-11 5 2 3-3-3 5zm-7 9 4 2 3-3-3 5z\"/><path fill=\"#251e31\" d=\"M77 57h5V47h3V44h14v4h2v6h5v4h-3v10h-5v4h8v-4h9V56h18v9h-9v7h-8v8H98v11h4v12h4v12h7v5H95v-10h-4V97h-6v10h-6v9h5v5H67v-10h5V97h6V85h-6V67h5z\"/><path fill=\"#e39960\" d=\"M94 58h8v6h-4v5h-5zm6 15h10v-4h6v-5h6v6h-8v6h-14z\"/><path fill=\"#c58961\" d=\"M90 56h12v8h-4v5h-6v-4h-3v-6h3zm21 12h9v5h-9z\"/><path fill=\"#382334\" d=\"M96 58h6v2h-6zm-1 6h7v2h-7zM79 55h29v3H79z\"/><path fill=\"#945139\" d=\"M85 51h15v3H85z\"/><path fill=\"#d1b08a\" d=\"M116 56h17v1h-17zm1 7h5v2h-5z\"/><path fill=\"#567485\" d=\"M80 69h10v4h10v9h-6v5H79zm-1 24h5v8h-5zm11 0h7v10h-4v-6h-3z\"/><path fill=\"#ffe0a4\" d=\"M85 44h14v2H85zm16 10h5v2h-5zm14 2h18v2h-18zm-21 14h9v2h-9z\"/><path fill=\"#ffba40\" d=\"M133 59l10-7-3 6 23 1-22 3 3 6z\"/><path fill=\"#fffbd2\" d=\"M133 60l6-2 10 1-11 3z\"/><path fill=\"#251f32\" d=\"M159 69h5v-5h9v6h7v17h-3v8h4v7h-9v-9h-4v9h-7v-5h3V81h-10v-5h12v-3h-7zm41 0h7V54h12v5h6v20h-5v20h-8v-8h-3v9h-11v-5h6V79h-11v-5h7z\"/><path fill=\"#ffcd66\" d=\"M161 67h4v2h-4zm46-7h4v3h-4z\"/><path fill=\"#261f2f\" d=\"M170 52h3v-6h19v4h4v17h8v18h-7v9h7v14h5v8h-15v-11h-5v-9h-5v14h-6v8h-14v-5h7v-9h5V85h3V74h-20v4h-7v-9h5v-4h18v-4h-5Z\"/><path fill=\"#75926e\" d=\"M170 53h15v7h-4v6h-6v-6h-5zm-15 15h14v4h-12v4h-5v-5h3z\"/><path fill=\"#d76544\" d=\"M178 67h13v5h6v13h-13v-9h-6z\"/><path fill=\"#ffda5b\" d=\"M170 54h6v3h-6zm-12 10h6v2h-6zm15-18h16v2h-16z\"/><path fill=\"#26333c\" d=\"M172 58h6v2h-6zM185 71h4v5h6v3h-8zm-8 12h6v2h-6z\"/><path fill=\"#ccd092\" d=\"M171 53h9v1h-9v-1zm-10 15h-9v2h9z\"/><path fill=\"#fff2af\" d=\"M121 55h4v2h-4zm51 4h2v2h-2z\"/><path fill=\"#141a2c\" d=\"M0 139h13v-5h34v3h36v-4h66v-3h50v4h5v-6h36v22H0z\"/></g></svg>".replaceAll('rrSky',ns+'sky');
    const [a,b,c,d]=sky[id];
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
    const sun=dot(122,62,32,c,.22)+dot(122,62,27,c,.88)+dot(122,62,24,'#fff7ce',.54);
    const tower=(x,y,z)=>group('translate('+x+' '+y+') scale('+z+')',fill(d,'<path d="M-21 10l10-17 3-43-3-6 4-4 7-28 7 28 4 4-3 6L11-7l10 17Z"/>')+line(c,'M-8 -52h16m-15 4h12M-5-36l-1 12M0-39v9',1.5));
    let scenery=sun+mountain(a,93,.55),art='';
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
    }
    const base=mountain(d,114,.86)+mountain(d,128,1);
    return '<svg class="ar-cover" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+bg+scenery+art+base+fill(c,many(10,()=>star(22+rnd()*201,15+rnd()*98,1+rnd()*2)),.72)+'</svg>';
  }

  // The host mounts the overlay lazily and signals its first opening after building the decks.
  function bindGalleryRails() {
    const rail = document.querySelector('#v38ArcadeOverlay .ar-rails');
    if (!rail) return;
    window.removeEventListener('isle-play',bindGalleryRails);
    const decks = [...rail.querySelectorAll('.ar-deck')];
    const [prev,next] = rail.querySelectorAll('.ar-rail-step');
    const current = () => decks.find(deck => !deck.hidden);
    function edges() {
      const deck = current();
      const limit = deck ? deck.scrollWidth - deck.clientWidth : 0;
      prev.hidden = next.hidden = limit <= 1;
      prev.disabled = !deck || deck.scrollLeft < 1;
      next.disabled = !deck || deck.scrollLeft >= limit-1;
    }
    function reveal(tile) {
      const deck = current();
      if (!deck || !deck.clientWidth) return;
      tile ??= deck.querySelector('.active');
      if (tile && deck.scrollWidth > deck.clientWidth) {
        // The host focuses the card with preventScroll. Keep its outline inside the unfaded area.
        const inset = parseFloat(getComputedStyle(deck).paddingLeft);
        const left = tile.offsetLeft - deck.scrollLeft;
        const right = left + tile.offsetWidth + inset - deck.clientWidth;
        if (left < inset) deck.scrollLeft += left-inset;
        else if (right > 0) deck.scrollLeft += right;
      }
      for (const control of [prev,next]) control.setAttribute('aria-controls',deck.id);
      edges();
    }
    const changes = new MutationObserver(() => reveal());
    // Fit an integer number of cards between the arrows, including at fractional DPI.
    const sizes = new ResizeObserver(entries => {
      for (const {target:deck,contentRect} of entries) {
        if (!contentRect.width || !deck.childElementCount) continue;
        const style = getComputedStyle(deck);
        const gap = parseFloat(style.columnGap);
        const min = parseFloat(style.getPropertyValue('--card-min'));
        const fit = Math.floor((contentRect.width + gap) / (min + gap));
        const columns = Math.max(1,Math.min(deck.childElementCount,fit));
        deck.style.setProperty('--rail-card',((contentRect.width + gap) / columns - gap) + 'px');
      }
      reveal();
    });
    for (const deck of decks) {
      changes.observe(deck,{subtree:true,attributes:true,attributeFilter:['hidden','aria-pressed']});
      sizes.observe(deck);
      deck.addEventListener('scroll',edges,{passive:true});
      deck.addEventListener('focusin',e => reveal(e.target.closest('[data-game]')));
      deck.addEventListener('wheel',e => {
        if (e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY || deck.scrollWidth <= deck.clientWidth) return;
        e.preventDefault();
        const [first,second] = deck.children;
        if (second) deck.scrollLeft += Math.sign(e.deltaY) * (second.offsetLeft - first.offsetLeft);
      },{passive:false});
    }
    for (const step of [prev,next]) step.addEventListener('click',event => {
      const deck = current();
      if (!deck) return;
      const buttons = [...deck.querySelectorAll('[data-game]')];
      const inset = parseFloat(getComputedStyle(deck).paddingLeft);
      const tile = step === next
        ? buttons.find(b => b.offsetLeft + b.offsetWidth > deck.scrollLeft + deck.clientWidth - inset + 1)
        : buttons.reverse().find(b => b.offsetLeft < deck.scrollLeft + inset - 1);
      if (!tile) return;
      deck.scrollLeft = step === next
        ? tile.offsetLeft-inset : tile.offsetLeft + tile.offsetWidth + inset - deck.clientWidth;
      // A paging button may disappear as it reaches the end. Keep keyboard focus on the rail.
      if (event.detail === 0) tile.focus({preventScroll:true});
      edges();
    });
    reveal();
  }
  window.addEventListener?.('isle-play',bindGalleryRails);

  const markup=`
   <header class="ar-top">
    <div class="ar-top-left">
     <button type="button" id="v38aBtnClose" title="返回终端  Esc" aria-label="返回终端">${icon('back')}<span>终端</span></button>
     <button type="button" id="v38aBtnBack" hidden>${icon('back')}大厅</button>
     <i></i><div><h2 id="v38aHeadTitle">星海游乐场</h2><small id="v38aHeadSub" hidden></small></div>
    </div>
    <nav id="arSections" aria-label="游戏分类">
      <button type="button" data-section="action" aria-pressed="true">${icon('battle')}演武挑战</button>
      <button type="button" data-section="workshop" aria-pressed="false">${icon('casual')}休闲工坊</button>
      <button type="button" data-section="studio3d" aria-pressed="false">${icon('cube')}3D 空间馆</button>
      <button type="button" id="tsArcadeHall" title="走进星海长廊" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V10a8 8 0 0 1 16 0v11H4Z M8 21V11a4 4 0 0 1 8 0v10M2 21h20 M11 3v2 M2 12h5m10 0h5"/></svg>星海长廊</button>
    </nav>
    <div class="v38a-rtabs" id="v38aRunTabs" hidden></div>
    <div class="ar-top-right">
     <span class="ar-coins" title="辉晶余额">${icon('gem')}<b id="v38aCrysCount">0</b></span>
     <span class="v38a-pier-status" id="v38aPierStatus" hidden></span><button type="button" id="v38aBtnPierPause" hidden>暂停</button>
     <button type="button" id="arFiles" title="整包备份、恢复与跨设备同步" aria-label="游戏存档与同步" aria-haspopup="dialog"><svg class="ar-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v5H3zM5 9v11h14V9m-9 4h4"/></svg><span>存档</span></button>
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
      <div class="ar-insights"><span id="v38aBRec"></span><button id="arRules" aria-controls="arDrawer" aria-haspopup="dialog" type="button">${icon('book')}玩法说明</button></div>
      <div id="v38aBOpts" role="group" aria-label="挑战模式"></div>
      <div class="ar-enter"><button type="button" id="v38aBtnGo"></button><button type="button" id="arPetCats" title="精细造型与触摸互动，共享经典关卡通关记录" hidden>互动版</button><button type="button" id="arSetup" aria-controls="arDrawer" aria-haspopup="dialog">${icon('team')}出战整备</button></div>
    </section>
    <div id="arSceneTools">
      <button type="button" id="v38aBtnStageBg"></button>
      <button type="button" id="arShowPose" aria-controls="arDrawer" aria-haspopup="dialog">${icon('play')}动作预览</button>
    </div>
    <div id="arCast">
      <button type="button" data-crew="-1" aria-label="上一位角色">${icon('left')}</button>
      <button type="button" id="arIdentity" aria-controls="arDrawer" aria-haspopup="dialog" title="选择出战角色"><img id="arPortrait" alt=""><span id="v38aHeroTag"></span></button>
      <button type="button" data-crew="1" aria-label="下一位角色">${icon('right')}</button>
    </div>
    <button id="arEndPose" type="button" hidden>${icon('close')}退出预览</button>
   </div>
   <div class="ar-rails">
    <button type="button" class="ar-rail-step" aria-label="向左浏览游戏" hidden>${icon('left')}</button>
    <nav id="v38aModeDeck" class="ar-deck" aria-label="演武游戏"></nav>
    <nav id="v38aPierStrip" class="ar-deck" aria-label="工坊游戏" hidden></nav>
    <nav id="v38aStudio3dStrip" class="ar-deck ar-deck-3d" aria-label="3D 空间馆" hidden></nav>
    <button type="button" class="ar-rail-step" aria-label="向右浏览游戏" hidden>${icon('right')}</button>
   </div>
   <div id="arShade" hidden>
     <section id="arDrawer" role="dialog" aria-modal="true" aria-labelledby="arDrawerName">
       <header><h2 id="arDrawerName"></h2><button type="button" id="arDismiss" title="关闭" aria-label="关闭">${icon('close')}</button></header>
       <nav id="arKitTabs" aria-label="整备分类"><button data-kit="crew">出战角色</button><button data-kit="loadout">佩刀与赐福</button></nav>
       <div id="arKitBody" tabindex="0" role="region" aria-labelledby="arDrawerName">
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
