import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { extractVideoLink } from '../apps/desktop/src/video-links.cjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'apps/desktop/src');
const source = name => fs.readFileSync(path.join(SRC, name), 'utf8');

test('account and video surfaces use shell materials, tabular figures and visible keyboard rings in all three themes', () => {
  for (const [name, id, prefix] of [['account-view','accounts','ac'], ['video-view','videos','vd']]) {
    const css = source(name + '.css');
    const scope = '#tab-' + id;
    assert.match(css, new RegExp(scope + '\\s*\\{[^}]*--' + prefix + '-panel:\\s*var\\(--tide-panel'));
    assert.match(css, new RegExp('\\[data-theme=paper\\] ' + scope + '\\s*\\{[^}]*--' + prefix + '-solid:'));
    assert.match(css, new RegExp('\\[data-tone=low\\][^{]*' + scope + '\\s*\\{[^}]*color-scheme:\\s*dark'));
    assert.match(css, new RegExp(scope + ' \\*\\s*\\{[^}]*font-variant-numeric:\\s*tabular-nums'));
    assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid/);
    assert.match(css, /prefers-reduced-motion:\s*reduce\)[^{]*\{[^}]*animation:\s*none/);
    assert.match(css, /html:is\(\[data-motion=off\][^{]*\{[^}]*transition:\s*none/);
    assert.doesNotMatch(css, /(?:linear|radial)-gradient\(/);
    assert.doesNotMatch(css, /(?:prefers-reduced-motion|data-motion=off)[^}]*transform:\s*none/,
      'motion preferences must not reset the meter fill');
  }
});

test('account header keeps the Token dialog hook, keyboard entry and local account bridge', () => {
  const js = source('account-view.js'), css = source('account-view.css');
  new Function(js);
  assert.match(source('settings.html'), /class="ac-title">\s*<h2>[^<]*<\/h2><span id="ac-summary">/);
  assert.match(js, /tokens\.setAttribute\('data-token-usage',''\)/);
  assert.match(js, /tokens\.setAttribute\('aria-haspopup','dialog'\)/);
  assert.match(js, /\$\('summary'\)\.after\(tokens\)/);
  assert.match(css, /#tab-accounts \.ac-title:has\(> button\[data-token-usage\]\)\s*\{[^}]*flex-wrap:\s*nowrap/);
  assert.match(css, /#ac-summary\s*\{[^}]*min-width:\s*0;[^}]*text-overflow:\s*ellipsis/);
  assert.match(js, /await api\.accounts\(op,payload\)/);
  assert.match(js, /api\.onAccountChange\(/);
  assert.match(js, /setAttribute\('role','meter'\)/);
  assert.doesNotMatch(js, /(?:\.innerHTML|\.outerHTML|insertAdjacentHTML)\b/);
});

test('video enqueue keeps single-link IPC payloads and blocks only matching live downloads and in-flight clicks', async () => {
  const js = source('video-view.js');
  const entry = {
    episode:2, quality:'hd',
    item:{ site:'bilibili', title:'示例视频', url:'https://example.invalid/demo',
      episodes:[{index:1, title:'第一节'}, {index:2, title:'第二节', url:'https://example.invalid/demo?p=2'}],
      qualities:[{id:'hd', label:'高清', mode:'video', formatSelector:'v+a', needsFfmpeg:true}, {id:'audio', mode:'audio'}] },
  };
  const snap = {prefs:{saveDir:'demo'}, tasks:[]};
  const calls = [], timers = [], submissions = new Map();
  let resolve;
  const start = js.indexOf('  function downloadOptions('), end = js.indexOf('  async function queueAction(');
  const working = js.match(/const working = task => [^;]+;/)[0];
  const helpers = runInNewContext(working + js.slice(start, end) + '\n({doStartDownload, downloadOptions, downloadState, downloadKey})', {
    snap, submissions, current:() => entry, $:() => ({querySelector:() => null}),
    call:(op, payload) => new Promise(done => { calls.push([op, {...payload}]); resolve = done; }),
    renderSwitcher() {}, showNotice() {}, renderPreview() {}, setTimeout:fn => timers.push(fn),
  });
  const { doStartDownload, downloadOptions, downloadState, downloadKey } = helpers;
  const status = target => {
    const option = downloadOptions(target);
    return downloadState(option, downloadKey(option));
  };
  const first = doStartDownload();
  await doStartDownload();
  assert.equal(status(entry), 'adding');
  assert.deepEqual(calls, [['download', {
    url:'https://example.invalid/demo?p=2', site:'bilibili', title:'示例视频',
    qualityId:'hd', qualityLabel:'高清', formatSelector:'v+a', mode:'video', needsFfmpeg:true,
    episodeIndex:2, episodeTitle:'第二节',
  }]]);
  resolve({ok:false, error:'模拟失败'});
  await first;
  assert.equal(entry.enqueueError.error, '模拟失败');
  assert.equal(status(entry), 'ready');
  const retry = doStartDownload();
  resolve({ok:true, taskId:'test'});
  await retry;
  await doStartDownload();
  assert.equal(calls.length, 2);
  assert.equal(status(entry), 'queued');
  assert.equal(status({...entry, episode:1}), 'ready');
  assert.equal(status({...entry, quality:'audio'}), 'ready');
  snap.tasks.push({...calls[1][1], status:'downloading', saveDir:'demo'});
  for (const expire of timers) expire();
  assert.equal(status(entry), 'queued');
  snap.prefs.saveDir = 'alternate';
  assert.equal(status(entry), 'ready');
  snap.prefs.saveDir = 'demo';
  snap.tasks[0].status = 'canceled';
  assert.equal(status(entry), 'ready');
});

test('video-view.js enforces zero innerHTML and parses as valid JS', () => {
  const jsPath = path.join(SRC, 'video-view.js');
  assert.ok(fs.existsSync(jsPath), 'video-view.js must exist');
  const js = fs.readFileSync(jsPath, 'utf8');
  assert.equal(/\.\s*(?:innerHTML|outerHTML)\b|insertAdjacentHTML\b/.test(js), false, 'video-view.js must never use innerHTML/outerHTML/insertAdjacentHTML');
  new Function(js);
});

test('settings.html restricts scripts and images to local sources and mounts video tools under More', () => {
  const html = fs.readFileSync(path.join(SRC, 'settings.html'), 'utf8');
  const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1];
  assert.ok(policy, 'missing desktop CSP');
  const directives = policy.split(';').map(line => line.trim().split(/\s+/));
  const sources = name => directives.find(([key]) => key === name)?.slice(1);
  assert.deepEqual(sources('default-src'), ["'none'"]);
  assert.deepEqual(sources('script-src'), ["'self'"]);
  assert.deepEqual(sources('img-src'), ["'self'", 'data:', 'blob:']);
  const more = /<div id="shoreMorePanel"[^>]*>([\s\S]*?)<\/div>/.exec(html)?.[1];
  assert.match(more, /<button data-extra="videos"[^>]*>.*视频下载.*<kbd>7<\/kbd>/);
  assert.ok(html.includes('id="tab-videos"'), 'pages must include #tab-videos');
  assert.ok(html.includes('./video-view.js'), 'settings.html must load video-view.js');
  assert.ok(html.includes('./video-view.css'), 'settings.html must load video-view.css');
});

test('settings.js registers videos at index 7 in ROUTE_ORDER and ROUTE_META', () => {
  const js = fs.readFileSync(path.join(SRC, 'settings.js'), 'utf8');
  const m = /const ROUTE_ORDER = \[([^\]]+)\];/.exec(js);
  assert.ok(m, 'ROUTE_ORDER must exist');
  const items = m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, ''));
  assert.equal(items[7], 'videos', 'videos must be at index 7 for digit-7 shortcut');
  assert.ok(js.includes("videos: ['07'"), 'ROUTE_META must define videos 07');
  assert.match(js, /#shoreMorePanel \[data-extra\].*openPage\(b\.dataset\.extra\)/);
  assert.match(js, /if \(\/\^\[0-9\]\$\/\.test\(e\.key\)\) \{\s*const targetTab = ROUTE_ORDER\[Number\(e\.key\)\];\s*if \(targetTab\) \{\s*e\.preventDefault\(\);\s*openPage\(targetTab\)/);
});

test('pasted shares yield independent, ordered inputs compatible with the single-video IPC', () => {
  const js = fs.readFileSync(path.join(SRC, 'video-view.js'), 'utf8');
  const split = runInNewContext('(' + js.match(/function linksFrom\(text\) \{[\s\S]*?\n  \}/)[0] + ')', { URL });
  const raw = [
    '【开场】BV1GJ411x7h7，https://b23.tv/abc123！',
    'https://www.bilibili.com/video/BV1xx411c7mD?p=3&src=share',
    '复制打开抖音 https://v.douyin.com/iRNBho6/ 04/12',
    'https://www.douyin.com/jingxuan?modal_id=7345678901234567890',
    'BV1GJ411x7h7 https://b23.tv/abc123',
  ].join('\n');
  const entries = Array.from(split(raw));
  assert.deepEqual(entries.map(entry => entry.site), ['bilibili','bilibili','bilibili','douyin','douyin']);
  const parsed = entries.map(entry => extractVideoLink(entry.raw));
  assert.ok(parsed.every((result, i) => result.ok && result.site === entries[i].site));
  assert.equal(parsed[2].page, 3);
  assert.equal(split('https://b23.tv.example.org/test')[0].site, '');
  assert.equal(split('没有链接').length, 0);
});

test('assets/desktop/atlas.js Ctrl+K NAV_PAGES includes 07 videos entry', () => {
  const atlas = fs.readFileSync(path.join(ROOT, 'assets/desktop/atlas.js'), 'utf8');
  assert.ok(atlas.includes('{"id":"videos","num":"07","name":"视频下载","en":"VIDEOS"'), 'atlas.js NAV_PAGES must include 07 videos');
});

test('Finding #5: video-view.js memoizes preview, reconciles queue rows in place, preserves focused proxy input, and keeps parsedItem on enqueue error', () => {
  const js = fs.readFileSync(path.join(SRC, 'video-view.js'), 'utf8');
  assert.ok(js.includes('lastPreviewKey'), 'renderPreview must memoize render key so progress ticks do not rebuild selects');
  assert.ok(js.includes('data-task-id') || js.includes('dataset.taskId'), 'renderQueue must reconcile rows in place by taskId');
  assert.ok(js.includes('document.activeElement'), 'renderSettingsDialog must not overwrite #vd-set-proxy while focused');
  assert.equal(/if\s*\(res\.action\)\s*\{\s*parseError\s*=\s*res/.test(js), false, 'doStartDownload error must not overwrite parseError and destroy parsedItem');
});

