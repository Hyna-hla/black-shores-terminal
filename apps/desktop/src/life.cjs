'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {isIP}=require('node:net');
const {randomUUID}=require('node:crypto');

function privateIP(x){
  if(isIP(x)!==4)return false;
  const [a,b]=x.split('.').map(Number);
  return a===10||a===192&&b===168||a===172&&b>=16&&b<=31;
}
function endpoint(value){
  let url;
  try{url=new URL(String(value).trim())}catch{throw Error('请填写完整的 Home Assistant 地址')}
  const host=url.hostname;
  if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||
     !(url.protocol==='https:'||url.protocol==='http:'&&(privateIP(host)||['localhost','127.0.0.1','[::1]'].includes(host)||host.endsWith('.local')))){
    throw Error('请填写网关根地址。局域网以外请使用 HTTPS。');
  }
  return url.origin;
}
const byType={
  temperature:'温度',humidity:'湿度',steps:'步数',heart:'心率',battery:'电量',
  door:'门窗',motion:'有人活动',presence:'到家',light:'灯光',power:'功率',other:'设备'
};
function fields(items){
  if(!Array.isArray(items)||!items.length||items.length>8)throw Error('请选择 1 到 8 个实体');
  const seen=new Set();
  return items.map(v=>{
    const id=String(v?.id||'').trim();
    if(!/^(sensor|binary_sensor|light|switch|input_boolean|device_tracker|person|weather|climate|fan|media_player|cover|vacuum)\.[a-z0-9_]{1,120}$/.test(id))throw Error('实体 ID 格式有误，请填写如 sensor.band_steps 的值');
    if(seen.has(id))throw Error('同一实体只能添加一次');
    seen.add(id);
    return {id,kind:Object.hasOwn(byType,v.kind)?v.kind:'auto'};
  })
}
function describe(item,data){
  if(!data || data.entity_id!==item.id || typeof data.state!=='string')throw Error('实体响应不匹配');
  const a=data.attributes||{},domain=item.id.split('.')[0];
  let kind=item.kind;
  if(kind==='auto'){
    const dc=a.device_class;
    kind=domain==='light'?'light':['person','device_tracker'].includes(domain)?'presence':
      /steps|步数/i.test(item.id+' '+a.friendly_name)?'steps':
      /heart_rate|心率/i.test(item.id+' '+a.friendly_name)?'heart':
      ['window','door','opening','garage_door'].includes(dc)?'door':
      ['motion','occupancy','presence'].includes(dc)?'motion':
      Object.hasOwn(byType,dc)?dc:'other';
  }
  const raw=data.state.trim().slice(0,52);
  const ok=raw!==''&&!['unavailable','unknown'].includes(raw);
  const value=ok&&Number.isFinite(Number(raw))?Number(raw):raw;
  const unit=String(a.unit_of_measurement||'').slice(0,12);
  const text=({on:kind==='motion'?'有活动':'已开',off:kind==='motion'?'安静':'已关',home:'在家',not_home:'离家',open:'已开',closed:'已关'})[raw];
  return {id:item.id,kind,name:String(a.friendly_name||item.id).slice(0,44),ok,
    value:ok?value:null,unit,label:!ok?'暂不可用':typeof text==='string'?text:raw+(unit?' '+unit:'')};
}
async function readEntity(base,token,item,signal,request=fetch){
  const r=await request(base+'/api/states/'+item.id,{method:'GET',redirect:'error',signal,
    headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
  if(!r.ok){
    await r.body?.cancel?.();
    if([401,403].includes(r.status))throw Error('令牌无效或没有读取权限');
    if(r.status===404)throw Error('未找到实体 '+item.id);
    throw Error('网关响应 '+r.status);
  }
  const buf=[];let size=0;
  for await(const b of r.body){
    if((size+=b.byteLength)>256*1024)throw Error('实体数据过大');
    buf.push(b);
  }
  return describe(item,JSON.parse(Buffer.concat(buf).toString('utf8')));
}
function cue(clip,text){return {clip,text}}
function react(prev,v,goal){
  if(!prev?.ok||!v?.ok||prev.kind!==v.kind)return;
  const a=prev.value,b=v.value;
  if(a===b)return;
  switch(v.kind){
    case 'steps':if(a<goal&&b>=goal)return cue('cheer','今天走到 '+goal+' 步啦！这一程我也陪你走完了。');break;
    case 'battery':if(a>20&&b<=20&&!v.charging)return cue('curious',v.name+'还剩 '+v.label+'，记得接上电源。');break;
    case 'presence':if(b==='home'||b==='on')return cue('greet','欢迎回来！今天要不要一起去菜圃转转？');break;
    case 'light':if(b==='off')return cue('doze','灯熄了，我也轻一点。');break;
    case 'door':if(b==='on'||b==='open')return cue('curious',v.name+'开了，我去门口看看。');break;
    case 'motion':if(b==='on')return cue('wink',v.name+'有动静，我也探个头。');break;
    case 'powerSource':if(b==='ac')return cue('happy','电脑接上电源了，我也充满精神了。');break;
    case 'idle':if(a>=10&&b<1)return cue('greet','回来啦？刚刚我在这里守着你的桌面。');break;
    case 'temperature':if(a<28&&b>=28&&['°C','℃'].includes(v.unit))return cue('surprised','屋里到 '+v.label+' 了，要不要开一会儿风扇？');break;
    case 'humidity':if(a>=35&&b<35&&v.unit==='%')return cue('curious','湿度降到 '+v.label+' 了，桌上的小花也想喝水。');break;
  }
}
function localReader(power){
  let status;
  if(process.platform==='win32'){
    try{status=require('koffi').load('kernel32.dll').func('int GetSystemPowerStatus(_Out_ void *)')}catch{}
  }
  let previous;
  return ()=>{
    const items=[];
    function push(kind,name,value,unit,label,extra={}){
      items.push({id:'pc.'+kind,name,kind,value,unit,ok:true,label:label??(value+unit),...extra});
    }
    let battery,ac=!power.isOnBatteryPower();
    if(status){
      const out=Buffer.alloc(12);
      if(status(out)){
        if(out[0]!==255)ac=out[0]===1;
        if(!(out[1]&128)&&out[2]<=100)battery=out[2];
      }
    }
    push('powerSource','电脑供电',ac?'ac':'battery','',ac?'接入电源':'使用电池');
    if(battery!=null)push('battery','电脑电量',battery,'%',null,{charging:ac});
    push('idle','离开电脑',Math.floor(power.getSystemIdleTime()/60),' 分钟');
    push('ram','内存使用',Math.round(100*(1-os.freemem()/os.totalmem())),'%');
    const sum=os.cpus().reduce((r,c)=>{
      r.idle+=c.times.idle;r.total+=Object.values(c.times).reduce((x,y)=>x+y,0);return r;
    },{idle:0,total:0});
    if(previous&&sum.total>previous.total)push('cpu','处理器负载',Math.round(100*(1-(sum.idle-previous.idle)/(sum.total-previous.total))),'%');
    previous=sum;
    return items;
  }
}
function createLife({root,safeStorage,power,say,paused,now=Date.now,request,local=localReader(power)}){
  const file=path.join(root,'companion-life.json');
  let config={local:false,alerts:false,goal:6000,ha:null},items=[],timer,aborted,version=0,
    lastHA=0,last=0,continuous=0,rested=false,clock=0,log=[],error='',busy=false;
  const known=new Map(),cooldown=new Map();
  let damaged=false;
  try{
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    config={local:data.local===true,alerts:data.alerts===true,goal:goal(data.goal),ha:data.ha?
      {base:endpoint(data.ha.base),secret:String(data.ha.secret),items:fields(data.ha.items)}:null};
  }catch(e){if(e.code!=='ENOENT')damaged=true}
  function goal(x){
    if(!Number.isInteger(x)||x<100||x>100000)throw Error('目标步数范围为 100 至 100000');
    return x;
  }
  function save(next){
    const tmp=file+'.'+randomUUID()+'.tmp';
    try{
      fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});
      fs.renameSync(tmp,file);
    }catch{
      try{fs.unlinkSync(tmp)}catch{}
      throw Error('无法保存设备配置');
    }
    config=next;damaged=false;
    version++;aborted?.abort();busy=false;lastHA=0;known.clear();error='';
    items=[];continuous=0;rested=false;last=0;
  }
  function view(){
    const ha=config.ha;
    return {local:config.local,alerts:config.alerts,goal:config.goal,ha:ha?{base:ha.base,items:ha.items}:null,
      items,log,at:clock,error:damaged?'无法读取设备配置，请重新连接。':error,busy};
  }
  function speak(event,automatic=false){
    if(!event||paused())return;
    if(automatic&&(!config.alerts||now()-last<180000))return;
    if(!say(event,automatic))return;
    if(automatic)last=now();
    log=[{...event,at:now()},...log].slice(0,4);
    return true;
  }
  function observe(list){
    for(const v of list){
      const prev=known.get(v.id);
      known.set(v.id,v);
      const event=react(prev,v,config.goal);
      if(event&&now()-(cooldown.get(v.id)||0)>1200000&&speak(event,true))cooldown.set(v.id,now());
      if(v.kind==='idle'){
        if(v.value>=5){continuous=0;rested=false}
        else if(!continuous)continuous=now();
        else if(!rested&&now()-continuous>=45*60000&&v.value<2)
          rested=!!speak(cue('wink','陪你坐了 45 分钟啦，起来伸个懒腰吧。'),true);
      }
    }
  }
  function plain(ha){
    if(!safeStorage.isEncryptionAvailable())throw Error('系统凭据保护暂不可用');
    try{return safeStorage.decryptString(Buffer.from(ha.secret,'base64'))}
    catch{throw Error('本机无法解锁令牌，请重新填写')}
  }
  async function poll(force=false){
    if(busy||paused())return;
    if(config.local){
      const pc=local();observe(pc);items=[...pc,...items.filter(v=>!v.id.startsWith('pc.'))];clock=now();
    }
    if(!config.ha||(!force&&now()-lastHA<60000))return;
    lastHA=now();busy=true;
    const rev=version,ha=config.ha;
    aborted=new AbortController();
    const signal=AbortSignal.any([aborted.signal,AbortSignal.timeout(6500)]);
    try{
      const token=plain(ha);
      const warnings=new Set();
      const fresh=await Promise.all(ha.items.map(async item=>{
        try{return await readEntity(ha.base,token,item,signal,request)}
        catch(e){
          warnings.add(/^(令牌|未找到实体|网关响应|实体)/.test(e.message)?e.message:'网关连接失败，请检查地址、证书和网络');
          return {id:item.id,name:item.id,kind:item.kind,ok:false,label:'离线'};
        }
      }));
      if(rev!==version||paused())return;
      error=[...warnings].join(' · ');observe(fresh);
      items=[...items.filter(v=>v.id.startsWith('pc.')),...fresh];clock=now();
    }catch(e){if(rev===version)error=e.message}
    finally{if(rev===version)busy=false}
  }
  function start(warm=false){
    clearInterval(timer);
    if(config.ha||config.local){
      const tick=()=>poll().catch(()=>{error='设备读数暂不可用'});
      if(!warm)tick();
      timer=setInterval(tick,15000);timer.unref?.();
    }
  }
  function pause(){version++;aborted?.abort();busy=false;continuous=0;lastHA=0;known.clear()}
  async function handle(op,x){
    if(op==='flags'){
      if(typeof x?.local!=='boolean'||typeof x.alerts!=='boolean')throw Error('无效的开关');
      save({...config,local:x.local,alerts:x.alerts,goal:goal(x.goal)});
    }else if(op==='attach'){
      const base=endpoint(x.base),selected=fields(x.items);
      let secret;
      if(x.token){
        if(typeof x.token!=='string'||!/^[!-~]{8,4096}$/.test(x.token.trim()))throw Error('令牌格式有误');
        if(!safeStorage.isEncryptionAvailable())throw Error('系统凭据保护暂不可用');
        secret=safeStorage.encryptString(x.token.trim()).toString('base64');
      }else if(config.ha?.base===base)secret=config.ha.secret;
      else throw Error('首次连接或更改地址后需要重新填写令牌');
      const ha={base,secret,items:selected};
      const rev=version,signal=AbortSignal.timeout(6500),token=plain(ha);
      try{
        await Promise.all(selected.map(item=>readEntity(base,token,item,signal,request)));
      }catch(e){throw Error(/^(令牌|未找到实体|网关响应|实体)/.test(e.message)?e.message:'未连接，请检查网关地址、证书及网络')}
      if(rev!==version)throw Error('配置已变化，请重试');
      save({...config,ha});
    }else if(op==='detach'){save({...config,ha:null});log=[];cooldown.clear()}
    else if(op==='refresh'){await poll(true);return view()}
    else if(op==='ask'){
      const v=items.find(i=>i.id===x&&i.ok);
      if(!v)throw Error('暂时无法读取这个设备');
      if(!speak(cue('curious',v.name+'，现在是 '+v.label+'。')))throw Error('请先恢复桌宠显示');
      return view();
    }else if(op==='demo'){
      const example={
        steps:[{kind:'steps',value:config.goal-1},{kind:'steps',value:config.goal}],
        light:[{kind:'light',value:'on'},{kind:'light',value:'off'}],
        home:[{kind:'presence',value:'not_home'},{kind:'presence',value:'home'}]
      }[x];
      if(!Array.isArray(example))throw Error('未知情景');
      const e=react(...example.map(v=>({...v,ok:true})),config.goal);
      speak({...e,text:'【试演】'+e.text});
      return {...view(),demo:e.text};
    }else if(op==='view')return view();
    else throw Error('未知设备操作');
    if(op!=='flags'||!config.local)log=[];
    await poll(true);start(true);return view();
  }
  return {handle,view,start,pause,close(){clearInterval(timer);pause()}};
}
module.exports={createLife,react,privateIP,endpoint,readEntity,fields,describe};

