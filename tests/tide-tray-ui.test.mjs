import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const src = file => read('apps/desktop/src/' + file);
const edge = ['PROGRAMFILES(X86)', 'PROGRAMFILES', 'LOCALAPPDATA'].map(key => process.env[key])
  .filter(Boolean).map(dir => path.join(dir, 'Microsoft/Edge/Application/msedge.exe')).find(fs.existsSync);
const themes = ['qinglan', 'paper', 'low'];
// Set SYS_TRAY_SHOTS_DIR to a temporary directory to retain the review PNGs.
const shots = process.env.SYS_TRAY_SHOTS_DIR;

test('tray keeps the original CSP, local dependencies, DOM controls and isolated preload', () => {
  const html = src('tide-tray.html'), js = src('tide-tray.js'), css = src('tide-tray.css');
  const csp = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'";
  assert.deepEqual([...html.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/g)].map(m => m[1]), [csp]);
  assert.deepEqual([...html.matchAll(/<(?:link|script)\b[^>]*?(?:src|href)="([^"]+)"/g)].map(m => m[1]),
    ['shore-tokens.css','tide-tray.css','tide-icons.js','tide-tray.js']);
  assert.doesNotMatch(html, /<style\b|<script(?! src=)|\son\w+=|\sstyle=/i);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for (const id of 'surface name status portrait face phase time duration clock end finish task water cups visibility visibleKey ghost ghostKey resize size music song veil sub heading options tip'.split(' ')) {
    assert.ok(ids.includes(id),id);
  }
  for (const op of 'home roster prev next games chat notes community journal-focus clock haven haven-water display ghost music music-next advanced videos appearance'.split(' ')) {
    assert.ok(html.includes('data-op="' + op + '"'),op);
  }
  for (const menu of ['accounts','duration','end','sizes','quit']) assert.ok(html.includes('data-menu="' + menu + '"'));
  const preload = src('tide-tray-preload.cjs'), main = src('tide-tray.cjs');
  assert.match(preload, /exposeInMainWorld\('tide'/);
  for (const [hook,event] of Object.entries({onOpen:'open',onStatus:'status',portrait:'art',action:'click'})) {
    assert.ok(js.includes('api.'+hook+'('),hook);
    assert.match(preload,new RegExp(hook + ':.*tide:' + event));
  }
  assert.match(main,/on\('blur'.*hide\(\)/);
  assert.match(main,/contextIsolation:true,nodeIntegration:false,sandbox:true/);
  assert.match(js,/window\.tide/);
  assert.doesNotMatch(js,/ipcRenderer|require\(|\.innerHTML\s*=/);
  for (const key of ['omni-ui-theme','omni-ui-qinglan-tone','omni-ui-motion']) assert.ok(js.includes(key));
  assert.match(html, /data-theme="qinglan"/);
  for (const rule of ['[data-theme=paper]', '[data-tone=low]', ':focus-visible']) assert.ok(css.includes(rule),rule);
  const tokens = src('shore-tokens.css');
  assert.match(html, /<html\b[^>]*\bdata-shore-window\b/);
  for (const rule of ['@layer shore-calm', 'html[data-motion=off]', 'html[data-motion=reduced]']) assert.ok(tokens.includes(rule),rule);
  assert.match(tokens, /prefers-reduced-motion:\s*reduce\b/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
  assert.doesNotMatch(css, /gradient\(|drop-shadow\(|url\(/i);
});

function browser(check) {
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required for the Windows UI checks');
  return withHeadlessPage(async page => {
    const {send, evaluate, screenshot, logs} = page;
    const run = (fn, ...args) => evaluate('(' + fn + ')(...' + JSON.stringify(args) + ')');
    const paint = () => run(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
    async function key(key, modifiers=0) {
      const windowsVirtualKeyCode = {Enter:13, Escape:27, Tab:9, Home:36, End:35, ArrowLeft:37, ArrowUp:38, ArrowRight:39, ArrowDown:40}[key];
      const info = {key,code:key,windowsVirtualKeyCode,modifiers};
      await send('Input.dispatchKeyEvent',{...info,type:'keyDown',text:key==='Enter'?'\r':''});
      await send('Input.dispatchKeyEvent',{...info,type:'keyUp'});
    }
    async function capture(name, tray=false) {
      await paint();
      if (tray) await run(() => Promise.all(document.getAnimations()
        .filter(a => a instanceof CSSTransition).map(a => a.finished)).then(() => true));
      const png = await screenshot();
      if (shots) {
        fs.mkdirSync(shots,{recursive:true});
        fs.writeFileSync(path.join(shots,name+'.png'),png);
      }
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],await run(() => [innerWidth,innerHeight]));
      assert.deepEqual(await run(inspect, tray),[],name);
    }
    await check({...page,run,paint,key,capture});
    assert.deepEqual(logs.filter(line => /^\[(?:exception|console\.error)\]/.test(line)),[]);
  },{executablePath:edge});
}

// Measure actual content extents even when the headless browser hides scrollbar paint.
function inspect(tray) {
  const root = document.querySelector(tray?'#surface':'#tab-tools');
  const problems = [];
  const rgb = value => value.match(/[\d.]+/g).map(Number);
  function luminance(value) {
    const [r,g,b] = rgb(value).map(n => n/255).map(v => v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  for (const node of [root,...root.querySelectorAll('*')]) {
    if (!node.getClientRects().length || node instanceof SVGElement || !node.clientWidth) continue;
    const name = node.id || node.className || node.tagName;
    const style = getComputedStyle(node);
    const ellipsis = tray && node.matches('#name,#task,#song,.tag,.ac-short');
    if (node.scrollWidth>node.clientWidth+1 && !ellipsis) problems.push('width '+name);
    if (node.scrollHeight>node.clientHeight+1 && !node.matches('.et-host,.sys-app-net details,.choices')) problems.push('height '+name);
    if (node.matches('button,select,.sys-status,.sys-drive em,.sys-drive small,.sys-row span,.sys-proc span,.sys-network strong,code,#time,#size,#cups,.tag,#status')) {
      if (!style.fontVariantNumeric.includes('tabular-nums')) problems.push('digits '+name);
    }
    if (node.matches('button,small,.sys-note,.sys-proc span,.sys-status,#phase,#time,#status,#mix,.tag,#cups')) {
      let bg=node;
      while (bg && getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)') bg=bg.parentElement;
      if (!bg) continue;
      const a=luminance(style.color), b=luminance(getComputedStyle(bg).backgroundColor);
      if ((Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5) problems.push('contrast '+name);
    }
  }
  return problems;
}

function mockTray() {
  window.commands=[];
  window.tide={
    onOpen:fn=>window.openPanel=fn, onStatus:fn=>window.updatePanel=fn,
    portrait:async()=>'/assets/brand/app-icon.png',
    action:async op=>{window.commands.push(op);return op==='haven-water'?'已记下 · 今天喝了 7 杯水':''}
  };
  window.sample={
    id:'mock',version:1,name:'小潮',size:220,hidden:false,ghost:false,
    playing:true,song:'沿海公路',end:0,left:0,water:6,hideKey:'Ctrl Shift H',ghostKey:'Ctrl Shift M',
    nextTask:{id:17,title:'整理本周的阅读笔记',overdue:false},
    accounts:[{id:'00000000-0000-0000-0000-000000000001',platform:'示例平台',name:'本地示例',current:true}]
  };
}

async function checkTrayMotion(run, duration, visible = true) {
  const motion = await run(() => {
    const style = getComputedStyle(clock);
    const knob = getComputedStyle(visibility.querySelector('.knob'), '::after');
    return {
      duration: style.transitionDuration, timing: style.transitionTimingFunction, properties: style.transitionProperty,
      sheet: getComputedStyle(sub).animationName, left: knob.left,
      transform: knob.transform, translate: knob.translate, scale: knob.scale, rotate: knob.rotate,
    };
  });
  assert.deepEqual(motion, {
    duration, timing: 'linear', properties: 'opacity, color, background-color, border-color, outline-color',
    sheet: 'none', left: visible ? '18px' : '3px',
    transform: 'none', translate: 'none', scale: 'none', rotate: 'none',
  });
}

test('Edge renders the compact tray, synchronizes audio and traps keyboard input in sheets', {timeout:60000}, () => browser(async page => {
  const {run,evaluate,send,navigate,setViewport,key,paint,capture} = page;
  await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+mockTray+')()'});
  await setViewport(374,558);
  await navigate('/apps/desktop/src/tide-tray.html');
  await run(() => openPanel(sample));
  assert.equal(await run(() => mix.textContent),'在控制中心查看');
  // Exercise the real read-only channel with an isolated control-centre fixture.
  await run(() => {
    window.settingsAPI={onAmbient:fn=>window.notifyMix=fn};
    window.ShoreRetention={soundscape:{getTracks:()=>({waves:true,rain:true,chime:false})}};
  });
  await evaluate(src('sys-tools.js'));
  const colors = new Set();
  for (const theme of themes) {
    await run(theme => {
      localStorage.setItem('omni-ui-theme',theme==='paper'?'paper':'qinglan');
      localStorage.setItem('omni-ui-qinglan-tone',theme==='low'?'low':'soft');
      localStorage.setItem('omni-ui-motion','off');
      const mode=theme==='paper'?{left:703000,playing:false,ghost:true}:theme==='low'?{end:Date.now()+1025000,hidden:true}:{};
      openPanel({...sample,...mode});
      return document.getElementById('face').decode();
    },theme);
    await capture('tray-'+theme,true);
    colors.add(await run(() => getComputedStyle(surface).backgroundColor));
    assert.equal(await run(() => mix.textContent),'海浪、微雨');
    await checkTrayMotion(run, '0.08s', theme !== 'low');
    assert.equal(await run(() => phase.textContent),{qinglan:'专注',paper:'已暂停',low:'专注中'}[theme]);
    assert.equal(await run(() => music.getAttribute('aria-pressed')),String(theme!=='paper'));
    assert.equal(await run(() => visibility.getAttribute('aria-checked')),String(theme!=='low'));
  }
  assert.equal(colors.size,3);
  await run(() => {
    notifyMix({waves:false,rain:false,chime:false});
    updatePanel({...sample,name:'临时的超长角色名用于检查布局',song:'曲目'.repeat(40),
      nextTask:{id:17,title:'这是一条很长的模拟待办'.repeat(9),overdue:true},hideKey:'Ctrl Alt Shift PageDown',water:108});
  });
  await setViewport(320,420);
  await capture('tray-narrow',true);
  assert.equal(await run(() => mix.textContent),'已关闭');
  await setViewport(374,558);
  await run(() => openPanel(sample));
  const active = () => run(() => document.activeElement.id||document.activeElement.dataset.op||document.activeElement.className);
  await key('ArrowDown');
  assert.equal(await active(),'name');
  assert.equal(await run(() => getComputedStyle(document.activeElement).outlineStyle),'solid');
  await key('ArrowRight');
  assert.equal(await active(),'prev');
  await key('ArrowDown');
  assert.equal(await run(() => document.activeElement.closest('nav')!==null),true);
  await key('ArrowUp');
  assert.equal(await active(),'prev');
  await run(() => duration.focus());
  await key('Enter');
  assert.deepEqual(await run(() => [document.querySelector('.tray-body').inert,document.activeElement.textContent]),[true,'25 分钟']);
  await key('ArrowDown'); await key('Enter');
  assert.equal(await active(),'duration');
  assert.equal(await run(() => document.querySelector('#time').textContent),'45:00');
  await key('Tab'); await key('Enter');
  await run(() => updatePanel({...sample,end:Date.now()+500000}));
  await key('Enter');
  await run(() => updatePanel({...sample,left:302000}));
  await key('Enter');
  assert.deepEqual(await run(() => commands),['start45','pause','resume']);
  await key('Tab'); await key('Enter');
  assert.equal(await active(),'cancel');
  await key('Enter');
  assert.equal(await active(),'end');
  await key('End'); await key('Enter');
  assert.equal(await active(),'cancel');
  await capture('tray-confirm',true);
  await key('Tab'); assert.equal(await active(),'warning');
  await key('Tab',8); assert.equal(await active(),'cancel');
  await key('Escape');
  assert.equal(await run(() => document.activeElement.dataset.menu),'quit');
  await key('Escape');
  assert.deepEqual(await run(() => commands),['start45','pause','resume','dismiss']);
  await run(() => {
    updatePanel({...sample,accounts:Array.from({length:24},(_,i)=>({...sample.accounts[0],name:'测试名称'.repeat(10),current:i===19}))});
    document.querySelector('[data-menu=accounts]').click();
  });
  await capture('tray-accounts',true);
  assert.equal(await run(() => document.querySelector('.choices').scrollTop>0),true);
  await key('Escape');
  await run(() => {finish.click();water.click();music.click();document.querySelector('[data-op=music-next]').click()});
  assert.deepEqual(await run(() => commands.slice(-4)),['haven-finish/17','haven-water','music','music-next']);
  assert.match(await run(() => tip.textContent),/7 杯水/);
  await run(() => {localStorage.setItem('omni-ui-motion','reduced');openPanel(sample);duration.click()});
  await checkTrayMotion(run, '0.12s');
  await key('Escape');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await run(() => {localStorage.setItem('omni-ui-motion','full');openPanel(sample);duration.click()});
  await checkTrayMotion(run, '0.12s');
}));

function mountTools() {
  const GB=1024**3, MB=1024**2, at=+new Date(2026,11,30,16,42,10);
  const drives=[['C:\\','系统',512,84.4],['D:\\','工作',1024,584.1],['E:\\','归档',2048,118.6]]
    .map(([root,label,total,free])=>({root,label,total:total*GB,free:free*GB,used:(total-free)*GB}));
  const history=[28,29,30].map((day,i)=>({date:'2026-12-'+day,values:Object.fromEntries(drives.map((d,j)=>{
    const delta=(2-i)*[.8,-2.5,0][j]*GB;
    return [d.root,{...d,free:d.free+delta,used:d.used-delta}];
  }))}));
  const disk={enabled:true,drives,history,scannedAt:at,comparedAt:at-86400000,
    top:drives.map(d=>({root:d.root,entries:[{path:d.root+'Workspace',bytes:18*GB,partial:true}]})),
    growth:[{path:'D:\\Workspace\\Render',bytes:18.4*GB,delta:2.1*GB},{path:'C:\\Apps\\LocalCache',bytes:3.8*GB,delta:465*MB}]};
  const resources={enabled:false,at,history:[at-300000,at],network:{available:true,since:at-300000,received:186.2*MB,sent:31.5*MB},
    total:143,foregroundExcluded:true,disk:{read:9.1*MB,write:768*1024},
    rows:['Studio Render Worker','Browser','Desktop Service','媒体索引服务','Terminal','Cloud Sync'].map((name,i)=>({
      name,pid:10824+i*62,cpu:42.8/(i+1),memory:[518,1140,680,340,261,122][i]*MB,read:(i+1)*MB,write:520*1024/(i+1)
    }))};
  const residue={scannedAt:at,installed:86,items:['Sample Studio','Demo Recorder'].map((name,i)=>({
    name,version:i?'2.4.0':'1.6.2',publisher:'Example',evidence:'先前有安装记录，本次已消失。完整产品名与应用数据目录一致。',
    paths:['C:\\Example\\Local\\'+name+(i?'\\Logs':'\\Cache')],count:14+i,bytes:(36.4+i)*MB,preview:['index.dat','cache\\data_0']
  }))};
  window.calls=[];
  window.settingsAPI={tools:async (scope,op,payload)=>{
    calls.push([scope,op,payload]);
    switch(op) {
      case 'disk-snapshot': return disk;
      case 'disk-set-enabled': return {error:'设置未保存，请重试。'};
      case 'residue-view': return {firstScan:true};
      case 'residue-scan': return structuredClone(residue);
      case 'residue-trash': return window.failMove?{error:'目录内容发生变化，请重新扫描后核对。'}:{moved:payload.paths};
      case 'resources-view': case 'resources-snapshot': return {...resources,at:payload.at||at};
      case 'app-network': return {rows:[{name:'Sample Studio',received:641*MB,sent:83*MB}]};
      default: throw Error('Unexpected fixture action: '+op);
    }
  }};
  window.confirm=text=>{window.promptText=text;return !!window.approve};
  window.stress=()=>{
    resources.rows[0].name='LongProcessNameWithoutSpaces'.repeat(4)+'<test>';
    disk.drives[0].label='很长的本地磁盘卷标'.repeat(3);
    disk.growth[0].path='D:\\Example\\'+'long-directory'.repeat(10);
    residue.items[0].paths[0]='C:\\Example\\'+'long-folder'.repeat(12)+'\\Cache';
    residue.items[0].preview=['dir\\'+'long-file'.repeat(15)+'.dat'];
  };
}

function toolsFixture() {
  // Use the actual settings shell dimensions and stylesheet order. No production
  // boot script, real process, installed software or personal task enters Edge.
  const html=src('settings.html');
  const shell=html.slice(html.indexOf('<aside class="rail">'),html.indexOf('</header>')+9);
  const tab=html.match(/<section class="tab" id="tab-tools"[\s\S]*?<\/section>/)[0];
  const css=[src('shore-tokens.css'),read('assets/shore/kinetics.css'),read('assets/shore/desktop.css'),
    ...['v38-spatial.css','shore-ui.css','shore-craft.css','coast-desktop.css','sys-tools.css','quick-panel.css','efficiency-tools.css'].map(src)];
  return {
    css:'*{box-sizing:border-box;margin:0;padding:0}[hidden]{display:none!important}'+css.join('\n'),
    html:'<div class="app" data-active="tools">'+shell+'<div class="content" id="pages">'+
      tab.replace('class="tab"','class="tab active"')+'</div></main></div>'
  };
}

test('Edge renders all system tools across three themes and widths and exercises guarded actions', {timeout:60000}, () => browser(async page => {
  const {run,evaluate,send,setViewport,key,paint,capture}=page;
  await run(({css,html})=>{
    document.documentElement.lang='zh-CN';
    document.documentElement.dataset.motion='off';
    document.head.append(Object.assign(document.createElement('style'),{textContent:css}));
    document.body.innerHTML=html;
    document.querySelector('#mainNav .active').classList.remove('active');
    document.querySelector('[data-tab="tools"]').classList.add('active');
    document.getElementById('crumbName').textContent='效率工具';
    document.getElementById('mainPetName').textContent='小潮';
  },toolsFixture());
  await run(mountTools);
  for (const file of ['sys-tools.js','efficiency-tools.js']) await evaluate(src(file));
  const enter=async (tool,theme='qinglan')=>{
    await run((tool,theme)=>{
      document.documentElement.dataset.theme=theme==='paper'?'paper':'qinglan';
      document.documentElement.dataset.tone=theme==='low'?'low':'soft';
      EfficiencyTools.enter(tool);
    },tool,theme);
    if (tool==='residue') await run(()=>document.getElementById('sysResidueScan').click());
    await run(()=>{const preview=document.querySelector('.sys-residue details');if(preview)preview.open=true});
  };
  const colors=new Set();
  for (const [width,height] of [[1440,900],[850,800],[1024,768]]) {
    await setViewport(width,height);
    for (const theme of themes) {
      for (const tool of ['disk','resources','residue']) {
        await enter(tool,theme);
        await capture('sys-'+tool+'-'+width+'-'+theme);
        const info=await run(()=>{
          const card=document.querySelector('.sys-drive,.sys-network,.sys-residue');
          return [getComputedStyle(card).backgroundColor,getComputedStyle(card).colorScheme,
            getComputedStyle(document.querySelector('.sys-btn')).transitionDuration];
        });
        colors.add(info[0]);
        assert.deepEqual(info.slice(1),[theme==='low'?'dark':'light','0s']);
      }
    }
  }
  assert.equal(colors.size,3);
  await setViewport(850,720);
  await run(()=>stress());
  for(const tool of ['disk','resources','residue']){
    await enter(tool);
    assert.deepEqual(await run(inspect,false),[],tool+' long names and paths');
  }
  await run(()=>document.querySelector('[data-residue]').click());
  assert.equal(await run(()=>calls.some(([,op])=>op==='residue-trash')),false);
  assert.match(await run(()=>document.querySelector('.sys-status').textContent),/已取消/);
  assert.match(await run(()=>promptText),/Sample Studio[\s\S]*\\Cache[\s\S]*14 项，36\.4 MB/);
  await run(()=>{window.failMove=true;window.approve=true;document.querySelector('[data-residue]').click()});
  assert.equal(await run(()=>document.querySelector('[data-residue]').disabled),true);
  assert.match(await run(()=>document.querySelector('.sys-status.is-error').textContent),/变化/);
  await run(()=>{window.failMove=false;document.querySelectorAll('[data-residue]')[1].click()});
  assert.deepEqual(await run(()=>calls.at(-1)),['system','residue-trash',{paths:['C:\\Example\\Local\\Demo Recorder\\Logs'],confirm:true}]);
  assert.deepEqual(await run(()=>[document.activeElement.id,document.querySelector('[data-residue]').disabled]),['sysResidueScan',true]);
  await enter('disk');
  await key('Tab'); await key('Tab');
  assert.deepEqual(await run(()=>[document.activeElement.id,getComputedStyle(document.activeElement).outlineStyle]),['sysDiskRefresh','solid']);
  await run(()=>sysDiskScan.click());
  assert.deepEqual(await run(()=>calls.at(-1)),['system','disk-snapshot',{scan:true}]);
  await run(()=>sysDiskEnabled.click());
  assert.equal(await run(()=>sysDiskEnabled.checked),true);
  await enter('resources');
  await run(()=>{sysSort.value='memory';sysSort.dispatchEvent(new Event('change'))});
  assert.equal(await run(()=>document.querySelector('.sys-process-list b span').textContent),'Browser');
  await run(()=>{sysTime.focus();sysTime.selectedIndex=1;sysTime.dispatchEvent(new Event('change'))});
  assert.deepEqual(await run(()=>[sysTime.selectedIndex,sysSort.value,document.activeElement.id]),[1,'memory','sysTime']);
  await run(()=>sysAppNetwork.click());
  assert.deepEqual(await run(()=>calls.at(-1)),['quick','app-network',{}]);
  assert.match(await run(()=>document.querySelector('.sys-app-net').textContent),/641 MB/);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await run(()=>{
    document.documentElement.dataset.motion='full';
    window.settingsAPI.tools=()=>new Promise(resolve=>{window.complete=resolve});
    sysResourceRefresh.click();
  });
  await paint();
  assert.deepEqual(await run(()=>[sysResourceRefresh.disabled,document.querySelector('.sys-body').getAttribute('aria-busy'),
    getComputedStyle(document.querySelector('.sys-status'),'::before').animationName,getComputedStyle(sysAppNetwork).transitionDuration]),
    [true,'true','none','0s']);
  await run(()=>{EfficiencyTools.leave();complete({error:'过期结果'})});
  assert.equal(await run(()=>document.getElementById('etSurface').childElementCount),0);
}));
