'use strict';

// Windows platform list, checked against jlcodes99/cockpit-tools src/types/platform.ts.
// Only fresh profiles. The app never converts a local login database into an account.
const fs = require('node:fs');
const path = require('node:path');
const win = require('./account-windows.cjs');
const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);

const platforms = [];
const clients = Object.create(null);
function register(id, name, icon, methods, info = '') {
  platforms.push({id, name, icon, info, methods: methods.map(m => m.id)});
  for (const m of methods) clients[m.id] = {...m, platform: id};
}
const web = (id,url,label = '网页版') => ({id,label,url,type:'web'});
const ide = (id, names, label = '桌面版') => ({id, names, label, type:'ide'});
const desktop = (id,names,flags,label='桌面版') => ({id,names,flags,label,type:'app'});
const cli = (id,names,flag,label='命令行') => ({id,names,flag,label,type:'cli'});

register('codex','Codex','terminal',[
  cli('codex',['codex'],'CODEX_HOME','Codex CLI'),
  desktop('codexApp',['ChatGPT','Codex'],['CODEX_ELECTRON_USER_DATA_PATH','CODEX_HOME']),
  web('codexWeb','https://chatgpt.com/codex')
], '桌面版和 CLI 可共用此处的独立账号。网页版单独登录。');
register('antigravity','Antigravity','orbit',[
  desktop('ag',['Antigravity'],[],'App'),
  ide('agIde',['Antigravity IDE','antigravity-ide'],'IDE'),
  cli('agy',['agy'],'AGY_CLI_FORCE_FILE_TOKEN_STORAGE','agy CLI'),
  web('agWeb','https://antigravity.google.com/')
], 'App、IDE 和 CLI 需要支持独立登录存储。网页版不切换电脑上的 Google 账号。');
register('github-copilot','GitHub Copilot','code',[
  ide('vscode',['Code','Code - Insiders'],'VS Code'),
  web('ghWeb','https://github.com/copilot')
], '在独立的 VS Code 窗口中登录 GitHub，再选择用于 Copilot 的账号。');
register('cursor','Cursor','box',[ide('cursor',['Cursor']),web('cursorWeb','https://cursor.com/dashboard','账号网页')]);
register('claude_manager','Claude','sun',[
  cli('claude',['claude'],'CLAUDE_CONFIG_DIR','Claude Code'),
  desktop('claudeApp',['Claude'],['CLAUDE_USER_DATA_DIR']),
  web('claudeWeb','https://claude.ai/new')
]);
register('windsurf','Devin','waves',[ide('windsurf',['Devin','Windsurf'],'Devin / Windsurf')], 'Devin Desktop 是 Windsurf 的新名称，两个版本都可在这里选择。');
register('kiro','Kiro','orbit',[ide('kiro',['Kiro']),web('kiroWeb','https://app.kiro.dev/')]);
register('grok','Grok CLI','terminal',[cli('grok',['grok'],'GROK_HOME','Grok CLI')]);
register('codebuddy','CodeBuddy','code',[
  ide('cb',['CodeBuddy']),cli('cbCli',['codebuddy'],'CODEBUDDY_CONFIG_DIR','CodeBuddy CLI')
]);
register('codebuddy_cn','CodeBuddy CN','code',[
  ide('cbCn',['CodeBuddy CN','CodeBuddy']),cli('cbCliCn',['codebuddy'],'CODEBUDDY_CONFIG_DIR','CodeBuddy CLI')
], '首次登录请选择国内版账号。');
register('qoder','Qoder','box',[ide('qoder',['Qoder IDE','Qoder'])]);
register('qoder_cn','Qoder CN','box',[ide('qoderCn',['Qoder CN','Qoder','Qoder IDE'])]);
register('trae','TRAE','grid',[ide('trae',['Trae'])]);
register('trae_cn','TRAE CN','grid',[ide('traeCn',['Trae CN','Trae'])]);
register('trae_solo','TraeWork','grid',[ide('traeWork',['TraeWork','TRAE SOLO','Trae'],'TraeWork / SOLO')]);
register('trae_solo_cn','TraeWork CN','grid',[ide('traeWorkCn',['TraeWork CN','TRAE SOLO CN','Trae CN','Trae'],'TraeWork CN / SOLO CN')]);
register('workbuddy','WorkBuddy','case',[desktop('wb',['WorkBuddy','WorkBuddy-app'],['WORKBUDDY_CONFIG_DIR','WORKBUDDY_USER_DATA_DIR'])]);
register('workbuddy_ai','WorkBuddy AI','case',[desktop('wbAi',['WorkBuddyAI','WorkBuddyAI-app'],['WORKBUDDY_CONFIG_DIR','WORKBUDDY_USER_DATA_DIR'])], '国际版需要客户端同时支持独立配置和用户目录。');
register('minimaxcode','MiniMax Code','waves',[desktop('mini',['MiniMax Code'],['MINIMAX_DATA_DIR'])]);
register('zcode','ZCode','terminal',[desktop('zcode',['ZCode'],['ZCODE_DESKTOP_USER_DATA_DIR','ZCODE_DESKTOP_SESSION_DATA_DIR','ZCODE_DATA_BASE_DIR','ZCODE_DESKTOP_HOME_DIR'])]);
register('zed','Zed','grid',[
  {id:'zed',names:['Zed'],type:'zed',label:'桌面版'},web('zedWeb','https://dashboard.zed.dev/account','账号网页')
], '桌面版需要支持 credentials_url。移除前请在该独立窗口内退出登录，以清理它的系统钥匙串条目。');
register('t3code','T3 Code','code',[
  desktop('t3app',['T3 Code','T3 Code (Beta)','T3 Code (Nightly)','t3code'],['T3CODE_HOME']),
  cli('t3',['codex'],'CODEX_HOME','Codex 提供方')
], '独立桌面版可在 Settings → Providers 中登录。也可添加 Codex 提供方，复制它的 CODEX_HOME 到 T3 Code 手动关联。');
register('orca','Orca','orbit',[
  desktop('orca',['Orca'],['ORCA_USER_DATA_PATH'],'独立工作区')
], '在独立工作区中用 Orca 自带的账号菜单添加和选择提供方。这里切换整个工作区，不接管原有会话。');
register('gemini_desktop','Gemini','sun',[web('geminiWeb','https://gemini.google.com/app')], '上游 Gemini 桌面端仅限 macOS。Windows 使用独立浏览器资料。');

const hints={
  codex:'OpenAI · 桌面版与命令行',antigravity:'Google · App、IDE 与命令行', 'github-copilot':'GitHub · VS Code',
  cursor:'代码编辑器',claude_manager:'Anthropic · Claude Code 与桌面版',windsurf:'原 Windsurf · 代码编辑器',
  kiro:'AWS · 代码编辑器',grok:'Grok · 命令行',codebuddy:'腾讯 · 国际版编程助手',codebuddy_cn:'腾讯 · 国内版编程助手',
  qoder:'国际版代码编辑器',qoder_cn:'国内版代码编辑器',trae:'国际版代码编辑器',trae_cn:'国内版代码编辑器',
  trae_solo:'国际版工作助手 · SOLO',trae_solo_cn:'国内版工作助手 · SOLO CN',
  workbuddy:'腾讯 · 国内版办公助手',workbuddy_ai:'腾讯 · 国际版办公助手',
  minimaxcode:'MiniMax · 编程助手',zcode:'Z.ai · 编程助手',zed:'代码编辑器 · GitHub 登录',
  t3code:'多模型工作区 · 可关联 Codex',orca:'多模型工作区',gemini_desktop:'Google · 网页版'
};
for (const p of platforms) p.hint=hints[p.id];

const isCodex = m => ['codex','codexApp','t3'].includes(m);
const browserLabel = id => id === 'chrome' ? 'Chrome' : 'Edge';
const file = p => { try {return !!p && fs.statSync(p).isFile();} catch {return false;} };
const names = m => m.names.map(n => n.toLowerCase()+'.exe');
function acceptable(m, exe) {
  return typeof exe === 'string' && /^[a-z]:\\/i.test(exe) && !/[\x00-\x1f"]/.test(exe)
    && names(m).includes(path.basename(exe).toLowerCase()) && file(exe);
}
const special = {
  cbCn:['CodeBuddy CN'], qoderCn:['Qoder CN','QoderCN'], traeCn:['Trae CN'],
  traeWork:['TRAE SOLO','TraeWork'], traeWorkCn:['TRAE SOLO CN','TraeWork CN'],
  wbAi:['WorkBuddyAI','WorkBuddy AI','workbuddy-ai'], agIde:['Antigravity IDE'],
  claudeApp:['Claude','AnthropicClaude']
};
async function discover(custom) {
  const paths = win.discover();
  const sys = process.env.SystemRoot;
  const pf = process.env.ProgramFiles;
  const local = process.env.LOCALAPPDATA;
  const dirs = [path.join(local,'Programs'), local, pf, process.env['ProgramFiles(x86)'],
    ...[...new Set([path.parse(process.execPath).root,path.parse(__dirname).root,path.parse(local).root])]].filter(Boolean);
  const bins = (process.env.PATH || '').split(';').map(p => p.replace(/^"|"$/g, ''))
    .filter(p => /^[a-z]:\\/i.test(p) && !/\\\.codex\\tmp\\|\\WindowsApps\\/i.test(p));
  for (const m of Object.values(clients)) {
    if (m.type === 'web') continue;
    if (acceptable(m,custom[m.id])) { paths[m.id] = custom[m.id]; continue; }
    if (paths[m.id]) continue;
    if (m.id === 't3') { paths.t3 = paths.codex; continue; }
    const candidates = [];
    if (m.type === 'cli') {
      const roots = [path.join(process.env.USERPROFILE,'.local','bin'), ...bins];
      for (const d of roots) for (const n of m.names) candidates.push(path.join(d,n+'.exe'));
    } else {
      for (const d of dirs) for (const sub of special[m.id] || m.names) for (const name of m.names) {
        candidates.push(path.join(d,sub,name+'.exe'));
      }
      if (!special[m.id]) for (const d of bins.filter(d => /\\bin\\?$/i.test(d))) {
        for (const n of m.names) candidates.push(path.resolve(d,'..',n+'.exe'));
      }
    }
    paths[m.id] = candidates.find(file) || '';
  }
  if (!paths.codexApp) {
    try {
      const {stdout} = await run(path.join(sys,'System32','WindowsPowerShell','v1.0','powershell.exe'),
        ['-NoLogo','-NoProfile','-NonInteractive','-Command',
          '(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation'],
        {cwd:sys,windowsHide:true,timeout:7000,maxBuffer:4096,env:{...win.environment(),
          PSModulePath:path.join(sys,'System32','WindowsPowerShell','v1.0','Modules')}});
      if (/^[a-z]:\\/i.test(stdout.trim())) {
        const candidate = path.join(stdout.trim(),'app','ChatGPT.exe');
        if (file(candidate)) paths.codexApp = candidate;
      }
    } catch {}
  }
  if (!paths.codex && paths.codexApp) {
    const bundled=path.join(path.dirname(paths.codexApp),'resources','codex.exe');
    if (file(bundled)) paths.codex=paths.t3=bundled;
  }
  return paths;
}

// Check only installed application resources for supported profile options.
// This deliberately never examines app settings, browser data or a credential store.
async function supports(filePath, keys) {
  if (!file(filePath)) return false;
  const pending = new Set(keys);
  let tail = Buffer.alloc(0);
  for await (const piece of fs.createReadStream(filePath,{highWaterMark:512*1024})) {
    const bytes = Buffer.concat([tail,piece]);
    for (const k of pending) if (bytes.includes(k)) pending.delete(k);
    if (!pending.size) return true;
    tail = bytes.subarray(-100);
  }
  return false;
}
function resources(exe,m) {
  const dir = path.dirname(exe);
  const res = path.join(dir,'resources');
  if (m.type === 'ide' && !fs.existsSync(res)) {
    const build = fs.readdirSync(dir).find(n => /^[a-f0-9]{8,40}$/i.test(n) &&
      file(path.join(dir,n,'resources','app','out','main.js')));
    if (build) return path.join(dir,build,'resources');
  }
  if (m.id === 'wb' || m.id === 'wbAi') {
    if (file(path.join(res,'app.asar'))) return res;
    const versions = path.join(dir,'versions');
    try {
      const current = fs.readdirSync(versions).filter(x => /^\d+(\.\d+){1,4}$/.test(x))
        .sort((a,b) => b.localeCompare(a,'en',{numeric:true}))[0];
      if (current) return path.join(versions,current,'resources');
    } catch {}
  }
  return res;
}
function blocked(m,exe) {
  if (!exe || m.type==='web')return '';
  if (['ag','agIde'].includes(m.id)) {
    const dir=path.join(path.dirname(exe),'resources');
    if (file(path.join(dir,'agp-client-hook.cjs')) || file(path.join(dir,'agp-m.cjs'))) return 'HOOK';
  }
  if ((m.type === 'ide' || m.type === 'app') && fs.existsSync(path.join(path.dirname(exe),'data'))) return 'PORTABLE';
  return '';
}
const checks=new Map();
async function verifiedOption(f,keys) {
  if (!file(f))return false;
  const stat=fs.statSync(f);
  const key=f+'|'+keys.join('|');
  const version=[stat.ino,stat.mtimeMs,stat.size].join('|');
  if (checks.get(key)===version)return true;
  if (!(await supports(f,keys)))return false;
  checks.set(key,version);
  return true;
}
async function validate(m,exe) {
  if (!acceptable(m,exe)) throw new Error('MISSING');
  const res = resources(exe,m);
  const reason=blocked(m,exe);
  if (reason)throw new Error(reason);
  await win.verify(m.id === 't3' || m.id === 'codexApp' ? 'codex' : m.id,exe);
  if (m.id==='wb'||m.id==='wbAi'){
    const manifest=path.join(res,'app.asar.unpacked','cli','product.json');
    if (file(manifest)) {
      const meta=JSON.parse(fs.readFileSync(manifest,'utf8'));
      const overseas=!!meta.isOversea || /^workbuddy[ -]?ai$/i.test(meta.productName||meta.applicationName||'');
      if (overseas !== (m.id==='wbAi'))throw new Error('CHOOSE');
    }
  }
  if (m.type === 'ide') {
    const code = path.join(res,'app','out','main.js');
    if (!(await verifiedOption(code,['user-data-dir','extensions-dir'])) &&
        !(await verifiedOption(path.join(res,'app','out','mainImpl.js'),['user-data-dir','extensions-dir']))) throw new Error('INCOMPATIBLE');
  }
  if (m.id === 'ag' || m.id === 'agIde') {
    const servers = [path.join(res,'bin','language_server.exe'),path.join(res,'app','extensions','antigravity','bin','language_server_windows_x64.exe')];
    if (!(await verifiedOption(servers.find(file), ['AGY_CLI_FORCE_FILE_TOKEN_STORAGE']))) throw new Error('SHARED');
  }
  if (m.type==='zed' && !(await verifiedOption(exe,['credentials_url','user-data-dir']))) throw new Error('SHARED');
  if (m.flags?.length && !(await verifiedOption(path.join(res,'app.asar'), m.flags))) throw new Error('INCOMPATIBLE');
  if (m.type === 'cli') {
    const options=isCodex(m.id)?['cli_auth_credentials_store','account/login/start','account/read']:[m.flag];
    if (!(await verifiedOption(exe,options))) throw new Error('INCOMPATIBLE');
  }
}

const isolated = (env,home,sub) => Object.assign(env,{
  HOME:home,USERPROFILE:home,HOMEDRIVE:path.parse(home).root.slice(0,2),HOMEPATH:home.slice(2),
  APPDATA:sub('roaming'),LOCALAPPDATA:sub('local')
});
function launchSpec(m,sub,project) {
  const env = win.environment();
  const home = sub('home'), user = sub('user'), data = sub('data');
  const args = [];
  const id = m.id;
  if (isCodex(id)) {
    env.CODEX_HOME = sub('codex');
    if (id === 'codexApp') env.CODEX_ELECTRON_USER_DATA_PATH = user;
  } else if (id !== 'zcode') {
    isolated(env,home,sub);
  }
  if (m.type === 'ide') args.push(...win.editorArgs(user,sub('extensions'),project));
  if (m.type === 'app' || m.type==='zed') args.push('--user-data-dir='+user);
  if (id === 't3app' || id === 'orca') {
    env.CODEX_HOME=path.join(home,'.codex');
    env.CLAUDE_CONFIG_DIR=path.join(home,'.claude');
    if (id==='t3app') env.T3CODE_HOME=data;
    else env.ORCA_USER_DATA_PATH=user;
  }
  if (id === 'ag' || id === 'agIde' || id === 'agy') env.AGY_CLI_FORCE_FILE_TOKEN_STORAGE = '1';
  if (id === 'kiro') {
    env.AWS_SHARED_CREDENTIALS_FILE = path.join(home,'.aws','credentials');
    env.AWS_CONFIG_FILE = path.join(home,'.aws','config');
  }
  if (['cb','cbCn','cbCli','cbCliCn'].includes(id)) env.CODEBUDDY_CONFIG_DIR = data;
  if (id === 'claude' || id === 'claudeApp') env.CLAUDE_CONFIG_DIR = data;
  if (id === 'claudeApp') env.CLAUDE_USER_DATA_DIR = user;
  if (id === 'grok') env.GROK_HOME = data;
  if (id === 'wb' || id === 'wbAi') {
    env.WORKBUDDY_CONFIG_DIR = env.CODEBUDDY_CONFIG_DIR = env.WORKBUDDY_DATA_DIR = data;
    env.WORKBUDDY_USER_DATA_DIR = user;
    args.push('--new-window');
  }
  if (id === 'mini') { env.MINIMAX_DATA_DIR = data; args.push('--data-dir='+data); }
  if (id === 'zcode') Object.assign(env,{ZCODE_DESKTOP_USER_DATA_DIR:user,ZCODE_DESKTOP_SESSION_DATA_DIR:sub('session'),
    ZCODE_DATA_BASE_DIR:data,ZCODE_DESKTOP_HOME_DIR:data});
  return {env,args};
}
module.exports = { platforms, clients, discover, validate, acceptable, isCodex, browserLabel, launchSpec, blocked };
