'use strict';

const { gardenAction, plotAction } = require('./farm.cjs');
const {dishes,favorite}=require('./kitchen.cjs');
const tide = require('./tidepack.cjs');
const {personalLetter}=require('./talk.cjs');
const { voice, actions, response, moods } = require('./letters.cjs');
const defaults = { nick:'', frequency:0, quiet:true, economy:false, sky:'plain' };
const marks = [
  ['初见','第一次与桌宠互动','从今天起，这片海岸，多了我们两个人的脚印。'],
  ['海风来信','留下一次心情','你写下的每一个字，这里都有地方好好收着。'],
  ['灯塔值班','完成一次专注','专注结束的那一刻，远处的灯正好也亮了。'],
  ['丰收日','用菜圃作物投喂','从一粒种子，到两个人分着吃，这就是今天的收获。'],
  ['破浪','通过第一层试炼','海浪打在船头的时候，你没有松开手。'],
  ['星轨','在三个不同的日子相伴','星星每天都经过这里。我也想和你常常见面。']
];
const has = (obj,key) => Object.prototype.hasOwnProperty.call(obj||{},key);
const safeId = id => typeof id==='string' && /^[\w\u4e00-\u9fff-]{1,100}$/.test(id) && !(id in Object.prototype);
const number = n => Number.isSafeInteger(n) && n>=0;
const validTime = n => number(n) && n<8640000000000000;
const short = (text,limit) => Array.from(String(text||'').replace(/[\x00-\x1f\x7f]/g,' ').trim()).slice(0,limit).join('');
function day(at) {
  const t=new Date(at);
  return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');
}
function fresh() {
  return {first:0,last:0,days:0,touches:0,counts:{},stamps:{},minutes:0,sessions:0,entries:[],week:{}};
}
function journal(s) { return s.journey || {prefs:{...defaults},people:{},timer:null}; }
function person(j,id){ return has(j.people,id) ? j.people[id] : fresh(); }
function begin(j,id,now) {
  const p=j.people[id]=person(j,id);
  if(!p.first) p.first=now;
  if(!p.last||day(now)!==day(p.last)) p.days++;
  p.last=now;
  if(p.days>=3) stamp(p,5,now);
  return p;
}
function stamp(p,key,time){ if(!p.stamps[key])p.stamps[key]=time; }
function entry(p,record){
  p.entries.unshift(record);
  if(p.entries.length>120)p.entries.length=120;
}
function finish(j,now) {
  const t=j.timer;
  if(!t?.end || t.end>now)return;
  const p=begin(j,t.owner,t.end);
  p.minutes+=t.minutes;
  p.sessions++;
  const when=day(t.end);
  p.week[when]=(p.week[when]||0)+t.minutes;
  for(const d of Object.keys(p.week).sort().slice(0,-30))delete p.week[d];
  stamp(p,2,t.end);
  entry(p,{at:t.end,kind:'focus',text:t.title,minutes:t.minutes});
  j.timer=null;
  return t.owner;
}
function normalizePrefs(a){
  return {nick:short(a.nick,12),frequency:[0,15,30,60].includes(a.frequency)?a.frequency:defaults.frequency,
    quiet:a.quiet!==false,economy:a.economy===true,sky:['tide','meteor','bloom','plain'].includes(a.sky)?a.sky:defaults.sky};
}
function summary(s,id,j,now) {
  const p=person(j,id);
  const feeds=s.tastings?.[id]?.reduce((a,b)=>a+b,0)||0;
  const floor=s.tidepacks?.[id]?.cleared||0;
  const ready=s.plots.reduce((sum,v)=>sum+Number(plotAction(v,now)==='harvest'),0);
  const bond=Math.min(9999,p.touches+4*p.days+3*p.sessions+feeds+floor*2);
  const thresholds=[0,12,36,85,170,320];
  const level=thresholds.filter(n=>bond>=n).length;
  const nick=j.prefs.nick;
  const last=p.entries.find(e=>e.kind==='mood');
  const hour=new Date(now).getHours();
  const keepsake=s.kitchen?.[id]?.wear??-1;
  const [fav,note]=favorite(id);
  let greet=voice(id)[0];
  if (j.timer)greet=j.timer.end?'你安心做事，我来记时间。':'休息一会，计时已经暂停。';
  else if(last&&day(last.at)===day(now)&&last.mood===2)greet='肩膀放松一点了吗？我还在。';
  else if(last&&day(last.at)===day(now)&&last.mood===3)greet=voice(id)[4];
  else if(p.sessions && p.week[day(now)])greet='今天已专注 '+p.week[day(now)]+' 分钟，辛苦了。';
  else if(ready)greet='菜圃有 '+ready+' 块地可以收获啦。';
  else if(keepsake>=0)greet=keepsake===fav?note:dishes[keepsake].line;
  else if(p.days>1||nick)greet=(nick?nick+'，':'')+(hour<5?'夜深了，轻轻说晚安。':hour<11?'早安，今天也一起走吧。':hour<18?'下午好，留了个位置给你。':'晚上好，回来就好。');
  return {id,p,prefs:j.prefs,timer:j.timer,keepsake,feeds,floor,ready,level,bond,nextLevel:thresholds[level],greet};
}

// One writer on Windows, compare-and-swap in the two Android WebViews.
// The caller always re-reads the whole island before committing a change.
function execute(saved,id,op='read',a={},now=Date.now()) {
  if(!safeId(id))throw Error('角色标识无效');
  const loaded=gardenAction(saved,null,'read');
  const s=saved||{plots:loaded.plots,stock:loaded.stock};
  const j=journal(s);
  const finishing=j.timer;
  const completed=finish(j,now);
  let dirty=!!completed, reply='', error='';
  const t=j.timer;
  const visit=()=>{
    dirty=true;
    const p=begin(j,id,now);
    if(s.tastings?.[id]?.some(Boolean))stamp(p,3,now);
    if(s.tidepacks?.[id]?.cleared)stamp(p,4,now);
    return p;
  };
  switch(op) {
    case 'read': break;
    case 'visit': {
      const p=person(j,id);
      if (!p.last || day(p.last)!==day(now) || (s.tastings?.[id]?.some(Boolean)&&!p.stamps[3]) ||
          (s.tidepacks?.[id]?.cleared&&!p.stamps[4]))visit();
      break;
    }
    case 'touch': {
      const kind=has(actions,a.kind)?a.kind:'tap';
      const p=visit();
      p.touches++;
      stamp(p,0,now);
      const n=p.counts[kind]||0;
      p.counts[kind]=n+1;
      reply=response(id,kind,n);
      if (kind==='tap' && j.prefs.nick && n%4===1)reply=j.prefs.nick+'，我在。';
      break;
    }
    case 'mood': {
      if(!number(a.mood)||!moods[a.mood]){error='选一下此刻的心情吧';break;}
      const p=visit();
      const text=short(a.text,96);
      if(p.entries.some(e=>e.kind==='mood'&&e.text===text&&e.mood===a.mood&&now-e.at<3000)){error='这一刻已经收好了';break;}
      stamp(p,1,now);
      reply=personalLetter(id,a.mood,text,p.entries.filter(e=>e.kind==='mood').length);
      entry(p,{at:now,kind:'mood',text,mood:a.mood,reply});
      break;
    }
    case 'erase': {
      const p=person(j,id);
      const index=p.entries.findIndex(e=>e.at===a.at&&e.kind===a.kind);
      if(index<0){error='这条记录已变更';break;}
      p.entries.splice(index,1);dirty=true;break;
    }
    case 'prefs': j.prefs=normalizePrefs({...j.prefs,...a});dirty=true;break;
    case 'start':
      if(t){error='已有专注在进行，请先结束本次计时';break;}
      if(!number(a.minutes)||a.minutes<1||a.minutes>180){error='时长可选 1 到 180 分钟';break;}
      visit();
      j.timer={owner:id,title:short(a.title,32),minutes:a.minutes,end:now+a.minutes*60000,left:0};
      break;
    case 'legacy':
      if(!t&&validTime(a.end)&&a.end>now&&a.end-now<=10800000){
        j.timer={owner:id,title:'',minutes:Math.ceil((a.end-now)/60000),end:a.end,left:0};dirty=true;
      }
      break;
    case 'stop': if (t){j.timer=null;dirty=true;} break;
    case 'pause':
      if(t?.end){t.left=t.end-now;t.end=0;dirty=true;} break;
    case 'resume':
      if(t?.left){t.end=now+t.left;t.left=0;dirty=true;} break;
    default: throw Error('未识别的手记操作');
  }
  if(dirty)s.journey=j;
  const receipt=completed?{completedMinutes:finishing.minutes,completedAt:finishing.end}:{};
  return {save:dirty?s:null,view:{...summary(s,id,j,now),reply,completed,...receipt,error}};
}
function withGarden(saved,persist,op,slot,crop,now,id) {
  let changed;
  const res=gardenAction(saved,s=>{changed=s;},op,slot,crop,now,id);
  if(!changed)return res;
  if(safeId(id)&&(res.fed||res.served||res.receipt)){
    if(res.fed)res.note=voice(id)[2];
    if(res.served){
      const counts=(changed.tastings?.[id]||[0,0,0]).slice();
      if(!Number.isSafeInteger(++counts[crop]))throw Error('Invalid island save');
      changed.tastings={...changed.tastings,[id]:counts};
      res.tastings=changed.tastings;
    }
    const j=changed.journey=journal(changed);
    const p=begin(j,id,now);
    if(res.fed||res.served){stamp(p,3,now);entry(p,{kind:'feed',at:now,crop,...(res.served?{text:dishes[crop].name}:{})});}
    if(res.receipt?.mode===0 && res.receipt.won){
      const floor=res.receipt.floor;
      stamp(p,4,now);
      if((saved?.tidepacks?.[id]?.cleared||0)<floor)entry(p,{kind:'trial',at:now,floor});
    }
  }
  persist(changed);
  return res;
}
function requireValid(ok){ if(!ok)throw Error('存档格式或数据异常，已保留本机进度'); }
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
function checkKeys(obj,allowed) {
  requireValid(object(obj)&&Object.keys(obj).every(k=>allowed.includes(k)));
}
function checkPeople(people){
  requireValid(object(people));
  for(const [k,p] of Object.entries(people)){
    requireValid(safeId(k));
    checkKeys(p,Object.keys(fresh()));
    requireValid([p.first,p.last].every(validTime)&&[p.days,p.touches,p.minutes,p.sessions].every(number));
    checkKeys(p.stamps,Object.keys(marks));checkKeys(p.counts,Object.keys(actions));
    requireValid(Object.values(p.counts).every(number)&&Object.values(p.stamps).every(validTime));
    requireValid(object(p.week)&&Object.keys(p.week).length<=30&&Object.keys(p.week).every(d=>/^\d{4}-\d\d-\d\d$/.test(d)&&number(p.week[d])));
    requireValid(Array.isArray(p.entries)&&p.entries.length<=120);
    for(const e of p.entries){
      checkKeys(e,['kind','at','mood','text','reply','minutes','floor','crop']);
      requireValid(validTime(e.at));
      const text=typeof e.text==='string'&&e.text.length<=192;
      requireValid((e.kind==='mood'&&number(e.mood)&&moods[e.mood]&&text&&typeof e.reply==='string'&&e.reply.length<=220)||
        (e.kind==='focus'&&number(e.minutes)&&e.minutes>0&&e.minutes<=180&&text)||
        (e.kind==='feed'&&number(e.crop)&&e.crop<3)||(e.kind==='trial'&&number(e.floor)&&e.floor>=1&&e.floor<=12));
    }
  }
}
function checkSave(s){
  checkKeys(s,['plots','stock','tastings','tidepacks','journey','studio','kitchen']);
  gardenAction(s,null,'read');
  for(const p of s.plots)if(p)checkKeys(p,['crop','watered']);
  for(const id of Object.keys(s.tastings||{}))requireValid(safeId(id));
  if(has(s,'tidepacks'))requireValid(object(s.tidepacks));
  for(const id of Object.keys(s.tidepacks||{})){
    requireValid(safeId(id));
    const p=tide.read(s,id);
    checkKeys(p,['items','serial','peak','dust','train','cleared','best','record','pity','rev','offers','outfit','harbor','patrol']);
    for(const i of p.items)checkKeys(i,['id','t','s','q','m','x','y','r','plus']);
    for(const i of p.offers||[])checkKeys(i,['t','s','q','m','plus']);
  }
  if(s.journey){
    checkKeys(s.journey,['prefs','people','timer']);
    requireValid(s.journey.timer===null);
    checkPeople(s.journey.people);
    s.journey.prefs=normalizePrefs(s.journey.prefs);
  }
  return s;
}
function encode(saved,now=Date.now()){
  const {plots,stock,tastings,tidepacks,studio,kitchen}=gardenAction(saved,null,'read');
  const journey={...journal(saved||{}),timer:null};
  const data=checkSave({plots,stock,...(kitchen?{kitchen}:{}),...(studio?{studio}:{}),...(tastings?{tastings}:{}),...(tidepacks?{tidepacks}:{}),journey});
  return JSON.stringify({format:'black-shores/journey',version:1,at:now,data});
}
function decode(raw){
  try{
    requireValid(typeof raw==='string'&&raw.length<=8*1024*1024);
    const v=JSON.parse(raw);
    requireValid(v?.format==='black-shores/journey'&&v.version===1&&validTime(v.at));
    const data=checkSave(v.data);
    return {data,summary:{at:v.at,people:Object.keys(data.journey?.people||{}).length,
      items:Object.values(data.tidepacks||{}).reduce((n,p)=>n+p.items.length,0),stock:data.stock.reduce((a,b)=>a+b,0)}};
  }catch{throw Error('无法读入，请选择完整的黑海岸同行存档');}
}
// Storage adapters return false only on optimistic concurrency conflicts.
function engine(storage) {
  return function transact(id,op='read',a={},now=Date.now()){
    for(let attempt=0;attempt<3;attempt++){
      const raw=storage.read(), saved=raw?JSON.parse(raw):null;
      let view,next,backup=false;
      if(op==='garden'){
        view=withGarden(saved,v=>next=v,a.op,a.slot,a.crop,now,id);
        if (view) delete view.journey;
      }else if(op==='export')return encode(saved,now);
      else if(op==='import'||op==='undo'){
        if(saved?.journey?.timer)throw Error('请先结束专注，再更换存档');
        next=decode(op==='undo'?storage.previous():a.raw).data;
        backup=encode(saved,now);
        view=execute(next,id,'read',{},now).view;
      }else{
        const result=execute(saved,id,op,a,now);
        view=result.view;next=result.save;
      }
      if(next && !storage.write(raw,JSON.stringify(next),backup)) continue;
      if(op!=='garden')view.canUndo=!!storage.hasPrevious?.();
      return view;
    }
    throw Error('另一扇窗口刚更新了进度，请再试一次');
  };
}
module.exports={defaults,marks,day,execute,withGarden,encode,decode,engine,voice,moods,safeId};
