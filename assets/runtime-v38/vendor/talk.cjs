'use strict';
const {voice,letter}=require('./letters.cjs');
const crops=['樱桃萝卜','金穗麦','蜜糖南瓜'];
const topics=[
  [/下雨|雨声|雨天|淋雨/,['听。雨落到玻璃上，比落到海里响一点。','如果现在有一把伞，我想往你那边挪一点。']],
  [/晚霞|日落|夕阳|黄昏/,['太阳刚落下去的那一分钟，海特别像一张旧照片。','想把那抹橘色留在今天的页角。']],
  [/早安|早上|起床/,['早。第一件想做的事是什么？','今天的第一声问好归你啦。']],
  [/晚安|睡觉|睡了|睡不着|想睡/,['晚安。把今天先放在我这儿吧。','今天的故事就停在这行。明天见。']],
  [/考试|学习|写作业|复习|读书|论文|上课/,['要不要从一页开始？你读，我帮你看时间。','先完成最小的一段，我陪你慢慢来。']],
  [/工作|加班|下班|上班|开会|赶稿|项目|代码|写程序|调试/i,['忙了一阵子了吧？手边那件事还顺利吗？','给你挪出一小块安静的桌面。先做最容易的一件吧。']],
  [/焦虑|担心|紧张|害怕|压力|烦躁/,['我在。想说说最挂心的是哪件事吗？','先松松肩膀吧。其他的事可以一件件说。']],
  [/输掉|输了|没过|失败|搞砸|歪了|没抽到/,['没拿到想要的结果，心里肯定不好受。先陪我坐一会儿吧。','愿意再试一次的时候，叫上我。']],
  [/开心|成功|好消息|通过|赢了|做到了|完成了|考过|好耶/,['那我先替你鼓掌！最开心的是哪一刻？','这件好事值得记下来。要给今天写一封信吗？']],
  [/想你|喜欢你|爱你|抱抱|摸摸|陪陪|想抱/,['好呀。往我这边靠一点。','收到。也给你一个小小的拥抱。']],
  [/饿|吃饭|好吃|零食|点心/,['分你半块小饼干。你今天最想吃什么？','要不要一起去看看菜圃？']],
  [/好累|困了|没力气|疲惫|累死/,['那就先歇一下。我陪你待着。','今天已经很努力了。']],
  [/难过|委屈|失落|不开心|低落|伤心|哭了|孤单/,['谢谢你愿意告诉我。你想说多少都可以。','听到了。给你留了个安静的位置。']],
  [/音乐|听歌|旋律|唱歌/,['我喜欢《潮汐未眠》里最轻的那一段。你呢？','要不要回到主页，放一首《寄往晴昼》？']],
  [/想玩|无聊|没事做|干什么|做什么|有趣/,['我们来找个小东西吧。看看周围，哪一样最像海水的颜色？','去挑战一层守卫怎么样？也许能碰到一件新装备。']]
];
function topicOf(text){
  if(/不开心|不太开心|高兴不起来/.test(text))return topics[12];
  return topics.find(([test])=>test.test(text));
}
function personalLetter(id,mood,text,n){
  const found=text&&topicOf(text);
  const ending=voice(id)[mood===2||mood===3?4:3];
  if(found)return found[1][n%2]+ending;
  if(n%3===1)return [voice(id)[0]+' 说说今天最好玩的那一刻吧。','把这点平静带在身边吧。'+voice(id)[0],'先歇一小会儿吧。'+voice(id)[1],'我听见了。'+voice(id)[4],'想象一下那天到来的样子。到时候我会在这里。'][mood];
  return letter(id,mood,n);
}
function localReply(v,name,input,seq=0){
  const text=String(input||'').trim().slice(0,400);
  const id=v?.id||'other',mine=voice(id),p=v?.p;
  const hit=re=>re.test(text);
  const next=arr=>arr[seq%arr.length];
  const say=(reply,clip='nod',jump='',minutes=0)=>({reply,clip,jump,minutes});
  if(hit(/你是谁|你的名字|你叫什么|^叫什么名|自我介绍/))return say('我是'+name+'。'+mine[0],'greet');
  if(hit(/我是谁|记得我吗|我叫什么|怎么称呼我/))return say(v?.prefs.nick?'当然记得，'+v.prefs.nick+'。'+mine[0]:'想让我怎么称呼你？在偏好里写下来吧。','greet',v?.prefs.nick?'':'prefs');
  if(hit(/几点|时间是/))return say('现在是 '+new Date().toTimeString().slice(0,5)+'。');
  if(!hit(/专注|计时|番茄钟/)&&hit(/陪了|认识|第几天|多少天|多久了|我们.*几天|相遇|同行多久/))return say('我们一起度过了 '+(p?.days||1)+' 天，互动了 '+(p?.touches||0)+' 次。'+mine[3],'happy','history');
  if(hit(/心情|上次写|上封信|最近.*信|回忆/)){
    const e=p?.entries.find(row=>row.kind==='mood');
    return say(e?'上回你记下的是“'+['开心','平静','疲惫','低落','期待'][e.mood]+'”。今天怎么样？':'今天想留一句什么话给未来的自己？','curious','now');
  }
  if(hit(/专注|番茄钟|倒计时|计时|陪我读/)){
    const n=Number(text.match(/(\d{1,3})\s*分/)?.[1]||25);
    const min=n>0&&n<=180?n:25;
    if(v?.timer){
      const t=v.timer;
      const s=Math.max(0,Math.ceil((t.left||t.end-Date.now())/1000));
      return say((t.left?'计时已暂停，':'计时还在走，')+'还剩 '+Math.floor(s/60)+' 分 '+(s%60)+' 秒。','nod','focus');
    }
    if(hit(/多久|多少|多长|几次/))return say('我们已一起完成 '+(p?.sessions||0)+' 次专注，共 '+(p?.minutes||0)+' 分钟。','happy','focus');
    return say('先专注 '+min+' 分钟，怎么样？计时结束后我会提醒你。','nod','focus',min);
  }
  if(hit(/菜圃|菜园|收获|收菜|种地|种菜|长好|浇水|作物|成熟了|熟了/))return say(v?.ready?'有 '+v.ready+' 块地已经成熟了，可以去收获啦。':'现在还没有成熟的作物。要去看看哪块需要浇水吗？','curious','garden');
  if(hit(/投喂|喂过|吃过什么/)){
    const e=p?.entries.find(row=>row.kind==='feed');
    return say((v?.feeds?'我们已经分享过 '+v.feeds+' 份作物。':'还没一起尝过菜圃的收成呢。')+(e?'最近吃的是'+crops[e.crop]+'。':''),'happy','garden');
  }
  if(hit(/试炼|装备|挑战|守卫|背包/))return say(v?.floor===12?'十二层全部通过了！一起去守潮吗？':(v?.floor?'已经通过第 '+v.floor+' 层。':'要去第一层看看吗？')+'试试把息铃和翼盾靠在一起。','cheer','trial');
  if(hit(/笑话|逗我|好笑/))return say(next(['海浪为什么一直追着岸？因为它想拍张照。','时钟去海边做什么？看潮时，顺便摸鱼。','星星熬夜的时候，会不会也在数我们？']),'wink');
  if(hit(/打打?气|加油|鼓励/))return say(next(['先做五分钟，哪怕只开了个头，也值得我给你鼓掌。','我想听听你下一步打算做什么，哪怕只是打开一页书。','你向前走一小步，我就在旁边给你加油。']),'cheer','focus',5);
  if(hit(/^(你好|嗨|在吗|哈喽|hello|hi|想你了呀|今天陪我聊聊天吧)/i))return say(next([mine[0],mine[3],'今天有什么小事想和我分享吗？']),'greet');
  const found=topicOf(text);
  if(found){
    const i=topics.indexOf(found);
    return say(next(found[1]),[8,9].includes(i)?'happy':i===3?'doze':'nod',([4,5].includes(i)?'focus':i===8?'now':i===10?'garden':i===14?'trial':''));
  }
  if(hit(/谢谢|多谢|再见|拜拜/))return say(mine[3],'wink');
  return say(next(['我还没听懂这句。要不要问问我，今天有什么可以收获？','我在听。'+mine[0],'想让我帮你记时间，还是听我讲个小笑话？']),'curious');
}
module.exports={localReply,personalLetter};
