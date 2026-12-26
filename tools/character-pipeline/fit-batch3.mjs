// Raw 1024×1024 master coordinates, before the compiler crops the shared plate.
// jaw = centre x, crown y, half width, widest y, skin sample y, chin y, cheek and chin tangent ratios.
// iris = source centres, source height centre, diameter x/y, new binocular span, new centre y, scale.
// Calibrated against the visible gap between the side locks at eye level. Occluded eyes stay paired.
// desktop = yaw, up, down, depth follow, spacing after projection, lift, scale.
export const fits={
 phoebe:{jaw:[512,406,152,582,618,695,0.653,0.585],iris:[425,596,560,53,94,157,565,.94],desktop:[15,10,9,.59,.986,-.002,1.38],root:[.485,.675,.33,.12],rear:[512,434,241,205],note:'帽檐与底衬同步，卷发只留一套，会随头摆动。'},
 chisa:{jaw:[511,405,152,582,618,695,0.643,0.587],iris:[425,596,560,53,94,158,566,.925],desktop:[15,10,9,.58,.986,-.002,1.30],root:[.505,.703,.32,.125],rear:[511,425,257,230],note:'齐刘海下留出双眼的活动空间，直发和红结分别固定。'},
 hsin:{jaw:[510,385,161,603,637,724,0.644,0.586],iris:[418.5,597,581.7,57,96,163,588,.94],desktop:[15,10,9,.60,.98,-.002,1.41],root:[.61,.79,.34,.12],note:'额印沿着中轴完整保留，狐耳跟住头顶，金色流苏随松散的后发。'},
 hiyuki:{jaw:[504,461,175,646,675,773,0.641,0.578],iris:[400,613,620,63,109,178,626,.915],desktop:[15,10,9,.56,.98,-.002,1.40],root:[.572,.744,.33,.14],note:'收回靠外的眼睛，从母图找回右眼下方缺失的高光。'},
 lynae:{jaw:[506,432,180,606,642,735,0.615,0.554],iris:[414.5,600,584,59,100,172,591,.95],desktop:[15,10,9,.57,.98,-.001,1.35],root:[.545,.744,.34,.13],rear:[502,451,266,220],note:'清掉左眼残留的紫色瞳弧，耳朵和星坠使用同一套运动。'},
 suisui:{jaw:[505,410,194,662,686,798,0.628,0.575],iris:[389.5,623,632,69,122,195,640,.90],desktop:[15,10,9,.58,.976,-.002,1.23],root:[.635,.802,.325,.135],rear:[506,473,296,245],note:'以眉心点饰为轴收拢双眼，处理下巴下方的直角后发。'},
 jinhsi:{jaw:[512,433,148,599,633,706,0.655,0.575],iris:[431,592,575,51.5,87,151,581,.94],desktop:[15,10,9,.58,.989,-.001,1.38],root:[.581,.761,.30,.125],note:'保留两侧金扣与蓝带，收净双马尾内侧的重复发梢。'},
 phrolova:{jaw:[510,395,156,581,617,694,0.648,0.593],iris:[425,596.5,560,54,94,158,565,.947],desktop:[15,10,9,.555,.985,-.001,1.305],root:[.570,.745,.31,.122],rear:[510,421,274,222],note:'可见眼的上缘与眼睑一起移动，纱布遮眼侧不参与眨眼和思考光效。'},
 camellya:{jaw:[511,409,152,583,618,696,0.644,0.583],iris:[425,596,560,53.5,94,155,566,.96],desktop:[15,10,9,.57,.986,0,1.285],root:[.625,.797,.35,.125],note:'保留冷紫瞳和不对称挑染，发箍落在银发内侧，红绳跟双马尾。'},
 carlotta:{jaw:[511,410,157,579,619,695,0.636,0.582],iris:[425,596,560,53.5,94,156,566,.958],desktop:[15,10,9,.57,.985,-.001,1.29],root:[.535,.709,.37,.135],rear:[511,427,263,220],note:'蓝瞳从前发中完全分离，宝石和耳垂同动，后结保留轻微滞后。'},
 changli:{jaw:[509,422,165,606,640,732,0.643,0.585],iris:[414.5,600,584,59,100,168,591,.925],desktop:[15,10,9,.585,.981,-.001,1.35],root:[.583,.76,.34,.13],note:'还原完整琥珀瞳，金簪与后束黑缎带分别随前后层运动。'},
 suoming:{jaw:[508,417,166,608,645,732,0.646,0.581],iris:[414.5,600,584,59,100,169,592,.935],desktop:[15,10,9,.575,.98,-.001,1.35],root:[.61,.763,.29,.115],note:'双丸子和花铃留在后层，金箍下独立呆毛的根部保持遮挡。'},
 roccia:{jaw:[510,460,143,627,655,728,0.653,0.565],iris:[423,592.5,602,49.5,85,145,610,.918],desktop:[15,10,9,.535,.979,-.002,1.39],root:[.603,.781,.31,.125],note:'左右异色瞳向中轴集中，补齐下颊的两个缺口，卷刘海独立摆动。'},
 lupa:{jaw:[511,413,150,583,617,695,0.646,0.581],iris:[425,596,560,53.5,94,154,566,.95],desktop:[15,10,9,.58,.983,-.001,1.285],root:[.526,.718,.345,.13],note:'头箍下方重定眼高，耳边绒发与双马尾分开，保留火色瞳纹。'},
 galbrena:{jaw:[511,406,150,581,615,695,0.646,0.599],iris:[425,596,560,53,94,155,565,.927],desktop:[15,10,9,.562,.987,-.001,1.26],root:[.58,.75,.35,.13],rear:[511,424,245,218],note:'内发留在蓝色区域，消除随前后两层移动的双份发梢和瞳线。'},
 lucy:{jaw:[511,376,160,579,615,700,0.625,0.566],iris:[425,596,560,53,94,154,566,.91],desktop:[15,10,9,.535,.985,-.001,1.265],root:[.58,.746,.19,.078],rear:[509,417,244,208],note:'红色眼尾沿上眼睑外挑，虹膜单独定位，眼角随眨眼闭合。'},
 furina:{jaw:[511,398,153,583,616,696,0.655,0.578],iris:[425,596,560,53,94,156,565,.954],desktop:[15,10,9,.57,.984,-.001,1.39],root:[.65,.789,.32,.12],rear:[512,436,256,222],note:'无刘海底稿提供完整双色水滴瞳，白刘海与呆毛分开。'}
};
// Extra skin behind the moving fringe, in master pixels (viewer left / right,
// crown lift, and the original cheek curve parameter where blending ends).
// Keep this independent of jaw width, eye spacing and the skull pivot.
const temples = {
  phoebe:   [20,15,30,.26], chisa:    [13,13,24,.25],
  hsin:     [13,14,25,.26], hiyuki:   [22,18,32,.28],
  lynae:    [13,10,30,.24], suisui:   [12,13,25,.26],
  jinhsi:   [19,19,31,.28], phrolova: [18,19,28,.30],
  camellya: [24,24,36,.35], carlotta: [16,13,32,.23],
  changli:  [14,15,30,.25], suoming:  [23,23,38,.27],
  roccia:   [20,16,65,.32], lupa:     [21,17,34,.27],
  galbrena: [20,20,30,.32], lucy:     [24,21,57,.34],
  furina:   [18,20,32,.29]
};
for (const [id, fit] of Object.entries(fits)) fit.temples = temples[id];

export function rigFit(id){
 const s=fits[id];if(!s)return {};
 const [root,full,swing,maxSwing]=s.root;
 const rig={locks:{root,full,swing,maxSwing},backShell:{radius:['phoebe','suisui','phrolova','furina'].includes(id)?.845:.87}};
 if(id==='phoebe')rig.backExtra={matchFront:true,unlit:false,lag:0};
 if(id==='carlotta')rig.backExtra={lag:.028};
 if(id==='lynae'){rig.backExtra={lag:.044};rig.locks.center=.2913;} // Preserve pivot after detaching the cheek from the braid.
 if(id==='hsin')rig.frontExtraDepth=.038;
 if(id==='lucy'){
   // Pin the established eye line and lock falloff. The upward liner changes
   // the connected component's centroid, not the iris or the fringe.
   rig.eyes={at:[.3842,.618,.5399],irisFraction:[.702,.315],irisWidth:.606};
   rig.locks.center=.2687;
   rig.locks.width=[1,.525,.625];
 }
 if(id==='phrolova')rig.eyes={irisFraction:[.64,.36],irisWidth:.60};
 return rig;
}
