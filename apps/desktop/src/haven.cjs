'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {keyDay} = require('./local-day.js');
const filename = 'tide-haven.json';
const minute = 60_000;
const intervals = [0,15,30,45,60,90,120];
const noteIntervals = [0,15,30,60,120,180,240];
const noteLimit = 24;
const noteLength = 96;
const noteSpacing = 5*minute;
const cleanNote = text => typeof text==='string'
  ? text.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g,' ').trim() : '';
const habits = ['water','stretch','eyes'];
const labels = {water:'喝水',stretch:'起身活动',eyes:'远眺'};
const cues = {water:'喝口水吧，我帮你记着。',stretch:'要不要起来走两步？',eyes:'离开屏幕，看看远处的风景吧。'};
const validTime = t => Number.isSafeInteger(t) && t >= 0 && t < 8.64e15;
const validId = id => Number.isSafeInteger(id) && id > 0;
const short = txt => Array.from(String(txt||'').replace(/[\x00-\x1f\x7f]/g,' ').trim()).slice(0,40).join('');
const empty = () => ({version:1,serial:0,events:[],tasks:[],notes:[],lastNote:0,plans:Object.fromEntries(habits.map(k=>[k,{minutes:0,due:0}])),
  // Preserve opaque legacy fields and the minimal v1 schema for older readers.
  records:{},todayRuns:{},selected:-1,completed:0,collection:[],lastNotice:0});
function decode(raw) {
  const v=JSON.parse(raw);
  if (v?.version!==1 || !validId(v.serial+1) || !validTime(v.lastNotice) ||
      !habits.every(k=>intervals.includes(v.plans?.[k]?.minutes)&&validTime(v.plans[k].due)) ||
      !Array.isArray(v.tasks) || v.tasks.length>16 || !v.tasks.every(t=>validId(t?.id)&&typeof t.title==='string'&&t.title===short(t.title)&&t.title&&validTime(t.at)&&typeof t.sent==='boolean') ||
      !Array.isArray(v.events) || !v.events.every(e=>validId(e?.id)&&validTime(e.at)&&[...habits,'task','focus'].includes(e.kind)&&typeof e.title==='string') ||
      !Array.isArray(v.collection) || !v.collection.every(n=>['rest','focus','daily'].includes(n))) throw Error('小站存档损坏');
  // v3.15 and earlier saves lack the optional recurring notes fields.
  if(v.notes===undefined)v.notes=[];
  if(v.lastNote===undefined)v.lastNote=0;
  if(!validTime(v.lastNote)||!Array.isArray(v.notes)||v.notes.length>noteLimit||
      !v.notes.every(n=>validId(n?.id)&&n.id<=v.serial&&n.text&&n.text===cleanNote(n.text)&&n.text.length<=noteLength&&
        noteIntervals.includes(n.minutes)&&typeof n.done==='boolean'&&validTime(n.due)&&!!n.due===(!n.done&&!!n.minutes))||
      new Set(v.notes.map(n=>n.id)).size!==v.notes.length)throw Error('便签存档损坏');
  return v;
}
function read(directory) {
  const file=path.join(directory,filename);
  if(!fs.existsSync(file)&&!fs.existsSync(file+'.bak'))return {state:empty()};
  for(const suffix of ['','.bak']){
    try{return {state:decode(fs.readFileSync(file+suffix,'utf8')),recovered:!!suffix}}catch{}
  }
  return {state:empty(),failed:true};
}
function atomic(file,data){
  fs.writeFileSync(file+'.tmp',data,'utf8');
  fs.renameSync(file+'.tmp',file);
}
function nextQuietEnd(now){
  const d=new Date(now),hour=d.getHours();
  if(hour>=7 && hour<23)return 0;
  d.setHours(hour<7?7:31,0,0,0);
  return d.getTime();
}
function noteTime(s,n,now) {
  if(n.done||!n.minutes||!n.due)return 0;
  const due=Math.max(n.due,s.lastNote?s.lastNote+noteSpacing:0,s.lastNotice?s.lastNotice+45_000:0);
  return nextQuietEnd(Math.max(due,now))||due;
}
function nextDue(s,now) {
  const list=[];
  // Timed tasks bypass quiet hours. Recurring notes and habits do not.
  for(const t of s.tasks)if(t.at&&!t.sent)list.push({kind:'task',id:t.id,at:t.at,text:t.title});
  for(const n of s.notes){
    const at=noteTime(s,n,now);
    if(at)list.push({kind:'note',id:n.id,at,original:n.due,text:n.text});
  }
  for(const kind of habits){
    const p=s.plans[kind];
    if(p.minutes&&p.due)list.push({kind,at:Math.max(p.due,nextQuietEnd(now)),text:cues[kind]});
  }
  // On resume, let overdue appointments go first and rotate notes by their
  // oldest actual due time, even when all were deferred to the same morning.
  const priority=item=>item.kind==='task'&&item.at<=now?0:1;
  list.sort((a,b)=>priority(a)-priority(b)||a.at-b.at||(a.original||a.at)-(b.original||b.at));
  const next=list[0];
  if(next)next.at=Math.max(next.at,s.lastNotice+45_000);
  return next;
}
function snapshot(state,now){
  const day=keyDay(now), today=state.events.filter(e=>keyDay(e.at)===day);
  const days=[];
  for(let offset=6;offset>=0;offset--){
    const d=new Date(now);d.setDate(d.getDate()-offset);
    const date=keyDay(d), entries=state.events.filter(e=>keyDay(e.at)===date);
    days.push({date,count:entries.filter(e=>habits.includes(e.kind)).length,focus:entries.reduce((s,e)=>s+(e.minutes||0),0)});
  }
  return {
    day,days,now,today,plans:state.plans,tasks:state.tasks,
    notes:state.notes.map(n=>({...n,nextAt:noteTime(state,n,now)})),
    selected:Number.isInteger(state.selected) && state.selected>=0 && state.selected<8 ? state.selected : -1,
    counts:Object.fromEntries(habits.map(k=>[k,today.filter(e=>e.kind===k).length]))
  };
}
function edit(s,op,a,now) {
  const day=keyDay(now);
  function record(kind,title,extra){
    s.events.unshift({kind,title,at:now,id:++s.serial,...extra});
  }
  function gain(id){if(!s.collection.includes(id))s.collection.push(id)}
  switch(op) {
    case 'note-add':case 'note-edit': {
      const text=cleanNote(a.text);
      if(!text||text.length>noteLength)throw Error('请写下 1 至 '+noteLength+' 个字符');
      if(!noteIntervals.includes(a.minutes))throw Error('请选择便签的提醒间隔');
      if(op==='note-add'){
        if(s.notes.length>=noteLimit)throw Error('最多保留 '+noteLimit+' 条便签，请先删除不需要的便签');
        s.notes.unshift({id:++s.serial,text,minutes:a.minutes,done:false,due:a.minutes?now+a.minutes*minute:0});
      }else{
        const n=s.notes.find(n=>n.id===a.id);
        if(!n||n.done)throw Error('这条便签已完成或已删除');
        if(a.minutes!==n.minutes)n.due=a.minutes?now+a.minutes*minute:0;
        n.text=text;n.minutes=a.minutes;
      }
      break;
    }
    case 'note-remove':case 'note-toggle':case 'note-later': {
      const i=s.notes.findIndex(n=>n.id===a.id),n=s.notes[i];
      if(!n)throw Error('这条便签已删除');
      if(op==='note-remove')s.notes.splice(i,1);
      else if(op==='note-toggle'){
        if(typeof a.done!=='boolean'||n.done===a.done)throw Error('便签状态已更新');
        n.done=a.done;n.due=!n.done&&n.minutes?now+n.minutes*minute:0;
      }else{
        if(n.done||!n.minutes)throw Error('这条便签已关闭提醒');
        n.due=now+10*minute;
      }
      break;
    }
    case 'plan':
      for(const k of habits){
        if(!intervals.includes(a[k]))throw Error('请选择提醒间隔');
        if(a[k]!==s.plans[k].minutes)s.plans[k]={minutes:a[k],due:a[k]?now+minute*a[k]:0};
      }
      break;
    case 'log': {
      const kind=a.kind;
      if(!habits.includes(kind))throw Error('未知的休息方式');
      const p=s.plans[kind];
      const last=s.events.find(e=>e.kind===kind);
      if(last && now>=last.at && now-last.at<1600)throw Error('刚刚已经记下了');
      record(kind,labels[kind],{prev:p.due,interval:p.minutes});
      if(p.minutes)p.due=now+p.minutes*minute;
      if(habits.every(k=>s.events.some(e=>e.kind===k&&keyDay(e.at)===day)))gain('rest');
      break;
    }
    case 'add': {
      const title=short(a.title);
      if(!title||typeof a.title!=='string')throw Error('先写下要记的事');
      if(!validTime(a.at)||a.at&&(a.at<=now||a.at-now>31*86400000))throw Error('请选择未来 31 天内的时间');
      if(s.tasks.length>=16)throw Error('最多可以放 16 条待办，先完成一条吧');
      s.tasks.push({id:++s.serial,title,at:a.at,sent:false});
      break;
    }
    case 'edit':case 'finish':case 'remove':case 'later':{
      const i=s.tasks.findIndex(t=>t.id===a.id), t=s.tasks[i];
      if(!t)throw Error('这条待办已经处理过了');
      if(op==='edit'){
        if(!short(a.title)||typeof a.title!=='string'||!validTime(a.at)||a.at&&(a.at<=now||a.at-now>31*86400000))throw Error('请检查内容和提醒时间');
        t.title=short(a.title);t.at=a.at;t.sent=false;
      }else if(op==='later'){t.at=now+10*minute;t.sent=false}
      else {
        s.tasks.splice(i,1);
        if(op==='finish')record('task',t.title,{task:t});
      }
      break;
    }
    case 'undo': {
      const i=s.events.findIndex(e=>e.id===a.id),e=s.events[i];
      if(!e||keyDay(e.at)!==day||e.kind==='focus')throw Error('这条记录不能撤回');
      if(e.kind==='task'){
        if(s.tasks.length>=16||!e.task)throw Error('待办已满');
        s.tasks.push({...e.task,sent:e.task.sent||!!e.task.at&&e.task.at<=now});
      }else{
        const p=s.plans[e.kind];
        if(s.events.find(r=>r.kind===e.kind)===e && e.interval===p.minutes && p.minutes && validTime(e.prev))p.due=e.prev;
      }
      s.events.splice(i,1);
      break;
    }
    case 'focus':
      if(!Number.isInteger(a.minutes)||a.minutes<1||a.minutes>180)throw Error('时长无效');
      record('focus','专注 '+a.minutes+' 分钟',{minutes:a.minutes,at:validTime(a.at)&&a.at<=now?a.at:now});
      gain('focus');break;
    case 'sent': {
      s.lastNotice=now;
      if(a.kind==='task'){
        const t=s.tasks.find(t=>t.id===a.id);
        if(!t||t.sent||!t.at||t.at>now)throw Error('提醒已更新');
        t.sent=true;
      }else if(a.kind==='note'){
        const n=s.notes.find(n=>n.id===a.id);
        if(!n||n.done||!n.minutes||n.due>now||nextQuietEnd(now))throw Error('提醒已更新');
        s.lastNote=now;
        n.due=now+n.minutes*minute;
      }else if(habits.includes(a.kind)){
        const p=s.plans[a.kind];
        if(!p.minutes||p.due>now)throw Error('提醒已更新');
        p.due=now+p.minutes*minute;
      }else throw Error('提醒已更新');
      break;
    }
    case 'snooze':
      if(!habits.includes(a.kind)||!s.plans[a.kind].minutes)throw Error('这项提醒已关闭');
      s.plans[a.kind].due=now+10*minute;break;
    default:throw Error('不支持的小站操作');
  }
  const cutoff=new Date(now);cutoff.setDate(cutoff.getDate()-13);cutoff.setHours(0,0,0,0);
  s.events=s.events.filter(e=>e.at>=cutoff.getTime()).slice(0,750);
}
// One writer owns both the control center and the pet's actionable bubble.
// Persist only user actions, never ticks. Keep the last good file on disk.
function createHaven({directory,clock=Date.now,changed=()=>{},canPrompt=()=>false,prompt=()=>{},schedule=setTimeout,cancel=clearTimeout}){
  let {state,recovered,failed}=read(directory());
  let timer,closed=false,paused=false,pending=null,ticket=0,retryAt=0;
  function view(){
    return {...snapshot(state,clock()),warning:failed?'小站存档暂时无法读取，原文件已保留':recovered?'已恢复上一次的小站存档':''};
  }
  function arm(){
    cancel(timer);timer=undefined;
    if(closed||paused||failed)return;
    const now=clock(),next=nextDue(state,now);
    if(!next)return;
    const delay=Math.max(80,Math.min(15*minute,Math.max(next.at,retryAt)-now));
    timer=schedule(tick,delay);timer?.unref?.();
  }
  function tick(){
    if(closed||paused)return;
    const now=clock(),next=nextDue(state,now);
    if(next&&next.at<=now&&retryAt<=now){
      if(!canPrompt(next.kind))retryAt=now+30_000;
      else{
        pending={...next,ticket:++ticket,expires:now+30_000,shown:false};
        retryAt=now+32_000;
        prompt({kind:next.kind,text:next.text,ticket});
      }
    }
    arm();
  }
  function act(op,a={}){
    if(op==='view')return view();
    if(failed)throw Error('无法读取小站存档，已保留原文件');
    const next=structuredClone(state),now=clock();
    edit(next,op,a,now);
    const root=directory(),file=path.join(root,filename);
    try {
      fs.mkdirSync(root,{recursive:true});
      if(!recovered&&fs.existsSync(file))atomic(file+'.bak',JSON.stringify(state));
      atomic(file,JSON.stringify(next));
    }catch{throw Error('小站进度保存失败，请检查存储空间')}
    state=next;recovered=false;
    if(pending&&op!=='sent'&&((pending.id&&a.id===pending.id)||(!pending.id&&(a.kind===pending.kind||op==='plan'))))pending=null;
    if(!pending)retryAt=0;
    arm();
    const v=view();changed(v,op);return v;
  }
  function respond(id,op){
    const p=pending;
    if(!p||p.ticket!==id||clock()>p.expires)throw Error('提醒已更新');
    if(op==='shown'&&!p.shown){
      act('sent',p);p.shown=true;return;
    }
    if(!p.shown||!['done','later'].includes(op))throw Error('提醒已处理');
    if(p.kind==='note'){
      act(op==='done'?'note-toggle':'note-later',{id:p.id,done:true});
      pending=null;return;
    }
    const task=p.kind==='task';
    act(op==='done'?(task?'finish':'log'):(task?'later':'snooze'),p);
    pending=null;
  }
  function report() {
    return { focus: snapshot(state, clock()).days, failed: !!failed };
  }
  return {act,respond,view,report,start:arm,pause(on){paused=on;pending=null;retryAt=0;arm()},close(){closed=true;cancel(timer);pending=null}};
}
module.exports={createHaven,filename,edit,empty,snapshot,nextDue,decode};
