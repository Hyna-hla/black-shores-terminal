import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOD_PATH = path.resolve(__dirname, '../apps/desktop/src/video-links.cjs');

test('extractVideoLink parses Bilibili standard, mobile, av, bare BV, and share text', () => {
  const { extractVideoLink } = require(MOD_PATH);

  const std = extractVideoLink('https://www.bilibili.com/video/BV1xx411c7mD/?p=3&spm_id_from=333.999.0.0&vd_source=abc');
  assert.equal(std.ok, true);
  assert.equal(std.site, 'bilibili');
  assert.equal(std.url, 'https://www.bilibili.com/video/BV1xx411c7mD?p=3');
  assert.equal(std.page, 3);
  assert.equal(std.isShort, false);

  const mobile = extractVideoLink('【分享】https://m.bilibili.com/video/av170001?p=0&share_source=copy');
  assert.equal(mobile.ok, true);
  assert.equal(mobile.site, 'bilibili');
  assert.equal(mobile.url, 'https://www.bilibili.com/video/av170001');
  assert.equal(mobile.page, null);

  const bareBv = extractVideoLink('看看这个视频 BV1GJ411x7h7 很好看');
  assert.equal(bareBv.ok, true);
  assert.equal(bareBv.site, 'bilibili');
  assert.equal(bareBv.url, 'https://www.bilibili.com/video/BV1GJ411x7h7');
  assert.equal(bareBv.isShort, false);

  const shortLink = extractVideoLink('【超绝二创】 https://b23.tv/abc123XYZ，快来看看！');
  assert.equal(shortLink.ok, true);
  assert.equal(shortLink.site, 'bilibili');
  assert.equal(shortLink.url, 'https://b23.tv/abc123XYZ');
  assert.equal(shortLink.isShort, true);
});

test('extractVideoLink parses Douyin share copy, video URL, iesdouyin, and modal_id', () => {
  const { extractVideoLink } = require(MOD_PATH);

  const share = extractVideoLink('3.58 复制打开抖音，看看【测试作品】 https://v.douyin.com/iRNBho6/ 04/12');
  assert.equal(share.ok, true);
  assert.equal(share.site, 'douyin');
  assert.equal(share.url, 'https://v.douyin.com/iRNBho6/');
  assert.equal(share.isShort, true);

  const vid = extractVideoLink('https://www.douyin.com/video/7345678901234567890?previous_page=main');
  assert.equal(vid.ok, true);
  assert.equal(vid.site, 'douyin');
  assert.equal(vid.url, 'https://www.douyin.com/video/7345678901234567890');
  assert.equal(vid.isShort, false);

  const ies = extractVideoLink('https://www.iesdouyin.com/share/video/7345678901234567890/?region=CN');
  assert.equal(ies.ok, true);
  assert.equal(ies.site, 'douyin');
  assert.equal(ies.url, 'https://www.douyin.com/video/7345678901234567890');

  const modal = extractVideoLink('https://www.douyin.com/jingxuan?modal_id=7345678901234567890&foo=1');
  assert.equal(modal.ok, true);
  assert.equal(modal.site, 'douyin');
  assert.equal(modal.url, 'https://www.douyin.com/video/7345678901234567890');
});

test('extractVideoLink rejects Douyin notes, unsupported sites, empty, and non-URL input', () => {
  const { extractVideoLink } = require(MOD_PATH);

  const note = extractVideoLink('https://www.douyin.com/note/7345678901234567890');
  assert.equal(note.ok, false);
  assert.equal(note.code, 'UNSUPPORTED_NOTE');
  assert.match(note.message, /图文笔记/);

  for (const bad of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://music.163.com/#/song?id=12345',
    'https://y.qq.com/n/ryqq/songDetail/001',
    'https://bilibili.com.evil.com/video/BV1xx411c7mD',
  ]) {
    const res = extractVideoLink(bad);
    assert.equal(res.ok, false, `expected unsupported for ${bad}`);
    assert.equal(res.code, 'UNSUPPORTED_SITE');
    assert.match(res.message, /仅支持 B站 和 抖音/);
  }

  assert.equal(extractVideoLink('   ').code, 'EMPTY');
  assert.equal(extractVideoLink('这是一段没有网址的话').code, 'NO_URL');
});

test('resolveVideoLink expands short links safely and blocks note/off-site redirects and loops', async () => {
  const { resolveVideoLink } = require(MOD_PATH);

  const fakeFetch = (map) => async (url) => {
    const loc = map[url];
    if (loc) {
      return { status: 302, headers: { get: (k) => (k.toLowerCase() === 'location' ? loc : null) } };
    }
    return { status: 200, headers: { get: () => null } };
  };

  const toNote = await resolveVideoLink('https://v.douyin.com/note1/', {
    fetchImpl: fakeFetch({ 'https://v.douyin.com/note1/': 'https://www.douyin.com/note/9876543210' }),
  });
  assert.equal(toNote.ok, false);
  assert.equal(toNote.code, 'UNSUPPORTED_NOTE');

  const toEvil = await resolveVideoLink('https://b23.tv/evil', {
    fetchImpl: fakeFetch({ 'https://b23.tv/evil': 'https://example.com/phish' }),
  });
  assert.equal(toEvil.ok, false);
  assert.equal(toEvil.code, 'UNSUPPORTED_SITE');

  const loop = await resolveVideoLink('https://b23.tv/a', {
    fetchImpl: fakeFetch({ 'https://b23.tv/a': 'https://b23.tv/b', 'https://b23.tv/b': 'https://b23.tv/a' }),
    maxHops: 3,
  });
  assert.equal(loop.ok, false);
  assert.equal(loop.code, 'REDIRECT_FAILED');

  const okBili = await resolveVideoLink('【测试】 https://b23.tv/good', {
    fetchImpl: fakeFetch({
      'https://b23.tv/good': 'https://www.bilibili.com/video/BV1xx411c7mD?p=2&share_source=copy',
    }),
  });
  assert.equal(okBili.ok, true);
  assert.equal(okBili.site, 'bilibili');
  assert.equal(okBili.url, 'https://www.bilibili.com/video/BV1xx411c7mD?p=2');
  assert.equal(okBili.page, 2);
});

test('isAllowedCoverUrl enforces https and strict Bilibili/Douyin CDN hostnames', () => {
  const { isAllowedCoverUrl } = require(MOD_PATH);

  assert.equal(isAllowedCoverUrl('https://i0.hdslb.com/bfs/archive/abc.jpg'), true);
  assert.equal(isAllowedCoverUrl('https://p3-pc-sign.douyinpic.com/tos-cn/a.jpeg'), true);
  assert.equal(isAllowedCoverUrl('https://p9-dy.byteimg.com/img/foo.webp'), true);

  assert.equal(isAllowedCoverUrl('http://i0.hdslb.com/bfs/archive/abc.jpg'), false);
  assert.equal(isAllowedCoverUrl('https://hdslb.com.evil.com/x.jpg'), false);
  assert.equal(isAllowedCoverUrl('https://evil.example.com/x.jpg'), false);
  assert.equal(isAllowedCoverUrl('file:///C:/Windows/win.ini'), false);
  assert.equal(isAllowedCoverUrl(''), false);
});
