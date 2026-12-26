'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const adapters = require('./account-platforms.cjs');
const windows = require('./account-windows.cjs');
const codex = require('./account-codex.cjs');
const {readClient}=require('./account-cli.cjs');

const messages = {
  BAD:'操作无效，请刷新账号列表。', DUP:'这个平台已有同名账号，请换个名称。',
  NAME:'请输入 1 到 28 个字符的本地名称，避免填写口令或密钥。',
  STORE:'账号清单无法安全读取，原文件已保留。请检查本地目录和写入权限。',
  MISSING:'未找到该客户端。可点「选择程序」指定已安装的官方 .exe。',
  CHOOSE:'请选择与当前入口匹配的官方程序，不能选择脚本、快捷方式或安装包。',
  POLICY:'浏览器策略指定了固定的用户目录，无法单独打开该账号。',
  PRIVATE:'浏览器策略禁用了无痕窗口，已停止打开。请在登录方式中选择其他浏览器。',
  TRUST:'无法验证官方程序的数字签名，请重新选择已签名的原版客户端。',
  PORTABLE:'该程序使用自带的便携目录，无法保证账号分开。请选择标准安装版。',
  SHARED:'该版本使用系统共享登录，请改用支持独立存储的版本或网页版。',
  HOOK:'此安装目录含额外的 AGP 挂钩，未启动。可改选原版程序或使用网页版。',
  INCOMPATIBLE:'当前版本未检测到独立目录支持，已停止启动。请检查版本和程序路径。',
  OPEN:'客户端没有正常启动，原选择已保留。请检查客户端和工作目录。',
  DIR:'工作目录不可用，请重新选择本机文件夹。',
  MODE:'此资料未使用 ChatGPT 登录，请新建账号并通过官方页面登录。',
  CLI_STATE:'客户端没有返回可确认的状态，请在独立命令行内检查登录或版本。',
  LOGIN:'未完成登录，请重试。', CANCEL:'已取消操作。', LOGIN_TIMEOUT:'登录已超时，请重新登录。',
  TIMEOUT:'客户端响应超时，请重试。', AUTH_URL:'客户端没有返回可信的官方授权地址。',
  RPC:'未能读取 Codex 状态，请检查 CLI 版本、网络或登录情况。',
  BROWSER:'需要先安装 Chrome 或 Edge。已绑定的账号只能用原浏览器打开。',
  BUSY:'上一个操作还在进行，请稍候。', OUT:'此账号尚未登录。请在账号页点击「登录」。',
  LOCKED:'未能移到回收站，请关闭此账号的客户端和独立浏览器窗口后重试。',
  TEMPORARY:'此账号上次使用了无痕窗口，请前往账号页选择打开方式。',
  LIMIT:'已达到本地清单上限。', OTHER:'操作未完成，未显示客户端的原始输出。'
};
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const own = (o,k) => typeof k==='string' && Object.hasOwn(o,k);
const fail = msg => {throw new Error(msg);};
function label(value,limit=28) {
  if (typeof value!=='string') fail('NAME');
  const v=value.trim().normalize('NFC');
  if (v.length>limit || (!v && limit===28) || /[\p{Cc}\p{Cf}]|(?:sk-|ghp_|Bearer |eyJ[\w-]{10,})/iu.test(v)) fail('NAME');
  return v;
}
function subdir(parent,name,create=true) {
  if (!/^[a-z0-9_-]+$/i.test(name)) fail('STORE');
  const full=path.join(parent,name);
  let s=fs.lstatSync(full,{throwIfNoEntry:false});
  if (!s) {
    if (!create) return '';
    fs.mkdirSync(full,{mode:0o700});
    s=fs.lstatSync(full);
  }
  if (s.isSymbolicLink() || !s.isDirectory()) fail('STORE');
  return full;
}
function storeRoot(local) {
  if (!local || !/^[A-Z]:\\/i.test(local)) fail('STORE');
  return subdir(subdir(local,'BlackShoresTerminal'),'Accounts-v1');
}
function validFolder(p,root) {
  if (typeof p!=='string'|| !/^[a-z]:\\/i.test(p)||/["\x00-\x1f]/.test(p)) return false;
  try {
    const dst=fs.realpathSync.native(p).toLowerCase(), dir=fs.realpathSync.native(root).toLowerCase();
    return fs.statSync(p).isDirectory() && dst!==dir && !dst.startsWith(dir+'\\');
  } catch {return false;}
}
function existingProfile(root,id) {
  const parent=subdir(root,'profiles',false);
  return parent && subdir(parent,id,false);
}
function forget(v,a) {
  v.items=v.items.filter(x=>x.id!==a.id);
  if (v.current[a.platform]!==a.id) return;
  const replacement=v.items.find(x=>x.platform===a.platform);
  if (replacement) v.current[a.platform]=replacement.id;
  else delete v.current[a.platform];
}
function read(root) {
  const file=path.join(root,'index.json');
  if (!fs.existsSync(file)) return {v:1,items:[],current:{},custom:{},focus:'codex'};
  const st=fs.lstatSync(file);
  if (st.isSymbolicLink() || !st.isFile() || st.nlink!==1 || st.size>2*1024*1024) fail('STORE');
  const v=JSON.parse(fs.readFileSync(file,'utf8'));
  if (v?.v!==1 || !Array.isArray(v.items) || v.items.length>500 ||
      !v.current || !v.custom || !adapters.platforms.some(p=>p.id===v.focus)) fail('STORE');
  const seen=new Set();
  for (const a of v.items) {
    if (!uuid.test(a.id) || seen.has(a.id) || !own(adapters.clients,a.method) ||
        a.platform!==adapters.clients[a.method].platform || label(a.name)!==a.name ||
        label(a.tag,16)!==a.tag || !['chrome','edge'].includes(a.browser)) fail('STORE');
    seen.add(a.id);
  }
  for (const [k,value] of Object.entries(v.current)) {
    if (!v.items.some(a=>a.id===value && a.platform===k)) fail('STORE');
  }
  for (const a of v.items) if (!own(v.current,a.platform)) fail('STORE');
  // An interrupted removal can be replayed without creating or deleting a directory.
  // Keep the row if the profile is still in place. The next save clears the marker.
  if (own(v,'removing')) {
    const a=v.items.find(x=>x.id===v.removing);
    if (!a) fail('STORE');
    if (!existingProfile(root,a.id)) forget(v,a);
    delete v.removing;
  }
  return v;
}
function commit(root,value) {
  const tmp=path.join(root,randomUUID()+'.tmp');
  try {
    fs.writeFileSync(tmp, JSON.stringify(value,null,2), {flag:'wx',mode:0o600,flush:true});
    fs.renameSync(tmp,path.join(root,'index.json'));
  } catch {
    try {fs.unlinkSync(tmp);} catch {}
    fail('STORE');
  }
}

function createAccountCenter({local,ui,notify=()=>{},native=windows,client=adapters,rpc=codex}) {
  let root, db, paths, busy=null, controller, loading, logos={};
  const states=new Map();
  const platform=id=>client.platforms.find(p=>p.id===id);
  const get=id=>db.items.find(a=>a.id===id);
  function load() {
    if (db) return;
    try { root=storeRoot(local); db=read(root); }
    catch {fail('STORE');}
  }
  async function scan() {
    const found=await client.discover(db.custom);
    const marks={};
    if (ui.icon) await Promise.all(client.platforms.map(async p=>{
      const key=p.methods.find(id=>found[id] && client.clients[id].type!=='cli' && !client.blocked(client.clients[id],found[id]));
      if (key) {
        try {marks[p.id]=await ui.icon(found[key]);} catch {}
      }
    }));
    // Some shell installations return the same generic application icon for unrelated clients.
    const entries=Object.entries(marks);
    logos=Object.fromEntries(entries.filter(([k,url])=>url && !entries.some(([id,other])=>id!==k&&url===other)));
    paths=found;
  }
  async function init() {
    load();
    if (paths) return;
    if (!loading) loading=scan().finally(()=>{loading=null;});
    await loading;
  }
  function update(fn) {
    const next=structuredClone(db);
    fn(next);
    commit(root,next);
    db=next;
  }
  let revision=0;
  function snapshot() {
    return {
      revision:++revision,
      platforms: client.platforms.map(p=>({...p,logo:logos[p.id]||'',pinned:Array.isArray(db.pins)&&db.pins.includes(p.id),methods:p.methods.map(key=>{
        const m=client.clients[key];
        const reason=client.blocked(m,paths[key]);
        return {id:key,label:m.label,type:m.type,problem:messages[reason]||'',found:m.type==='web'?!!(paths.chrome||paths.edge):!!paths[key]&&!reason,
          configured:!!db.custom[key],filename:m.names?.[0]?m.names[0]+'.exe':''};
      })})),
      browser:paths.chrome?'Chrome':paths.edge?'Edge':'',
      browsers:['chrome','edge'].filter(k=>!!paths[k]).map(key=>({key,name:client.browserLabel(key)})),
      current:db.current, focus:db.focus, busy:busy?{...busy}:null,
      items:db.items.map(a=>({
        id:a.id,platform:a.platform,name:a.name,tag:a.tag,method:a.method,browser:client.browserLabel(a.browser),
        folder:a.folder?path.basename(a.folder)||a.folder:'',opened:a.opened,confirmed:a.confirmed,temporary:!!a.temporary,
        status:states.get(a.id)||null
      }))
    };
  }
  const reply=(ok,msg='',extra={})=>({ok,msg,...extra,...(db && paths?{data:snapshot()}:{})});
  const note=(text,cancellable=false)=>{busy.text=text;busy.cancellable=cancellable;notify();};
  function recent() {
    // Keep tray creation cheap: no app discovery and no process on startup.
    try {
      if (!db && !fs.existsSync(path.join(local,'BlackShoresTerminal','Accounts-v1','index.json'))) return [];
      load();
      return db.items.filter(a=>!a.temporary).sort((a,b)=>b.opened-a.opened || b.created-a.created).slice(0,6)
        .map(a=>({id:a.id,name:a.name,platform:platform(a.platform).name,current:db.current[a.platform]===a.id}));
    } catch {return [];}
  }
  function cancel(){
    if(!controller||controller.signal.aborted)return;
    controller.abort();
    if(busy?.cancellable)note('正在取消…',false);
  }
  function check(){if(controller?.signal.aborted)fail('CANCEL');}
  function profile(a) {
    const dir=subdir(subdir(root,'profiles'),a.id);
    return name=>subdir(dir,name);
  }
  async function web(a,sub,url,privateBrowser='') {
    const kind=privateBrowser||a.browser;
    if (!['chrome','edge'].includes(kind))fail('BAD');
    const exe=paths[kind];
    if (!exe) fail('BROWSER');
    await native.verify(kind,exe,!!privateBrowser);
    check();
    const profile=sub(privateBrowser?'private-'+kind:'browser');
    await native.openGui(exe,native.browserArgs(profile,url,privateBrowser));
  }
  function prepareHome(sub) {
    const home=sub('codex');
    const config=path.join(home,'config.toml');
    if (!fs.existsSync(config)) {
      fs.writeFileSync(config,'cli_auth_credentials_store = "file"\ncheck_for_update_on_startup = false\n[analytics]\nenabled = false\n',
        {flag:'wx',mode:0o600});
    } else if (fs.lstatSync(config).isSymbolicLink()) fail('STORE');
    return home;
  }
  async function account(a,sub,action,privateBrowser='') {
    const key=a.method==='t3'?'t3':'codex';
    await client.validate(client.clients[key],paths[key]);
    check();
    const info=await rpc.request({exe:paths[key],home:prepareHome(sub),cwd:sub('control'),action,
      signal:controller.signal,openBrowser:url=>web(a,sub,url,privateBrowser),
      progress:()=>note('请在'+(privateBrowser?'无痕窗口':'独立浏览器')+'中完成 ChatGPT 授权，最长等待 5 分钟。',true)});
    check();
    const prev=states.get(a.id);
    if (action==='check' && prev?.limits && codex.sameAccount(prev,info)) {
      info.limits=prev.limits; info.quotaAt=prev.quotaAt;
    } else if (info.limits) info.quotaAt=Date.now();
    states.set(a.id,info);
    return info;
  }
  async function open(a,mode,privateBrowser='') {
    const method=mode||a.method;
    if (method!==a.method && !(['codex','codexApp'].includes(a.method)&&['codex','codexApp'].includes(method))) fail('BAD');
    const m=client.clients[method],sub=profile(a);
    if (m.type==='web') {
      await web(a,sub,m.url,privateBrowser);
    } else {
      await client.validate(m,paths[method]);
      check();
      if (client.isCodex(method)) {
        prepareHome(sub);
        if (paths.codex || method==='t3') {
          const info=await account(a,sub,'check');
          if (info.state!=='in') fail('OUT');
        }
      }
      const folder=m.type==='cli'||m.type==='ide'?a.folder||'':'';
      if (folder && !validFolder(folder,root)) fail('DIR');
      const {env,args}=client.launchSpec(m,sub,folder);
      if(m.type==='zed'){
        // Zed uses this setting as its keychain label. It does not change the service endpoint.
        const config=path.join(subdir(sub('user'),'config'),'settings.json');
        const key='https://zed.dev/black-shores/'+a.id;
        if(!fs.existsSync(config)){
          fs.writeFileSync(config,JSON.stringify({credentials_url:key,telemetry:{diagnostics:false,metrics:false}},null,2),{flag:'wx'});
        }else{
          try {
            const stat=fs.lstatSync(config);
            if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>512000)fail('SHARED');
            if(JSON.parse(fs.readFileSync(config,'utf8')).credentials_url!==key)fail('SHARED');
          }catch{fail('SHARED');}
        }
      }
      if (m.type==='cli') {
        const cwd=folder || subdir(subdir(root,'projects'),a.id);
        native.openConsole(paths[method],client.isCodex(method)?[...rpc.flags,...args]:args,env,cwd);
      } else await native.openGui(paths[method],args,env);
    }
    update(v=>{
      v.current[a.platform]=a.id; v.focus=a.platform;
      const row=v.items.find(x=>x.id===a.id);
      row.opened=Date.now(); row.method=method;
      row.temporary=!!privateBrowser;
    });
    if(privateBrowser)return '已请求用 '+client.browserLabel(privateBrowser)+' 无痕窗口打开。此账号暂不在托盘显示，常规打开后恢复。';
    return m.type==='web'?'已请求用「'+a.name+'」的独立浏览器打开，请在网页中确认登录。':
      '已启动「'+a.name+'」的'+m.label+'。已打开的其他窗口保持不变。';
  }
  async function task(op,payload) {
    if (op==='refresh') {
      await scan();
      return '已重新检测本机程序。';
    }
    if (op==='checkAll') {
      const items=db.items.filter(a=>(client.isCodex(a.method)||a.method==='claude') &&
          paths[a.method==='codexApp'?'codex':a.method]);
      let signed=0,out=0,unknown=0;
      for(const [i,a] of items.entries()){
        check();
        note('正在检查登录 · '+(i+1)+' / '+items.length+' · '+a.name,true);
        try {
          const sub=profile(a);
          let status;
          if (a.method==='claude') {
            const m=client.clients.claude;
            await client.validate(m,paths.claude);
            check();
            const {env}=client.launchSpec(m,sub,'');
            status=await readClient(m.id,paths.claude,env,sub('control'),controller.signal);
            check();states.set(a.id,status);
          }else status=await account(a,sub,'check');
          if(status.state==='in')signed++;else out++;
        }catch(e){check();if(e.message==='CANCEL')throw e;unknown++;states.delete(a.id);}
      }
      return '共检查 '+items.length+' 个账号，已登录 '+signed+' 个，未登录 '+out+' 个，未能确认 '+unknown+' 个。';
    }
    if (op==='pin') {
      if (!platform(payload.id))fail('BAD');
      update(v=>{
        const set=new Set(Array.isArray(v.pins)?v.pins:[]);
        if (set.has(payload.id)) set.delete(payload.id);
        else set.add(payload.id);
        v.pins=[...set];
      });
      return '';
    }
    if (op==='add' || op==='edit') {
      const old=get(payload.id);
      if (op==='edit' && !old) fail('BAD');
      const method=old && op==='edit'?old.method:payload.method;
      if (!own(client.clients,method)) fail('BAD');
      const m=client.clients[method], pid=m.platform;
      const name=label(payload.name),tag=label(payload.tag||'',16);
      if (db.items.some(a=>a.platform===pid && (op==='add'||a.id!==old.id) &&
          a.name.localeCompare(name,'zh-CN',{sensitivity:'accent'})===0)) fail('DUP');
      if (op==='edit') {
        update(v=>Object.assign(v.items.find(x=>x.id===old.id),{name,tag}));
        return '已保存本地名称和标签。';
      }
      if (db.items.length>=500) fail('LIMIT');
      const id=randomUUID();
      const browser=paths.chrome?'chrome':'edge';
      update(v=>{
        v.items.push({id,platform:pid,name,tag,method,browser,folder:'',created:Date.now(),opened:0,confirmed:0});
        v.current[pid] ||= id;
        v.focus=pid;
      });
      return '已添加「'+name+'」。首次使用时请登录对应的官方客户端。';
    }
    if (op==='choose' || op==='auto') {
      const m=client.clients[payload.method];
      if (!m || m.type==='web') fail('BAD');
      if (op==='auto') {
        update(v=>{delete v.custom[m.id];});
        await scan();
        return '已恢复自动查找。';
      }
      const exe=await ui.program(m);
      if (!exe) return '';
      if (!client.acceptable(m,exe)) fail('CHOOSE');
      await client.validate(m,exe);
      update(v=>{v.custom[m.id]=exe;});
      await scan();
      return '客户端验证通过。';
    }
    const a=get(payload.id);
    if (!a) fail('BAD');
    const m=client.clients[a.method];
    const setRow=patch=>update(v=>Object.assign(v.items.find(x=>x.id===a.id),patch));
    switch(op) {
      case 'select':
        update(v=>{v.current[a.platform]=a.id;v.focus=a.platform;});
        return '当前账号已设为「'+a.name+'」。下次从这里打开时生效。';
      case 'open':
        if (payload.fromTray && a.temporary) fail('TEMPORARY');
        return await open(a,payload.method);
      case 'privateWeb':
        if (m.type!=='web'||!['chrome','edge'].includes(payload.browser))fail('BAD');
        return await open(a,a.method,payload.browser);
      case 'login': case 'check': case 'quota': {
        if (payload.browser!==undefined && (op!=='login'||!['chrome','edge'].includes(payload.browser)))fail('BAD');
        if ((m.id==='claude'&&op==='check')||(m.id==='agy'&&op==='quota')) {
          note(op==='quota'?'正在查询 Antigravity 额度…':'正在检查 Claude Code 登录…',true);
          await client.validate(m,paths[m.id]);
          check();
          const sub=profile(a),{env}=client.launchSpec(m,sub,'');
          states.delete(a.id);
          const result=await readClient(m.id,paths[m.id],env,sub('control'),controller.signal);
          check();states.set(a.id,result);
          return result.state==='out'?'此账号尚未登录。':op==='quota'?'已更新模型额度。':'已确认 Claude Code 登录。';
        }
        if (!client.isCodex(a.method)) fail('BAD');
        note(op==='quota'?'正在向 Codex 查询额度…':op==='login'?'正在准备官方登录…':'正在读取登录状态…',true);
        let info;
        try {info=await account(a,profile(a),op,payload.browser);}
        catch(e) {check();if(e.message!=='CANCEL') states.delete(a.id);throw e;}
        if (info.state==='out') return '此账号尚未登录。';
        if (op==='quota' && !info.limits?.length) return '已识别登录，官方未返回可用额度。';
        return op==='quota'?'已更新此账号的额度。':'已确认此账号的 ChatGPT 登录。';
      }
      case 'confirm':
        if (client.isCodex(a.method)||a.temporary) fail('BAD');
        setRow({confirmed:a.confirmed?0:Date.now()});
        return a.confirmed?'已取消手动标记。':'已记录你确认登录的时间。';
      case 'folder': case 'clearFolder': {
        if (!['cli','ide'].includes(m.type) && m.id!=='codexApp') fail('BAD');
        const folder=op==='folder'?await ui.folder():'';
        if (op==='folder' && !folder) return '';
        if (folder && !validFolder(folder,root)) fail('DIR');
        setRow({folder});
        return folder?'已选择工作目录。':'已恢复默认启动目录。';
      }
      case 'copyHome':
        if (!client.isCodex(a.method)) fail('BAD');
        ui.copy(prepareHome(profile(a)));
        return '已复制独立 CODEX_HOME 路径。仅包含目录名。';
      case 'remove': {
        if (!(await ui.confirm(a))) return '';
        const dir=existingProfile(root,a.id);
        const next=structuredClone(db);
        forget(next,a);
        if (dir) {
          // Persist intent before the irreversible part. During trash(), db still
          // shows the original account, and busy prevents concurrent changes.
          commit(root,{...db,removing:a.id});
          try {await ui.trash(dir);}
          catch {
            try {commit(root,db);} catch {} // The marker also recovers a locked profile.
            fail('LOCKED');
          }
        }
        let pending=false;
        try {commit(root,next);}
        catch (e) {
          if (!dir) throw e;
          pending=true; // read() can finish the removal from the persisted marker.
        }
        db=next;
        states.delete(a.id);
        if (pending) return '独立客户端资料已移到回收站，工作目录已保留。账号清单将在下次保存时整理。';
        return dir?'独立客户端资料已移到回收站，工作目录已保留。':'已移除本地账号，工作目录已保留。';
      }
      default:fail('BAD');
    }
  }
  async function call(op,payload={}) {
    try {
      await init();
      if (op==='list') return reply(true);
      if (op==='cancel') { if (busy?.cancellable) cancel();return reply(true); }
      if (busy) fail('BUSY');
      if (!payload || typeof payload!=='object' || typeof op!=='string') fail('BAD');
      busy={id:payload.id,op,text:op==='open'?'正在检查并启动客户端…':'正在处理…',cancellable:false};
      controller=new AbortController();
      notify();
      try {
        const msg=await task(op,payload);
        return {ok:true,msg};
      } finally {
        controller=null;busy=null;notify();
      }
    } catch (e) {
      return {ok:false,msg:own(messages,e.message)?messages[e.message]:messages.OTHER};
    }
  }
  return {
    recent,cancel,
    async invoke(op,payload) {
      const result=await call(op,payload);
      return result.data?result:reply(result.ok,result.msg);
    }
  };
}
module.exports={createAccountCenter};
