'use strict';
// The launcher uses a shared scene, a selection rail and an optional setup sheet.
window.ArcadeGallery = (() => {
  const info={
    tavern:['盲杯对弈','从「恋爱剧情」选一位来客。五位来客各有六夜故事，每个结局都会收到不同的第七夜邀约。','剧情中输赢都能继续，听见两次私语，第六夜可多选一种回答。在第七夜拼留言、挂灯签或叩窗，选好后确认。单席再见，完成她的新约定还能多听一句。每位来客独立续存。自由酒局里，醉意先满 6 点的一方落败。自饮清露可再行动。碰杯时先选自己的杯子，再选她的杯子，确认前可以对调。达成「本席约定」可额外查验一次并收藏专属信物；根据桌边小叙与羁绊深浅，胜负落幕时将展映五位来客三阶亲密度哥特画框终局 CG，手记「终幕画廊」与「窗边剧场」随时回看。「杯中幻夜」可五夜连播。「灯下残局」会保留你暂存的酒局。',[['← / →','翻阅剧情'],['1 / 2 / 3','选取盲杯'],['E','查验'],['D / R','自饮 / 递给她'],['C / X','发起或确认碰杯 / 对调'],['Space','按住快进 / 推进终幕'],['H / F','观景 / 宽幕切换'],['Esc','取消选杯 / 暂停 / 跳过终幕']]],
    blackice:['雨夜牌局','在霓虹雨夜中打出一手好牌。打磨破甲技巧，或去六门试炼里挑选强化，挑战限手通关。','按回车发牌，决定看牌还是闷跟。手动完成牌局可积攒印记，集齐五枚后领取奖励。自由牌局和六门试炼分别保存。',[['Enter','发牌 / 主操作'],['1','看牌'],['2','跟注'],['3 / 4','加注'],['5 / 6','比牌 / 全押'],['F','弃牌']]],
    pachinko:['物理弹珠','瞄准机关，让弹珠穿过磁极、传送环和旋转装甲。一路深入井底，或用有限的弹珠挑战八项试炼。','左右微调落点，观察弹珠被撞偏的轨迹。看准闸门开启的瞬间连续放珠，能量攒满后引爆狂热。主局进度与试炼成绩分别保存。',[['Z','按住连续放珠'],['← / →','移动发射器'],['↑ / ↓','切换楼层'],['E','释放技能'],['F','引爆狂热'],['P','局内暂停']]],
    road:['横版生存','在暮色中守住公路。瞄准薄弱处，绕开尸群，在休整时购买武器、合成配件。','停步点射可以缩小散布。迅捷丧尸会绕行，重型丧尸会砸毁路障。配件三合一升品，强化会保留。生存进度按天保存。',[['WASD','移动换道'],['鼠标左键','按住连射'],['Q / E','换枪 / 近战'],['R / 空格','换弹 / 脚踢'],['1 – 4','道具，回车投放'],['Esc / F','暂停 / 切换大画面']]],
    spaceport:['星港经营 · Roguelike','蓝图测控重制版。统筹地月、火星、木卫冰海与比邻星跃迁港，搭配 32 枚任务协议、Heat 0–10 重生与二期总师祈愿 / 深渊 +15 强化 / 5 槽星港核芯。','平滑递减收益与物流/发射窗口瓶颈博弈。达成纪元目标后可重生结算蓝图核心与星尘矩阵并挑战更高 Heat 词缀；二期新增双 UP 蓝图祈愿（70/80/160 + 捕获明光 + 0–6 阶）、深空深渊柱/+15 强化继承，以及 5 槽星港核芯重构洗练。',[['点击发射场','检视并升级设施'],['拖动星球','旋转查看航线'],['祈愿 / 深渊 / 核芯','0–6 阶 · +15 继承 · +20 词条'],['纪元重生','叠加 Heat 0–10 词缀']]],
    sisyphus:['神话动作 · Roguelike','古希腊黑绘金箔重制版。推石攀峰、借势反震、征服 15 位山神，新增冥河黑曜峭壁、天穹雷霆圣峰、无尽 200 层与二期神殿祈愿 / 深渊 +15 强化 / 5 槽神谕圣遗物。','精准节奏与蓄力重砸决定推进速度。每次登峰触发神谕三选一并联动 5 套圣物羁绊；飞升轮回解锁不朽火种与 Fury 0–10 神罚。二期新增奥林匹斯双 UP 祈愿（70/80/160 + 捕获明光 + 0–6 命）、冥府深渊柱/+15 不碎强化与无损铭刻继承，以及 5 槽圣遗物 +20 跳点与三合一还圣。',[['点击 / Space','节奏推石与重砸'],['长按 / E','蓄力与反震招架'],['神谕祭坛','构筑四大流派圣物'],['祈愿 / 深渊 / 圣遗物','0–6 命 · +15 继承 · +20 词条']]],
    frontier:['多级火箭 · Roguelike','深空天文观测仪重制版。把握精准分离冲量，搭配 32 枚实验模组，跨越环带冰巨星群与暗星云奇点前哨，含二期深空跃迁祈愿 / 深渊残骸柱 +15 强化 / 5 槽量子核芯。','六维乘区引入软上限，Good / Perfect / Insane 分离拉出鲜明手感差距。跨空域触发三选一轨道异常；深空跃迁重生解锁 11 项永久科技与 Threat 0–10。二期新增双 UP 跃迁祈愿（70/80/160 + 0–6 同步阶）、星海深渊柱/+15 等离子尾焰强化继承，以及 5 槽量子核芯重构洗练。',[['Space / 点击','点火与精准分级分离'],['装配台','切换引擎与原型模组'],['跃迁 / 船坞 / 核芯','0–6 阶 · +15 继承 · +20 词条'],['跃迁协议','挑战 Threat 0–10']]],
    breeze:['3D 海岛建造','暖白陶瓷绘本 3D 重制版。全离线内联 Three.js，新增浮潮商船 28 张流派卡、Tide 0–10 扬帆重生与樱雪温泉/星夜珊瑚礁双生态 DLC。','释放 85%+ 3D 海岛视野。搭配 63 种工具与 17 种建筑风格激活邻接协同；也可随时切入无压力创作模式。支持第一人称漫步、拍照明信片与双生态主题切换。',[['拖拽 / 滚轮','旋转与缩放 3D 海岛'],['点击地块','建造/升级与触发协同'],['浮潮商船','三选一构筑四大流派'],['漫步 / 拍照','切换视角与导出明信片']]],
    zombie:['3D 战术防线','程序化 PBR 3D 战术沙盘重制版。全离线内联 Three.js r159，含 Outbreak 0–10、废港/极地双 DLC 与二期战术空投祈愿 / 3D 深渊光柱 +15 武器流光 / 5 槽战术核芯。','低眩光深炭灰战术调度界面，释放 80%+ 3D 营地视野。统筹碉堡火力、搬运工与三大补给站，第 10 波开放撤离重生并前往废港或极地前哨；二期新增双 UP 战术空投祈愿（70/80/160 + 0–6 星阶改弹道）、3D 史诗光柱/+15 枪械流光继承，以及 5 槽战术核芯重构洗练。',[['拖拽 / 滚轮','旋转缩放 3D 战术沙盘'],['补给 / 装备抽屉','升级补给站与武器装备'],['祈愿 / 深渊 / 核芯','0–6 阶 · +15 流光 · +20 词条'],['撤离 / 双 DLC','Outbreak 0–10 与新战区']]],
    pizza:['3D 窑烤经营','暖意意式手账 3D 重制版。全离线内联 Three.js r159，含 Rush 0–10、海滨/米其林双门店 DLC 与二期传奇主厨祈愿 / 3D 黄金深渊柱 +15 窑火 / 5 槽秘传香料匣。','手工拱顶砖窑与程序化 PBR 食材贴图，释放 80%+ 3D 餐馆全景。协调 6 道出餐工序并应对排队耐心瓶颈；二期新增双 UP 传奇主厨祈愿（70/80/160 + 0–6 阶质变）、3D 黄金食材光柱/+15 窑火锻造继承，以及 5 槽秘传香料匣重构洗练。',[['拖拽 / 滚轮','旋转缩放 3D 披萨工坊'],['经营抽屉','升级工位、帮厨与菜谱'],['祈愿 / 深渊 / 香料','0–6 阶 · +15 窑火 · +20 词条'],['拓店 / 双 DLC','Rush 0–10 与主题门店']]],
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
    cabin:['团子家园','十位团子住进错层暖木宅。摸摸它们，陪它们追球，或一起在露台荡秋千。','从角色库安排十位住户。团子会自己去吃点心、蹦床、爬猫架和休息。点头像找它，拖动团子可把它抱到家具上。看房模式保留原来的剖面、白模及楼层拆解。',[['轻点团子','摸摸并查看心情'],['按住拖动','抱到家具或空地'],['点头像','找到它并跟拍'],['点家具','邀请团子去玩'],['滚轮 / 空白处拖动','缩放 / 旋转镜头']]],
    wall60:['3D 越狱掘进','挥拳、吸尘、爆破，在左·前·右三面 60 米厚十阶 PBR 立体巨墙中掘出越狱通道。','面对 714,000 块十阶 PBR 砖岩、7 座隐藏密室与 10 张线索纸条。粉碎砖块吸入粉碎机换取金币，在商店升级拳套、吸尘器、炸药、TNT 与激光钻；可随时一键往返大厅与挖掘点、转动幸运转盘，或查看三面巨墙雷达寻找出口。',[['左键 / 长按','挥拳掘壁 / 激光掘进'],['WASD + 空格','第一人称移动与跳跃'],['1 - 4 / 滚轮','切换拳套 / 吸尘器 / 炸药 / TNT'],['B / Q · M · T','商店 · 三面巨墙雷达 · 转盘'],['H · E · F','回大厅/挖掘点 · 交互 · 吹尘']]],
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
  function nightCover(id,large){
    const card=id==='blackice',ns='bs-'+id+(large?'-stage':'-tile');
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

  function cover(id,idx,large=false){
    if(id==='tavern')return '<img class="ar-cover" src="../vendor/pier/tavern-cover.jpg" alt="" draggable="false">';
    if(id==='overdrive')return '<img class="ar-cover" src="../vendor/pier/overdrive-cover.png" alt="" draggable="false">';
    if (id==='blackice'||id==='pachinko') return nightCover(id,large);
    if(id==='road')return "<svg xmlns=\"http://www.w3.org/2000/svg\" class=\"ar-cover\" viewBox=\"0 0 240 150\" preserveAspectRatio=\"xMidYMid slice\" aria-hidden=\"true\"><defs><linearGradient id=\"rrSky\" x2=\"0\" y2=\"1\"><stop stop-color=\"#452a54\"/><stop offset=\".36\" stop-color=\"#f36b46\"/><stop offset=\".60\" stop-color=\"#ffc572\"/></linearGradient></defs><path fill=\"url(#rrSky)\" d=\"M0 0H240V150H0Z\"/><circle cx=\"136\" cy=\"59\" r=\"35\" fill=\"#ffd57a\" opacity=\".42\"/><circle cx=\"136\" cy=\"59\" r=\"31\" fill=\"#fff2b3\"/><g shape-rendering=\"crispEdges\"><path fill=\"#ffb077\" opacity=\".68\" d=\"M2 28h51v-4h16v4h19v3H2zm158 12h31v-3h20v2h29v4h-80zM67 55h57v2H67zm80-7h27v2h-27z\"/><path fill=\"#a25253\" d=\"M0 46h20v7h9v6h13v-3h17v6h17v-7h6v-2h6v-6h4v6h9v9h6v6h14v3h30v-4h9v-8h6V47h4v9h5v5h8v-8h8v3h7v-3h9V41h8v10h8v5h17v33H0Z\"/><path fill=\"#522d44\" d=\"M0 32h6v8h8v17h12V46h9v14h12v6h21v-5h9v9h29v4h38v-2h19v-4h12v-5h7v2h9v-9h11v3h20V42h4V30h6v19h8v51H0Z\"/><path fill=\"#37243b\" d=\"M0 92h240v58H0z\"/><path fill=\"#634154\" d=\"M0 85h240v7H0z\"/><path fill=\"#c66c53\" d=\"M0 90h240v2H0zm0 34h240v3H0z\"/><path fill=\"#ffc874\" d=\"M5 107h26v2H5zm54 0h26v2H59zm54 0h26v2h-26zm54 0h26v2h-26zm54 0h19v2h-19z\"/><g stroke=\"#272037\" fill=\"none\"><path stroke-width=\"3\" d=\"M39 91V29M24 35h30M200 90V42m-10 5h21\"/><path stroke-width=\"1.3\" d=\"M-5 39q11 27 35-5 42 15 69 0M198 46q21 21 47-30M48 34q28 13 55 2\"/></g><path fill=\"#241e32\" d=\"M5 91v-9h12l6-6h15l6 6h9v9zM208 90V78h9l10-12h13v25z\"/><path fill=\"#2c2032\" d=\"M134 34l5 2 4-3-4 5zm30-11 5 2 3-3-3 5zm-7 9 4 2 3-3-3 5z\"/><path fill=\"#251e31\" d=\"M77 57h5V47h3V44h14v4h2v6h5v4h-3v10h-5v4h8v-4h9V56h18v9h-9v7h-8v8H98v11h4v12h4v12h7v5H95v-10h-4V97h-6v10h-6v9h5v5H67v-10h5V97h6V85h-6V67h5z\"/><path fill=\"#e39960\" d=\"M94 58h8v6h-4v5h-5zm6 15h10v-4h6v-5h6v6h-8v6h-14z\"/><path fill=\"#c58961\" d=\"M90 56h12v8h-4v5h-6v-4h-3v-6h3zm21 12h9v5h-9z\"/><path fill=\"#382334\" d=\"M96 58h6v2h-6zm-1 6h7v2h-7zM79 55h29v3H79z\"/><path fill=\"#945139\" d=\"M85 51h15v3H85z\"/><path fill=\"#d1b08a\" d=\"M116 56h17v1h-17zm1 7h5v2h-5z\"/><path fill=\"#567485\" d=\"M80 69h10v4h10v9h-6v5H79zm-1 24h5v8h-5zm11 0h7v10h-4v-6h-3z\"/><path fill=\"#ffe0a4\" d=\"M85 44h14v2H85zm16 10h5v2h-5zm14 2h18v2h-18zm-21 14h9v2h-9z\"/><path fill=\"#ffba40\" d=\"M133 59l10-7-3 6 23 1-22 3 3 6z\"/><path fill=\"#fffbd2\" d=\"M133 60l6-2 10 1-11 3z\"/><path fill=\"#251f32\" d=\"M159 69h5v-5h9v6h7v17h-3v8h4v7h-9v-9h-4v9h-7v-5h3V81h-10v-5h12v-3h-7zm41 0h7V54h12v5h6v20h-5v20h-8v-8h-3v9h-11v-5h6V79h-11v-5h7z\"/><path fill=\"#ffcd66\" d=\"M161 67h4v2h-4zm46-7h4v3h-4z\"/><path fill=\"#261f2f\" d=\"M170 52h3v-6h19v4h4v17h8v18h-7v9h7v14h5v8h-15v-11h-5v-9h-5v14h-6v8h-14v-5h7v-9h5V85h3V74h-20v4h-7v-9h5v-4h18v-4h-5Z\"/><path fill=\"#75926e\" d=\"M170 53h15v7h-4v6h-6v-6h-5zm-15 15h14v4h-12v4h-5v-5h3z\"/><path fill=\"#d76544\" d=\"M178 67h13v5h6v13h-13v-9h-6z\"/><path fill=\"#ffda5b\" d=\"M170 54h6v3h-6zm-12 10h6v2h-6zm15-18h16v2h-16z\"/><path fill=\"#26333c\" d=\"M172 58h6v2h-6zM185 71h4v5h6v3h-8zm-8 12h6v2h-6z\"/><path fill=\"#ccd092\" d=\"M171 53h9v1h-9v-1zm-10 15h-9v2h9z\"/><path fill=\"#fff2af\" d=\"M121 55h4v2h-4zm51 4h2v2h-2z\"/><path fill=\"#141a2c\" d=\"M0 139h13v-5h34v3h36v-4h66v-3h50v4h5v-6h36v22H0z\"/></g></svg>".replaceAll('rrSky',large?'rrSkyL':'rrSkyS');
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
       if(id==='timber'||id==='tribe'||id==='cabin')extra+=fill(d,many(14,i=>tree(i*19,118,i>4&&i<9?.22:.36+rnd()*.63)));
       if(id==='dust'||id==='drill'||id==='wall60')extra+=fill(c,many(19,i=>group('translate('+rnd()*235+' '+(70+rnd()*36)+') rotate(25)', '<path d="M0 2l-4-13 3-7 5 4 1 10z"/>')),.38);
       if(id==='catomino')extra+=many(16,i=>dot(16+rnd()*210,72+rnd()*42,1.2+rnd()*1.6,'#fff8c4',.42+rnd()*.45));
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
    tribe:'<path fill="none" d="M-16-24v-9q0-20 32 0v10" stroke="#512e27" stroke-width="8"/><rect x="-38" y="-30" width="76" height="68" rx="11" fill="#6c3056"/><rect x="-33" y="-26" width="66" height="59" rx="9" fill="#bf5a37"/><path fill="#ed8549" d="M-38-15Q-38-34-19-33H22Q38-32 38-12V2L0 12-38 2Z"/><path fill="#ffe7a4" d="M-23-17h9v40h-9Zm37 0h9v40h-9Z"/><path fill="#fff4a9" d="M0-13L12 2 0 16-12 2Z"/>',
    spaceport:'<ellipse cx="0" cy="24" rx="46" ry="12" fill="none" stroke="#7fd8ff" stroke-width="1.8" stroke-dasharray="4 3"/><path fill="#143252" d="M-34 28h68v8h-68Z"/><path fill="#d8f2ff" d="M0-38L12-12V24H-12V-12Z"/><path fill="#7fd8ff" d="M-12 8L-26 24H-12ZM12 8L26 24H12Z"/><circle cy="-8" r="5" fill="#184770" stroke="#ffe5a0" stroke-width="1.6"/><path fill="#ffba63" d="M-8 24H8L0 42Z"/>',
    sisyphus:'<path fill="#1d1411" d="M-56 42L12-26L56 42Z"/><path fill="#8e4e31" d="M-52 42L12-20L32 42Z"/><circle cx="-10" cy="-6" r="22" fill="#d9a066" stroke="#fff0c8" stroke-width="2"/><path fill="none" stroke="#5b311e" stroke-width="2.2" d="M-22-10q12-8 24 2m-18 10q10 6 20-2"/><path stroke="#f7cf84" stroke-width="2" fill="none" d="M-36 30L-22 14l14 4"/>',
    frontier:'<path fill="none" stroke="#8be7e2" stroke-width="1.5" stroke-dasharray="3 4" d="M-52 28Q0-48 52 28"/><circle cx="30" cy="-22" r="11" fill="#3a92a8"/><ellipse cx="30" cy="-22" rx="22" ry="5" fill="none" stroke="#d5f9ff" stroke-width="1.8" transform="rotate(-18 30 -22)"/><path fill="#eefaff" d="M-14-30L-5-10V24H-23V-10Z"/><path fill="#6be5df" d="M-23 12h18v12h-18Z"/><path fill="#ffd27d" d="M-20 24h12l-6 18Z"/>',
    breeze:'<path fill="#5fc6c8" d="M-56 18Q-28 8 0 18T56 18V38H-56Z"/><path fill="#8fd08a" d="M-40 18Q0-20 40 18Z"/><path fill="#f7e5c6" d="M-44 18Q0 28 44 18Q0 6-44 18Z"/><path fill="#fffaf0" d="M-18-10H10V10H-18Z"/><path fill="#d87a56" d="M-22-9L-4-25L14-9Z"/><rect x="-8" y="-3" width="8" height="13" rx="2" fill="#594a42"/><circle cx="24" cy="-6" r="9" fill="#f7b7c6"/><rect x="22" y="3" width="4" height="13" fill="#7a5b48"/>',
    cabin:'<path fill="#32231e" d="M-52 24 0 42 52 24 0 8Z"/><path fill="#d8a268" d="M-44 20V-14L0-38 44-14V20L0 36Z"/><path fill="#8e5633" d="M0 36V-38L44-14V20Z"/><path fill="#f7d59c" d="M-38 14V-9L-4-27V29Z"/><path fill="#2c292b" d="M-50-11 0-43 50-11 45-5 0-34-45-5Z"/><path fill="#fff3c8" opacity=".92" d="M-30-6l20-11v14l-20 11Zm2 21 16-9v10l-16 9Z"/><path fill="#453d3b" d="M12-23l24 13v23L12 0Z"/><path stroke="#ffe8b0" stroke-width="2" fill="none" d="M-44 4L0 20 44 4M0-38v74"/><path stroke="#f7be72" stroke-width="1.6" stroke-dasharray="3 3" fill="none" d="M-58-15v42M58-15v42"/>',
    wall60:'<path fill="#6d291c" d="M-48-26H48V34H-48Z"/><path fill="#b84a2c" d="M-46-24h28v13h-28zm32 0h28v13h-28zm32 0h28v13h-28zM-34-8h28v13h-28zm32 0h28v13h-28zm-44 16h28v13h-28zm32 0h28v13h-28zm32 0h28v13h-28z"/><path fill="#201118" d="M-14 34 -4 8 -13-11 3-31 15-8 6 10 18 34Z"/><path fill="#ffcf70" d="M-7 34 0 9 -7-10 2-28 9-8 2 10 10 34Z"/><path fill="#fff7cc" d="M-2 34 1 11 -3-8 2-24 5-8 1 11 4 34Z"/><rect x="-32" y="-34" width="11" height="8" rx="1.5" transform="rotate(-18 -32 -34)" fill="#dc6a3e"/><rect x="24" y="-31" width="12" height="8" rx="1.5" transform="rotate(22 24 -31)" fill="#f08f4e"/><rect x="-41" y="21" width="10" height="7" rx="1.5" transform="rotate(14 -41 21)" fill="#e37243"/>',
    catomino:'<path fill="#c7833d" d="M-44-6 0 12 44-6 44 30 0 46-44 30Z"/><path fill="#e3a458" d="M-44-6 0 12 0 46-44 30Z"/><path fill="#f7c87e" d="M-44-6-58-18-14-34 0-22Z"/><path fill="#f5bd6e" d="M44-6 58-18 14-34 0-22Z"/><path fill="#7c4724" d="M-38-7 0 8 38-7 0-21Z"/><path fill="#f7a440" d="M-32-2c0-18 13-29 29-27 16 2 24 12 24 25 0 9-9 15-26 14-18-1-27-4-27-12Z"/><path fill="#f7a440" d="M-28-18l-5-13 13 6Zm24-7 11-11 2 14Z"/><circle cx="-16" cy="-12" r="3" fill="#231824"/><circle cx="-2" cy="-11" r="3" fill="#231824"/><circle cx="-17" cy="-13" r="1" fill="#fff"/><circle cx="-3" cy="-12" r="1" fill="#fff"/><path stroke="#7a3b14" stroke-width="2" fill="none" stroke-linecap="round" d="M-12-8q3 3 6 0"/><path fill="#8e9bb2" d="M6 1c0-10 10-16 22-14 11 2 14 10 11 17-3 7-17 9-26 6-5-2-7-5-7-9Z"/><path fill="#ff84a8" d="M29-30c0-4 6-4 6 0 0 4-6 8-6 8s-6-4-6-8c0-4 6-4 6 0Z"/>',
    zombie:'<path fill="#1b2620" d="M-54 34h108v8H-54Z"/><path fill="#2d3b32" d="M-46 18h62v16h-62Z"/><path fill="#4b5e4c" d="M-42 6h46l6 12h-58Z"/><rect x="-32" y="13" width="26" height="8" rx="1.5" fill="#17201b"/><rect x="-28" y="15" width="7" height="4" fill="#a3c85c"/><rect x="-17" y="15" width="7" height="4" fill="#c4d97a"/><path fill="#3b493f" d="M18 34V-12h20v46Z"/><path fill="#5b6d5b" d="M14-18h28v10H14Z"/><path fill="#243028" d="M12-22h32v5H12Z"/><path fill="#f2cf78" opacity=".28" d="M20-12-40 8-32 32 22-8Z"/><circle cx="28" cy="-13" r="4.5" fill="#fff2b8"/><path fill="#6d7b63" d="M-50 28l9-10 6 10Zm18 0 9-10 6 10Zm18 0 9-10 6 10Z"/><path stroke="#c4d97a" stroke-width="1.6" fill="none" d="M28-22v-11m-6 5q6-6 12 0"/><circle cx="28" cy="-34" r="2.2" fill="#e56b55"/>',
    pizza:'<path fill="#5c3828" d="M-54 26h108v12H-54Z"/><path fill="#ede0cb" d="M-50 22h100v6H-50Z"/><path fill="#8e3521" d="M-36 22a32 32 0 0 1 64 0Z"/><path fill="#be4f31" d="M-32 22a28 28 0 0 1 56 0Z"/><path fill="none" stroke="#f2b880" stroke-width="1.5" stroke-dasharray="6 4" opacity=".65" d="M-24 6q20-14 40 0"/><path fill="#2d1711" d="M-18 22a14 16 0 0 1 28 0Z"/><path fill="#ff9f40" d="M-11 22q2-11 7-13 2 6 6 2 3 5 1 11Z"/><path fill="#ffe28a" d="M-8 22q3-7 5-8 2 4 3 8Z"/><path fill="#7a4c2d" d="M-2 22h50v4H-2Z"/><ellipse cx="18" cy="20" rx="18" ry="6" fill="#d99a4e" stroke="#f7d699" stroke-width="1.5"/><ellipse cx="18" cy="20" rx="14" ry="4" fill="#d44a32"/><ellipse cx="18" cy="20" rx="11" ry="3" fill="#f7c865"/><circle cx="13" cy="19" r="1.8" fill="#b83025"/><circle cx="21" cy="21" r="1.8" fill="#b83025"/><circle cx="24" cy="18" r="1.6" fill="#4f8e48"/><path stroke="#fff0d4" stroke-width="1.8" fill="none" opacity=".5" stroke-linecap="round" d="M-6-12q4-8-1-15m11 16q4-7 0-14"/>'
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
      <div class="ar-insights"><span id="v38aBRec"></span><button id="arRules" type="button">${icon('book')}玩法说明</button></div>
      <div id="v38aBOpts" role="group" aria-label="挑战模式"></div>
      <div class="ar-enter"><button type="button" id="v38aBtnGo"></button><button type="button" id="arPetCats" title="精细造型与触摸互动，共享经典关卡通关记录" hidden>互动版</button><button type="button" id="arSetup">${icon('team')}出战整备</button></div>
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
   <nav id="v38aStudio3dStrip" class="ar-deck ar-deck-3d" aria-label="3D 空间馆" hidden></nav>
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
