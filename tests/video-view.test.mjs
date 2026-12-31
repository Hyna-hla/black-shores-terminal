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

