'use strict';

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const BILIBILI_HOSTS = new Set(['www.bilibili.com', 'bilibili.com', 'm.bilibili.com']);
const BILIBILI_SHORT_HOSTS = new Set(['b23.tv']);
const DOUYIN_HOSTS = new Set(['www.douyin.com', 'douyin.com', 'm.douyin.com', 'www.iesdouyin.com', 'iesdouyin.com']);
const DOUYIN_SHORT_HOSTS = new Set(['v.douyin.com']);

const COVER_HOST_SUFFIXES = Object.freeze([
  'hdslb.com',
  'bilivideo.com',
  'douyinpic.com',
  'byteimg.com',
  'snssdk.com',
  'bytedance.com',
  'pstatp.com',
  'douyincdn.com',
  'amemv.com',
]);

const URL_RE = /https?:\/\/[^\s<>"'`\u3000-\u303f\uff00-\uffef]+/i;
const TRAILING_PUNCT_RE = /[),.;!?'"}\]>，。！？、）】》；：“”‘’]+$/;
const BARE_BV_RE = /(?:^|[^0-9A-Za-z])(BV[0-9A-Za-z]{10})(?:$|[^0-9A-Za-z])/;
const BILI_VIDEO_ID_RE = /^\/video\/(BV[0-9A-Za-z]{10}|av\d+)/i;
const DOUYIN_NOTE_RE = /^\/(?:share\/)?note\/(\d+)/i;
const DOUYIN_VIDEO_RE = /^\/(?:share\/)?video\/(\d+)/i;

function hostMatchesSuffix(hostname, suffix) {
  const h = String(hostname || '').toLowerCase();
  const s = String(suffix || '').toLowerCase();
  return h === s || h.endsWith('.' + s);
}

function parsePositiveInt(val) {
  if (val === null || val === undefined || val === '') return null;
  if (!/^\d+$/.test(String(val))) return null;
  const n = Number(val);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

function normalizeCandidateUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, code: 'NO_URL', message: '未识别到有效链接，请粘贴 B站 或 抖音 视频链接。' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, code: 'UNSUPPORTED_SITE', message: '当前仅支持 B站 和 抖音 的 HTTP/HTTPS 视频链接。' };
  }

  const host = parsed.hostname.toLowerCase();

  if (BILIBILI_SHORT_HOSTS.has(host)) {
    const clean = `https://b23.tv${parsed.pathname}`;
    return { ok: true, site: 'bilibili', url: clean, originalUrl: rawUrl, isShort: true, page: null };
  }

  if (BILIBILI_HOSTS.has(host)) {
    const m = BILI_VIDEO_ID_RE.exec(parsed.pathname);
    if (!m) {
      return {
        ok: false,
        code: 'UNSUPPORTED_SITE',
        message: '暂仅支持 B站 常规视频链接（BV/av 号或 b23.tv 短链），不支持番剧/直播/专栏页面。',
      };
    }
    const vid = m[1].startsWith('av') || m[1].startsWith('AV') ? 'av' + m[1].slice(2) : m[1];
    const page = parsePositiveInt(parsed.searchParams.get('p'));
    const clean = `https://www.bilibili.com/video/${vid}${page ? `?p=${page}` : ''}`;
    return { ok: true, site: 'bilibili', url: clean, originalUrl: rawUrl, isShort: false, page };
  }

  if (DOUYIN_SHORT_HOSTS.has(host)) {
    const clean = `https://v.douyin.com${parsed.pathname}`;
    return { ok: true, site: 'douyin', url: clean, originalUrl: rawUrl, isShort: true, page: null };
  }

  if (DOUYIN_HOSTS.has(host)) {
    if (DOUYIN_NOTE_RE.test(parsed.pathname)) {
      return {
        ok: false,
        code: 'UNSUPPORTED_NOTE',
        message: '暂不支持抖音图文笔记，当前仅支持视频下载。',
      };
    }
    const vm = DOUYIN_VIDEO_RE.exec(parsed.pathname);
    if (vm) {
      return {
        ok: true,
        site: 'douyin',
        url: `https://www.douyin.com/video/${vm[1]}`,
        originalUrl: rawUrl,
        isShort: false,
        page: null,
      };
    }
    const modalId = parsed.searchParams.get('modal_id');
    if (modalId && /^\d+$/.test(modalId)) {
      return {
        ok: true,
        site: 'douyin',
        url: `https://www.douyin.com/video/${modalId}`,
        originalUrl: rawUrl,
        isShort: false,
        page: null,
      };
    }
    return {
      ok: false,
      code: 'UNSUPPORTED_SITE',
      message: '未识别到抖音单条视频链接，请复制具体视频的分享链接。',
    };
  }

  return {
    ok: false,
    code: 'UNSUPPORTED_SITE',
    message: '当前仅支持 B站 和 抖音 视频链接，暂不支持该网站。',
  };
}

function extractVideoLink(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) {
    return { ok: false, code: 'EMPTY', message: '请先粘贴 B站 或 抖音 视频链接。' };
  }

  const urlMatch = URL_RE.exec(text);
  if (urlMatch) {
    const candidate = urlMatch[0].replace(TRAILING_PUNCT_RE, '');
    return normalizeCandidateUrl(candidate);
  }

  const bvMatch = BARE_BV_RE.exec(text);
  if (bvMatch) {
    const clean = `https://www.bilibili.com/video/${bvMatch[1]}`;
    return { ok: true, site: 'bilibili', url: clean, originalUrl: bvMatch[1], isShort: false, page: null };
  }

  return { ok: false, code: 'NO_URL', message: '未找到可解析的链接或 BV 号，请粘贴 B站 / 抖音 分享链接或口令。' };
}

async function resolveVideoLink(rawInput, options = {}) {
  const initial = extractVideoLink(rawInput);
  if (!initial.ok || !initial.isShort) return initial;

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') return initial;

  const maxHops = Number.isInteger(options.maxHops) && options.maxHops > 0 ? options.maxHops : 5;
  const timeoutMs = Number.isInteger(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 10000;

  let current = initial.url;
  const visited = new Set([current]);

  for (let hop = 0; hop < maxHops; hop++) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    let res;
    try {
      res = await fetchImpl(current, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': DESKTOP_UA },
        signal: ctrl?.signal,
      });
    } catch {
      // Short-link expansion failed (e.g., proxy/offline); return error rather than bypassing validation
      return {
        ok: false,
        code: 'REDIRECT_FAILED',
        message: '短链接展开失败，请检查网络连接或直接粘贴展开后的完整链接。',
      };
    } finally {
      if (timer) clearTimeout(timer);
    }

    const status = Number(res?.status) || 0;
    if (REDIRECT_STATUSES.has(status)) {
      const loc = res?.headers?.get?.('location') || '';
      if (!loc) break;
      let nextUrl;
      try {
        nextUrl = new URL(loc, current).toString();
      } catch {
        return { ok: false, code: 'REDIRECT_FAILED', message: '短链接跳转地址无效。' };
      }
      if (!nextUrl.startsWith('http://') && !nextUrl.startsWith('https://')) {
        return { ok: false, code: 'UNSUPPORTED_SITE', message: '当前仅支持 B站 和 抖音 视频链接，暂不支持该跳转目标。' };
      }
      if (visited.has(nextUrl)) {
        return { ok: false, code: 'REDIRECT_FAILED', message: '短链接出现循环跳转，无法解析。' };
      }
      visited.add(nextUrl);
      current = nextUrl;
      const checked = normalizeCandidateUrl(current);
      if (checked.ok && !checked.isShort) {
        return { ...checked, originalUrl: initial.originalUrl };
      }
      if (!checked.ok) {
        return checked;
      }
      continue;
    }

    break;
  }

  const finalCheck = normalizeCandidateUrl(current);
  if (!finalCheck.ok) return finalCheck;
  if (finalCheck.isShort) {
    return {
      ok: false,
      code: 'REDIRECT_FAILED',
      message: '短链接跳转次数过多或未能定位到具体视频页，请直接复制视频页链接。',
    };
  }
  return { ...finalCheck, originalUrl: initial.originalUrl };
}

function isAllowedCoverUrl(rawUrl) {
  const text = String(rawUrl || '').trim();
  if (!text) return false;
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  return COVER_HOST_SUFFIXES.some((suffix) => hostMatchesSuffix(parsed.hostname, suffix));
}

module.exports = {
  extractVideoLink,
  resolveVideoLink,
  isAllowedCoverUrl,
  COVER_HOST_SUFFIXES,
};
