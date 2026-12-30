import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

test('settings.html preserves CSP and mounts 08 videos nav, tab, script, and stylesheet', () => {
  const html = fs.readFileSync(path.join(SRC, 'settings.html'), 'utf8');
  assert.ok(html.includes("img-src 'self' data:;"), 'CSP must remain strict');
  assert.ok(html.includes('data-tab="videos"'), 'left rail must include data-tab="videos"');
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
  assert.ok(js.includes("e.key <= '7'"), 'settings.js digit shortcut must allow key 7');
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

