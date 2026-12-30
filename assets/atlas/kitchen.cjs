'use strict';

// Each ingredient is a whole plot's normal yield. Tastes and keepsakes belong
// to a character; the food basket and planted beds belong to the whole island.
const dishes=[
  {name:'樱桃萝卜卷',need:[1,0,0],gift:'花瓣风车',power:'播种时自动浇水',line:'等你播种时，我带风车来浇水。'},
  {name:'麦香蔬菜包',need:[1,3,0],gift:'麦穗纸鸢',power:'每块地多收 1 份',line:'再多收一份，给明天的你。'},
  {name:'蜜糖南瓜派',need:[0,3,6],gift:'南瓜提灯',power:'浇水时省去 30% 生长时间',line:'灯亮了，种子也早点醒啦。'}
];
// These are local story lines, paired with the three island recipes.
const letters={
  shorekeeper:[0,'我数了数，风车转一圈，恰好够一朵浪花靠岸。下次一起看吧。'],
  aemeath:[2,'我一边等派烤好，一边哼完了半支曲子。剩下的半支，等你来。'],
  qingxiao:[1,'茶盏旁留了半个麦包。若见风筝落在窗前，便是我来邀你喝茶了。'],
  lily:[0,'卷里的萝卜开成了小花！我照着它的样子，折了一朵会转的。'],
  denia:[2,'新观测记录。南瓜灯的亮度，刚好够我们两个看清脚下的路。'],
  'rover-female':[0,'把风车插在我们来时的岔路口吧。以后再远，也找得到这块田。'],
  'rover-male':[1,'我在纸鸢上画了今天走过的路。最小的那个圈，是我们吃饭的地方。'],
  cartethyia:[1,'顺着麦香走回来的时候，这只纸鸢一直跟在我身后。现在它跟着你了。'],
  iuno:[2,'这一角南瓜派，像从月亮上切下来的。灯就挂在窗边吧。'],
  mornye:[2,'我把灯芯调暗了一点。这样，晚些时候也不会晃到你的眼睛。'],
  sigrika:[0,'咔嚓！萝卜和风车都好脆呀。下次我来洗，你负责尝第一口。'],
  hutao:[2,'灯上原本想画个鬼脸，结果一笔下去，倒和你吃派时一模一样！'],
  si:[1,'麦熟有期，归人有信。见纸鸢飞起，便来赴今日之约。'],
  sakiko:[2,'今天就把下午茶摆在窗边吧。灯影落在琴键上，很安静。'],
  mutsumi:[0,'最脆的那一卷，留给你了。风车……我做了两只。'],
  'silver-wolf':[1,'隐藏补给点找到了。把纸鸢放上去，下次组队就不会迷路。'],
  feiying:[0,'我把一片落花压在风车里。风一吹，春天就又回来了。'],
  shu:[1,'麦子收得好。来年若想起今天，就把纸鸢再放高一丈。'],
  surtr:[2,'派还不错。下一回，记得在旁边放一小球冰淇淋。'],
  morpheus:[2,'今天的故事写到这里。等灯再亮时，我们接着读下一页。'],
  cinderella:[2,'这盏南瓜灯过了十二点也不会消失。明天见，你也是。'],
  elyms:[1,'兜风的时候闻到麦香，我就知道该转弯回家了。'],
  lacrimosa:[1,'纸鸢线在风里发出细细的颤音。你听，正好是这一小节的和声。'],
  aya:[2,'我在灯罩上戳了几个小孔。熄掉大灯，你就有自己的星空啦。'],
  lucielle:[1,'耳朵先听见纸鸢回来了，然后才闻到面包香。还有一半，快趁热。'],
  anna:[0,'今天换了清爽的茶。和你做的萝卜卷一起吃，刚好。'],
  phoebe:[1,'面包掰开的时候，热气把窗户蒙白了。我在上面画了我们的纸鸢。'],
  chisa:[1,'线轴有点松，我重新绕过了。你牵着它，放心往前跑吧。'],
  hsin:[0,'不如明晚也在这儿摆一席？风车替我们占座，月亮作陪。'],
  hiyuki:[2,'落雪的时候，最先看见的是你窗边这点暖光。'],
  lynae:[0,'猜猜风车转到第几圈我才忍住没偷吃？好吧，第一圈。'],
  suisui:[1,'账本上添了一行，麦包两个，笑声一串。今天赚得不少。'],
  jinhsi:[1,'今天提早收了案卷。若有风，我也想亲手放一次纸鸢。'],
  phrolova:[2,'幕间的灯留一盏就好。这里能听见你把盘子轻轻放下。'],
  camellya:[0,'这朵花会追着风转。你呢？下次还能追得上我吗？'],
  carlotta:[2,'我选了最暖的那盏灯。照在你的餐桌上，比摆在展柜里更好看。'],
  changli:[1,'线收三分，风便留七分。来，下一程由你牵着。'],
  suoming:[0,'风车替我守在这里。你回来的时候，它会第一个知道。'],
  roccia:[2,'今天的小剧场缺一盏追光灯。刚好，让这块派先登台！'],
  lupa:[1,'吃饱啦！等风一来，我们就比比谁先跑到田埂那头。'],
  galbrena:[0,'风向变了。我把风车留在这里，等你一块儿出发。'],
  lucy:[0,'这一口真脆！我想把刚才的风也一起装进口袋。'],
  furina:[2,'这块派值得谢幕时再登场一次。好吧，其实是我还想吃一块。']
};
function favorite(id){
  if(Object.hasOwn(letters,id))return letters[id];
  return [Array.from(id).reduce((n,c)=>n+c.codePointAt(0),0)%3,'今天这顿饭，我想记得久一些。把这件小礼物也带上吧。'];
}
function validKitchen(value,validId){
  return value && typeof value==='object' && !Array.isArray(value) &&
    Object.entries(value).every(([id,p])=>validId(id)&&p&&typeof p==='object'&&!Array.isArray(p)&&
      Object.keys(p).every(k=>k==='made'||k==='wear')&&Number.isInteger(p.made)&&p.made>0&&p.made<8&&
      Number.isInteger(p.wear)&&(p.wear===-1||(p.wear>=0&&p.wear<=2&&!!(p.made&(1<<p.wear)))));
}
function exchange(state,op,recipient,i){
  const prev=state.kitchen?.[recipient]||{made:0,wear:-1};
  const item=dishes[i],owned=!!(prev.made & (1<<i));
  if(op==='serve'){
    if(owned)return {error:'已经收到这件回礼，可以直接佩戴'};
    if(item.need.some((n,j)=>n>state.stock[j]))return {error:'食材不够，先去菜圃收获吧'};
    state.stock=state.stock.map((n,j)=>n-item.need[j]);
  }else if(!prev.made||(i!==-1&&!owned))return {error:'做过这道菜后才能佩戴'};
  const next={made:prev.made|(i<0?0:1<<i),wear:i};
  state.kitchen={...state.kitchen,[recipient]:next};
  const [fav,line]=favorite(recipient);
  const note=op==='serve'?(fav===i?line:item.line):'';
  const message=op==='serve'?'收到'+item.gift+'，已佩戴':i<0?'已收好回礼':'已佩戴'+item.gift;
  return {message,note,changed:true,served:op==='serve',recipient};
}
module.exports={dishes,favorite,validKitchen,exchange};

