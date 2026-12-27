/* Auto-generated from packages/community-core/src/*.mjs by tools/lib/bundle-community-core.mjs */
(function (root) {
  'use strict';

  // --- src/types.mjs ---
  const RUN_STATUS = Object.freeze({
    SUCCESS: 'SUCCESS',
    ALREADY_DONE: 'ALREADY_DONE',
    NEEDS_LOGIN: 'NEEDS_LOGIN',
    NEEDS_HUMAN_VERIFICATION: 'NEEDS_HUMAN_VERIFICATION',
    DEGRADED_WEBVIEW: 'DEGRADED_WEBVIEW',
    FAILED: 'FAILED',
  });
  
  const CHANNELS = Object.freeze(['official', 'bilibili', 'global']);
  
  // Never surface response text, headers, URLs or user data in login diagnostics.
  function loginFailure(stage, res, payload) {
    const http = Number(res?.status);
    const code = String(payload?.retcode ?? payload?.code ?? payload?.status ?? '');
    const label = {
      local: '未读到可用的登录信息',
      forumOnly: '只有社区授权，缺少游戏签到授权',
      noForumAuth: '社区任务未授权',
      authorize: '官网授权未通过',
      roles: '角色查询未通过登录验证',
      game: '游戏签到未通过登录验证',
      forum: '社区任务未通过登录验证',
    }[stage];
    const codes = [];
    if (Number.isInteger(http) && http >= 400 && http <= 599) codes.push(`HTTP ${http}`);
    if (/^-?\d{1,6}$/.test(code) && Number(code) !== 0 && Number(code) !== http) codes.push(`返回码 ${code}`);
    return {
      status: RUN_STATUS.NEEDS_LOGIN,
      stage,
      authHint: label + (codes.length ? `（${codes.join('，')}）` : ''),
    };
  }
  
  const ADAPTER_MODES = Object.freeze({
    API_WITH_WEBVIEW_FALLBACK: 'api-with-webview-fallback',
    WEBVIEW_ONLY: 'webview-only',
  });
  
  function pad2(n) {
    return String(n).padStart(2, '0');
  }
  
  function formatLocalDate(dateOrMs = Date.now()) {
    const date = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
    if (Number.isNaN(date.getTime())) {
      throw new TypeError(`Invalid date input for formatLocalDate: ${String(dateOrMs)}`);
    }
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  // --- src/crypto-pure.mjs ---
  // Pure-JS zero-dependency UTF-8, MD5 (RFC 1321), SHA-256 (FIPS 180-4) and HMAC-SHA256 (RFC 2104).
  // Browser/WebView/Node compatible without touching `node:crypto` or platform globals.
  
  function cryptoPureUtf8Bytes(input) {
    const str = String(input ?? '');
    const out = [];
    for (let i = 0; i < str.length; i += 1) {
      let code = str.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
        const low = str.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = ((code - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
          i += 1;
        }
      }
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code < 0x10000) {
        out.push(
          0xe0 | (code >> 12),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f),
        );
      } else {
        out.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f),
        );
      }
    }
    return out;
  }
  
  function cryptoPureBytesToHex(bytes) {
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) {
      const b = bytes[i] & 0xff;
      hex += (b < 16 ? '0' : '') + b.toString(16);
    }
    return hex;
  }
  
  const CRYPTO_PURE_MD5_S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  
  const CRYPTO_PURE_MD5_K = Array.from({ length: 64 }, (_, i) =>
    Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0,
  );
  
  function md5Hex(input) {
    const msg = cryptoPureUtf8Bytes(input);
    const bitLen = msg.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) {
      msg.push(0);
    }
    const lowBits = bitLen >>> 0;
    const highBits = Math.floor(bitLen / 0x100000000) >>> 0;
    for (let i = 0; i < 4; i += 1) msg.push((lowBits >>> (i * 8)) & 0xff);
    for (let i = 0; i < 4; i += 1) msg.push((highBits >>> (i * 8)) & 0xff);
  
    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;
  
    const M = new Uint32Array(16);
    for (let offset = 0; offset < msg.length; offset += 64) {
      for (let j = 0; j < 16; j += 1) {
        const idx = offset + j * 4;
        M[j] =
          (msg[idx] |
            (msg[idx + 1] << 8) |
            (msg[idx + 2] << 16) |
            (msg[idx + 3] << 24)) >>>
          0;
      }
  
      let A = a0;
      let B = b0;
      let C = c0;
      let D = d0;
  
      for (let i = 0; i < 64; i += 1) {
        let F;
        let g;
        if (i < 16) {
          F = (B & C) | (~B & D);
          g = i;
        } else if (i < 32) {
          F = (D & B) | (~D & C);
          g = (5 * i + 1) % 16;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) % 16;
        } else {
          F = C ^ (B | ~D);
          g = (7 * i) % 16;
        }
        const sum = (F + A + CRYPTO_PURE_MD5_K[i] + M[g]) >>> 0;
        const rot = ((sum << CRYPTO_PURE_MD5_S[i]) | (sum >>> (32 - CRYPTO_PURE_MD5_S[i]))) >>> 0;
        A = D;
        D = C;
        C = B;
        B = (B + rot) >>> 0;
      }
  
      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }
  
    const out = [];
    for (const word of [a0, b0, c0, d0]) {
      out.push(word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff, (word >>> 24) & 0xff);
    }
    return cryptoPureBytesToHex(out);
  }
  
  const CRYPTO_PURE_SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  
  function cryptoPureSha256Bytes(bytesInput) {
    const msg = Array.from(bytesInput, (b) => b & 0xff);
    const bitLen = msg.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) {
      msg.push(0);
    }
    const highBits = Math.floor(bitLen / 0x100000000) >>> 0;
    const lowBits = bitLen >>> 0;
    msg.push(
      (highBits >>> 24) & 0xff,
      (highBits >>> 16) & 0xff,
      (highBits >>> 8) & 0xff,
      highBits & 0xff,
      (lowBits >>> 24) & 0xff,
      (lowBits >>> 16) & 0xff,
      (lowBits >>> 8) & 0xff,
      lowBits & 0xff,
    );
  
    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;
  
    const w = new Uint32Array(64);
    const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
  
    for (let offset = 0; offset < msg.length; offset += 64) {
      for (let i = 0; i < 16; i += 1) {
        const idx = offset + i * 4;
        w[i] =
          ((msg[idx] << 24) |
            (msg[idx + 1] << 16) |
            (msg[idx + 2] << 8) |
            msg[idx + 3]) >>>
          0;
      }
      for (let i = 16; i < 64; i += 1) {
        const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
        const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
  
      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;
      let e = h4;
      let f = h5;
      let g = h6;
      let h = h7;
  
      for (let i = 0; i < 64; i += 1) {
        const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        const ch = ((e & f) ^ (~e & g)) >>> 0;
        const temp1 = (h + S1 + ch + CRYPTO_PURE_SHA256_K[i] + w[i]) >>> 0;
        const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        const temp2 = (S0 + maj) >>> 0;
  
        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }
  
      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }
  
    const out = [];
    for (const word of [h0, h1, h2, h3, h4, h5, h6, h7]) {
      out.push((word >>> 24) & 0xff, (word >>> 16) & 0xff, (word >>> 8) & 0xff, word & 0xff);
    }
    return out;
  }
  
  function sha256Hex(input) {
    return cryptoPureBytesToHex(cryptoPureSha256Bytes(cryptoPureUtf8Bytes(input)));
  }
  
  function hmacSha256Hex(key, message) {
    let keyBytes = cryptoPureUtf8Bytes(key);
    if (keyBytes.length > 64) {
      keyBytes = cryptoPureSha256Bytes(keyBytes);
    }
    const padded = new Array(64).fill(0);
    for (let i = 0; i < keyBytes.length; i += 1) {
      padded[i] = keyBytes[i];
    }
    const oKeyPad = padded.map((b) => b ^ 0x5c);
    const iKeyPad = padded.map((b) => b ^ 0x36);
    const innerHash = cryptoPureSha256Bytes(iKeyPad.concat(cryptoPureUtf8Bytes(message)));
    return cryptoPureBytesToHex(cryptoPureSha256Bytes(oKeyPad.concat(innerHash)));
  }

  // --- src/security.mjs ---
  const SECRET_KEY_PATTERN =
    /^(cookie|cookies|cookies_?by_?host|cookie_?header|cookie_?token|cookie_?token_?v2|set-?cookie|stoken|stoken_?v2|ltoken|ltoken_?v2|ltuid_?token|login_?ticket|hg_?token|oauth_?token|captured_?tokens|local_?storage|sk_?oauth_?cred_?key|sk_?token_?cache_?key|hg_?info_?key|account_?token|kuro_?token|nte_?token|tjd_?token|tjd_?secret|laohu_?token|raw_?token|b-?at|token|auth_?token|access_?token|refresh_?token|cred|cred_?token|sign_?token|secret|password|passwd|api_?key|authorization|vault)$/i;
  
  class HostNotAllowedError extends Error {
    constructor(message, { url = null, adapterId = null } = {}) {
      super(message);
      this.name = 'HostNotAllowedError';
      this.code = 'HOST_NOT_ALLOWED';
      this.url = url;
      this.adapterId = adapterId;
    }
  }
  
  function assertAllowedHost(adapter, rawUrl) {
    const adapterId = adapter?.id ?? null;
    const allowedHosts = Array.isArray(adapter?.allowedHosts)
      ? adapter.allowedHosts.map((host) => String(host).toLowerCase())
      : [];
  
    let parsed;
    try {
      parsed = new URL(String(rawUrl));
    } catch {
      throw new HostNotAllowedError(
        `Invalid URL for adapter "${adapterId ?? 'unknown'}": ${String(rawUrl)}`,
        { url: rawUrl, adapterId },
      );
    }
  
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
      throw new HostNotAllowedError(
        `Only standard HTTPS origins are allowed for adapter "${adapterId ?? 'unknown'}"`,
        { url: parsed.href, adapterId },
      );
    }
  
    const host = parsed.hostname.toLowerCase();
    if (!allowedHosts.includes(host)) {
      throw new HostNotAllowedError(
        `Host "${host}" is not allowed for adapter "${adapterId ?? 'unknown'}"`,
        { url: parsed.href, adapterId },
      );
    }
  
    return parsed.href;
  }
  
  function cloneSanitized(value, activeRefs) {
    if (value === null || typeof value !== 'object') {
      return value;
    }
  
    if (value instanceof Date) {
      return new Date(value.getTime());
    }
  
    if (activeRefs.has(value)) {
      return null;
    }
    activeRefs.add(value);
  
    try {
      if (Array.isArray(value)) {
        return value.map((item) => cloneSanitized(item, activeRefs));
      }
  
      const out = {};
      for (const [key, entry] of Object.entries(value)) {
        if (SECRET_KEY_PATTERN.test(key)) {
          continue;
        }
        out[key] = cloneSanitized(entry, activeRefs);
      }
      return out;
    } finally {
      activeRefs.delete(value);
    }
  }
  
  function sanitizeBackupPayload(obj) {
    return cloneSanitized(obj, new WeakSet());
  }

  // --- src/daily-note.mjs ---
  const DEFAULT_STAMINA_RULES = Object.freeze({
    wuwa: Object.freeze({ label: '结晶波片', max: 240, recoverySecPerPt: 360 }),
    genshin: Object.freeze({ label: '原粹树脂', max: 200, recoverySecPerPt: 480 }),
    hsr: Object.freeze({ label: '开拓力', max: 300, recoverySecPerPt: 360 }),
    zzz: Object.freeze({ label: '电量', max: 240, recoverySecPerPt: 360 }),
    arknights: Object.freeze({ label: '理智', max: 210, recoverySecPerPt: 360 }),
    endfield: Object.freeze({ label: '理智', max: 240, recoverySecPerPt: 360 }),
    nte: Object.freeze({ label: '活力', max: 240, recoverySecPerPt: 360 }),
  });
  
  function createManualDailyNote({
    accountId,
    gameId,
    uid = 'manual',
    nickname = '',
    current,
    max,
    recoverySecPerPt,
    label,
    dailies,
    weeklyBosses,
    extras = [],
    nowMs = Date.now(),
  }) {
    if (!accountId || typeof accountId !== 'string') {
      throw new TypeError('accountId must be a non-empty string');
    }
    if (!gameId || typeof gameId !== 'string') {
      throw new TypeError('gameId must be a non-empty string');
    }
  
    const rule = DEFAULT_STAMINA_RULES[gameId];
    const resolvedMax = max ?? rule?.max;
    const resolvedRecovery = recoverySecPerPt ?? rule?.recoverySecPerPt;
    const resolvedLabel = label ?? rule?.label ?? '体力';
  
    if (!Number.isFinite(resolvedMax) || resolvedMax <= 0) {
      throw new TypeError(`Invalid stamina max for game "${gameId}"`);
    }
    if (!Number.isFinite(resolvedRecovery) || resolvedRecovery <= 0) {
      throw new TypeError(`Invalid recoverySecPerPt for game "${gameId}"`);
    }
    if (!Number.isFinite(current)) {
      throw new TypeError('current stamina must be a finite number');
    }
  
    const clampedCurrent = Math.max(0, Math.min(resolvedMax, Math.floor(current)));
    const remainingPts = Math.max(0, resolvedMax - clampedCurrent);
    const fullAtIso =
      remainingPts === 0
        ? null
        : new Date(nowMs + remainingPts * resolvedRecovery * 1000).toISOString();
  
    const note = {
      accountId,
      gameId,
      uid: String(uid),
      nickname: String(nickname),
      stamina: {
        label: resolvedLabel,
        current: clampedCurrent,
        max: resolvedMax,
        recoverySecPerPt: resolvedRecovery,
        fullAtIso,
      },
      dailies: dailies ? { ...dailies } : { label: '每日任务', current: 0, max: 0 },
      extras: Array.isArray(extras) ? extras.map((item) => ({ ...item })) : [],
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'manual-fallback',
    };
  
    if (weeklyBosses) {
      note.weeklyBosses = { ...weeklyBosses };
    }
  
    return note;
  }
  
  function projectDailyNote(
    note,
    nowMs = Date.now(),
    { nearCapRatio = 0.9 } = {},
  ) {
    const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
    const parsedFetchedMs = Date.parse(note?.fetchedAt);
    const fetchedMs = Number.isFinite(parsedFetchedMs) ? parsedFetchedMs : safeNowMs;
    const elapsedSec = Math.max(0, Math.floor((safeNowMs - fetchedMs) / 1000));
    const rawMax = Number(note?.stamina?.max);
    const rawCurrent = Number(note?.stamina?.current);
    const rawRecovery = Number(note?.stamina?.recoverySecPerPt);
    const max = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 0;
    const current = Number.isFinite(rawCurrent) ? Math.max(0, rawCurrent) : 0;
    const recoverySecPerPt = Number.isFinite(rawRecovery) && rawRecovery > 0 ? rawRecovery : 0;
    const parsedFullAtMs = note?.stamina?.fullAtIso ? Date.parse(note.stamina.fullAtIso) : NaN;

    let projectedCurrent;
    let remainingPts;
    let remainingSecToFull;
    let gained;

    if (max > 0 && current >= max) {
      projectedCurrent = current;
      gained = 0;
      remainingPts = 0;
      remainingSecToFull = 0;
    } else if (max > 0 && Number.isFinite(parsedFullAtMs) && parsedFullAtMs > 0) {
      if (parsedFullAtMs <= safeNowMs) {
        projectedCurrent = max;
        remainingPts = 0;
        remainingSecToFull = 0;
      } else {
        remainingSecToFull = Math.max(0, Math.ceil((parsedFullAtMs - safeNowMs) / 1000));
        const missingPts =
          recoverySecPerPt > 0
            ? Math.ceil(remainingSecToFull / recoverySecPerPt)
            : Math.max(0, max - current);
        projectedCurrent = Math.max(current, Math.min(max, max - missingPts));
        remainingPts = Math.max(0, max - projectedCurrent);
      }
      gained = Math.max(0, projectedCurrent - current);
    } else {
      gained = recoverySecPerPt > 0 ? Math.floor(elapsedSec / recoverySecPerPt) : 0;
      projectedCurrent = max > 0 ? Math.min(max, current + gained) : current;
      remainingPts = Math.max(0, max - projectedCurrent);
      const remainderIntoCurrentPt = recoverySecPerPt > 0 ? elapsedSec % recoverySecPerPt : 0;
      remainingSecToFull =
        remainingPts === 0 || recoverySecPerPt <= 0
          ? 0
          : remainingPts * recoverySecPerPt - remainderIntoCurrentPt;
    }

    const isFull = max > 0 ? projectedCurrent >= max : false;
    const isNearCap = max > 0 ? projectedCurrent / max >= nearCapRatio : false;
    const fullAtIso =
      remainingSecToFull === 0
        ? null
        : new Date(safeNowMs + remainingSecToFull * 1000).toISOString();
  
    return {
      ...note,
      stamina: {
        ...note.stamina,
        fullAtIso,
      },
      projectedCurrent,
      gained,
      elapsedSec,
      remainingPts,
      remainingSecToFull,
      isFull,
      isNearCap,
      projectedAt: new Date(safeNowMs).toISOString(),
    };
  }

  // --- src/adapters/miyoushe-ds.mjs ---
  const MIYOUSHE_APP_VERSION = '2.71.1';
  
  // Public MiYouShe CN v2.71.1 / classic 4X & 6X DS salts (UIGF-org/mihoyo-api-collect).
  // Callers may override via options.salts / options.salt if MiYouShe rotates salts.
  const MIYOUSHE_SALTS = Object.freeze({
    K2: 'rtvTthKxEyreVXQCnhluFgLXPOFKPHlA',
    LK2: 'EJncUPGnOHajenjLhBOsdpwEMZmiCmQX',
    '4X': 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs',
    '6X': 't0qEgfub6cvueAPgR5m9aQWWVciEer7v',
  });
  
  const MIYOUSHE_DS_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
  
  function miyousheRandomStr(length, random = Math.random) {
    let out = '';
    for (let i = 0; i < length; i += 1) {
      const idx = Math.floor(random() * MIYOUSHE_DS_ALPHABET.length);
      out += MIYOUSHE_DS_ALPHABET[Math.max(0, Math.min(MIYOUSHE_DS_ALPHABET.length - 1, idx))];
    }
    return out;
  }
  
  function miyousheStableJson(value) {
    if (value === null || typeof value !== 'object') {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => miyousheStableJson(item)).join(',')}]`;
    }
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${miyousheStableJson(value[k])}`).join(',')}}`;
  }
  
  function miyousheNormalizeQuery(query) {
    if (query === null || query === undefined || query === '') {
      return '';
    }
    if (typeof query === 'string') {
      const raw = query.startsWith('?') ? query.slice(1) : query;
      if (!raw) return '';
      return raw
        .split('&')
        .filter((pair) => pair.length > 0)
        .sort((a, b) => {
          const keyA = a.split('=', 1)[0];
          const keyB = b.split('=', 1)[0];
          if (keyA !== keyB) return keyA < keyB ? -1 : 1;
          return a < b ? -1 : a > b ? 1 : 0;
        })
        .join('&');
    }
    if (typeof query === 'object') {
      return Object.keys(query)
        .filter((k) => query[k] !== undefined && query[k] !== null)
        .sort()
        .map((k) => `${k}=${String(query[k])}`)
        .join('&');
    }
    return String(query);
  }
  
  function createMiyousheDsHeader({
    salt = MIYOUSHE_SALTS.LK2,
    timestampSec,
    randStr,
    random = Math.random,
  } = {}) {
    const t =
      timestampSec === undefined
        ? Math.floor(Date.now() / 1000)
        : Math.floor(Number(timestampSec));
    const r = randStr !== undefined ? String(randStr) : miyousheRandomStr(6, random);
    const sign = md5Hex(`salt=${salt}&t=${t}&r=${r}`);
    return `${t},${r},${sign}`;
  }
  
  function createMiyousheDs2Header({
    salt = MIYOUSHE_SALTS['4X'],
    body = '',
    query = '',
    timestampSec,
    randInt,
    random = Math.random,
  } = {}) {
    const t =
      timestampSec === undefined
        ? Math.floor(Date.now() / 1000)
        : Math.floor(Number(timestampSec));
    const r =
      randInt !== undefined
        ? String(randInt)
        : String(100001 + Math.floor(random() * 99999));
    const b =
      body === '' || body === null || body === undefined
        ? ''
        : typeof body === 'string'
          ? body
          : miyousheStableJson(body);
    const q = miyousheNormalizeQuery(query);
    const sign = md5Hex(`salt=${salt}&t=${t}&r=${r}&b=${b}&q=${q}`);
    return `${t},${r},${sign}`;
  }

  // --- src/adapters/miyoushe.mjs ---
  const MIYOUSHE_ADAPTER_ID = 'miyoushe';
  const MIYOUSHE_ALLOWED_HOSTS = Object.freeze([
    'api-takumi.mihoyo.com',
    'api-takumi-record.mihoyo.com',
    'act-nap-api.mihoyo.com',
    'bbs-api.miyoushe.com',
    'passport-api.mihoyo.com',
    'hk4e-sdk.mihoyo.com',
    'act.mihoyo.com',
    'www.miyoushe.com',
    'user.mihoyo.com',
    'account.mihoyo.com',
    'bbs.mihoyo.com',
  ]);
  const MIYOUSHE_LOGIN_URL = 'https://user.mihoyo.com/#/login';
  const MIYOUSHE_CHECKIN_PORTAL_URL = 'https://act.mihoyo.com/bbs/event/signin/hk4e/index.html';
  const MIYOUSHE_DEFAULT_DELAY_RANGE = Object.freeze([1200, 3200]);
  const MIYOUSHE_MAX_REQUESTS_CEILING = 20;
  const MIYOUSHE_DEFAULT_FORUM_ID = 26;
  const MIYOUSHE_DEFAULT_BOARD_GIDS = Object.freeze(['2']);
  const MIYOUSHE_BILIBILI_REGIONS = new Set(['cn_qd01', 'prod_qd_cn']);
  
  const MIYOUSHE_GAMES = Object.freeze({
    genshin: Object.freeze({
      gameId: 'genshin',
      gameBiz: 'hk4e_cn',
      actId: 'e202311201442471',
      signGame: 'hk4e',
      gids: '2',
      dailyNoteUrl: 'https://api-takumi-record.mihoyo.com/game_record/app/genshin/api/dailyNote',
    }),
    hsr: Object.freeze({
      gameId: 'hsr',
      gameBiz: 'hkrpg_cn',
      actId: 'e202304121516551',
      signGame: 'hkrpg',
      gids: '6',
      dailyNoteUrl: 'https://api-takumi-record.mihoyo.com/game_record/app/hkrpg/api/note',
    }),
    zzz: Object.freeze({
      gameId: 'zzz',
      gameBiz: 'nap_cn',
      actId: 'e202406242138391',
      signGame: 'zzz',
      gids: '8',
      signUrl: 'https://act-nap-api.mihoyo.com/event/luna/zzz/sign',
      signInfoUrl: 'https://act-nap-api.mihoyo.com/event/luna/zzz/info',
      dailyNoteUrl: 'https://api-takumi-record.mihoyo.com/event/game_record_zzz/api/zzz/note',
    }),
  });
  
  const MIYOUSHE_ENDPOINTS = Object.freeze({
    roles: 'https://api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie',
    signInfo: 'https://api-takumi.mihoyo.com/event/luna/info',
    sign: 'https://api-takumi.mihoyo.com/event/luna/sign',
    forumMissions: 'https://bbs-api.miyoushe.com/apihub/wapi/getUserMissionsState',
    forumSignIn: 'https://bbs-api.miyoushe.com/apihub/app/api/signIn',
    forumPostList: 'https://bbs-api.miyoushe.com/post/wapi/getForumPostList',
    forumPostFull: 'https://bbs-api.miyoushe.com/post/wapi/getPostFull',
    forumUpvote: 'https://bbs-api.miyoushe.com/apihub/sapi/upvotePost',
    forumShare: 'https://bbs-api.miyoushe.com/apihub/api/getShareConf',
    qrFetch: 'https://hk4e-sdk.mihoyo.com/hk4e_cn/combo/panda/qrcode/fetch',
    qrQuery: 'https://hk4e-sdk.mihoyo.com/hk4e_cn/combo/panda/qrcode/query',
    tokenByGameToken: 'https://passport-api.mihoyo.com/account/ma-cn-passport/app/getTokenByGameToken',
    cookieBySToken: 'https://passport-api.mihoyo.com/account/auth/api/getCookieAccountInfoBySToken',
    ltokenBySToken: 'https://passport-api.mihoyo.com/account/auth/api/getLTokenBySToken',
  });
  
  const MIYOUSHE_MISSION_IDS = Object.freeze({
    sign: 58,
    read: 59,
    like: 60,
    share: 61,
  });
  
  const MIYOUSHE_COOKIE_KEY_FIELDS = Object.freeze([
    'stoken',
    'stoken_v2',
    'cookie_token',
    'cookie_token_v2',
    'ltoken',
    'ltoken_v2',
    'ltuid',
    'ltuid_v2',
    'stuid',
    'account_id',
    'account_id_v2',
    'mid',
    'account_mid_v2',
    'ltmid_v2',
  ]);
  
  const MIYOUSHE_GAME_COOKIE_KEYS = Object.freeze([
    'account_id',
    'account_id_v2',
    'account_mid_v2',
    'cookie_token',
    'cookie_token_v2',
    'ltuid',
    'ltuid_v2',
    'ltmid_v2',
    'ltoken',
    'ltoken_v2',
  ]);
  
  const MIYOUSHE_SECRET_FORUM_KEYS = new Set(['stoken', 'stoken_v2', 'stuid']);
  
  function miyousheParseCookieSource(source, target) {
    if (!source) return;
    if (typeof source === 'string') {
      for (const part of source.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const key = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        if (key && value) {
          target[key] = value;
        }
      }
      return;
    }
    if (Array.isArray(source)) {
      for (const item of source) {
        if (item && typeof item === 'object' && item.name && item.value !== undefined) {
          const key = String(item.name).trim();
          const value = String(item.value).trim();
          if (key && value) {
            target[key] = value;
          }
        }
      }
      return;
    }
    if (typeof source === 'object') {
      for (const [k, v] of Object.entries(source)) {
        if (typeof v === 'string' || typeof v === 'number') {
          const value = String(v).trim();
          if (k && value) {
            target[k] = value;
          }
        }
      }
    }
  }
  
  function miyousheReadCredentials(bridge, accountId) {
    if (typeof bridge?.vault?.get !== 'function') {
      return null;
    }
    const raw = bridge.vault.get(MIYOUSHE_ADAPTER_ID, accountId);
    if (!raw || typeof raw !== 'object') {
      return null;
    }
  
    const jar = {};
    miyousheParseCookieSource(raw.localStorage, jar);
    miyousheParseCookieSource(raw.capturedTokens, jar);
    miyousheParseCookieSource(raw.cookie, jar);
    miyousheParseCookieSource(raw.cookies, jar);
    if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object') {
      for (const hostCookies of Object.values(raw.cookiesByHost)) {
        miyousheParseCookieSource(hostCookies, jar);
      }
    }
  
    for (const field of MIYOUSHE_COOKIE_KEY_FIELDS) {
      if (raw[field] !== undefined && raw[field] !== null && String(raw[field]).trim() !== '') {
        jar[field] = String(raw[field]).trim();
      }
    }
  
    const hasGameCreds = Boolean(
      jar.cookie_token || jar.cookie_token_v2 || jar.ltoken || jar.ltoken_v2,
    );
    const hasForumCreds = Boolean(jar.stoken || jar.stoken_v2);
    if (!hasGameCreds && !hasForumCreds) {
      return null;
    }
  
    return { jar, hasGameCreds, hasForumCreds };
  }
  
  function miyousheBuildCookieString(entries) {
    return Object.entries(entries)
      .filter(([, value]) => value !== undefined && value !== null && String(value) !== '')
      .map(([key, value]) => `${key}=${value}`)
      .join('; ');
  }
  
  function miyousheBuildGameCookie(jar) {
    const out = {};
    for (const key of MIYOUSHE_GAME_COOKIE_KEYS) {
      if (jar[key]) {
        out[key] = jar[key];
      }
    }
    for (const [key, value] of Object.entries(jar)) {
      if (!MIYOUSHE_SECRET_FORUM_KEYS.has(key) && !(key in out) && value) {
        out[key] = value;
      }
    }
    if (!out.account_id && (jar.ltuid || jar.stuid)) {
      out.account_id = jar.ltuid || jar.stuid;
    }
    return miyousheBuildCookieString(out);
  }
  
  function miyousheBuildForumCookie(jar) {
    const out = {};
    if (jar.stoken) {
      out.stoken = jar.stoken;
    }
    if (jar.stoken_v2) {
      out.stoken_v2 = jar.stoken_v2;
      if (!out.stoken) {
        out.stoken = jar.stoken_v2;
      }
    }
    const uid = jar.stuid || jar.ltuid || jar.account_id || jar.ltuid_v2 || jar.account_id_v2;
    if (uid) {
      out.stuid = jar.stuid || uid;
    }
    if (jar.ltuid) {
      out.ltuid = jar.ltuid;
    }
    if (jar.ltuid_v2) {
      out.ltuid_v2 = jar.ltuid_v2;
    }
    const mid = jar.mid || jar.account_mid_v2 || jar.ltmid_v2;
    if (mid) {
      out.mid = mid;
    }
    return miyousheBuildCookieString(out);
  }
  
  function miyousheParseJson(res) {
    if (res === null || res === undefined) return null;
    if (typeof res === 'string') {
      try {
        return JSON.parse(res);
      } catch {
        return null;
      }
    }
    if (typeof res !== 'object') return null;
    if (res.json && typeof res.json === 'object') return res.json;
    if (typeof res.text === 'string' && res.text.trim()) {
      try {
        return JSON.parse(res.text);
      } catch {
        return null;
      }
    }
    if (typeof res.body === 'string' && res.body.trim()) {
      try {
        return JSON.parse(res.body);
      } catch {
        return null;
      }
    }
    if (res.body && typeof res.body === 'object') return res.body;
    if (typeof res.retcode === 'number') return res;
    return null;
  }
  
  function miyousheDetectRisk(payload, fallbackVerifyUrl = MIYOUSHE_LOGIN_URL) {
    if (!payload || typeof payload !== 'object') {
      return null;
    }
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
    const retcode = Number(payload.retcode);
    const riskCode = data.risk_code ?? payload.risk_code;
    const gt = typeof data.gt === 'string' ? data.gt : typeof payload.gt === 'string' ? payload.gt : '';
    const isRiskFlag = data.is_risk === true || payload.is_risk === true;
    const isRiskRetcode = retcode === 1034 || retcode === 5003 || retcode === 10035;
    const isRiskCode =
      riskCode !== undefined && riskCode !== null && riskCode !== '' && Number(riskCode) !== 0;
  
    if (isRiskRetcode || isRiskFlag || gt.trim().length > 0 || isRiskCode) {
      return {
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        adapterId: MIYOUSHE_ADAPTER_ID,
        humanVerifyUrl: fallbackVerifyUrl,
        retcode: Number.isFinite(retcode) ? retcode : null,
        riskCode: isRiskCode ? Number(riskCode) : 0,
        gt: gt || null,
        message: payload.message || 'risk verification required',
      };
    }
    return null;
  }
  
  function miyousheIsAuthExpired(payload, res) {
    if (Number(res?.status) === 401) return true;
    const retcode = Number(payload?.retcode);
    return retcode === -100 || retcode === 10001 || retcode === -10001;
  }
  
  function miyousheRegionToChannel(region) {
    return MIYOUSHE_BILIBILI_REGIONS.has(String(region || '').trim()) ? 'bilibili' : 'official';
  }
  
  function miyousheResolveDelayMs(delayRange, random) {
    const rawMin = Number(delayRange?.[0] ?? MIYOUSHE_DEFAULT_DELAY_RANGE[0]);
    const rawMax = Number(delayRange?.[1] ?? MIYOUSHE_DEFAULT_DELAY_RANGE[1]);
    const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
    const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
    if (max <= min) return Math.round(min);
    const r = Math.max(0, Math.min(1, Number(random())));
    return Math.round(min + r * (max - min));
  }
  
  function miyousheBuildIsoFromSec(nowMs, secValue, current, max, recoverySecPerPt) {
    if (secValue !== undefined && secValue !== null && secValue !== '') {
      const parsedSec = Number(secValue);
      if (Number.isFinite(parsedSec)) {
        if (parsedSec <= 0) return null;
        return new Date(nowMs + Math.round(parsedSec) * 1000).toISOString();
      }
    }
    const remainingPts = Math.max(0, max - current);
    if (remainingPts === 0) return null;
    return new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString();
  }
  
  function miyousheNormalizeGenshinNote(accountId, role, data, nowMs) {
    const rule = DEFAULT_STAMINA_RULES.genshin;
    const current = Number(data?.current_resin ?? 0);
    const max = Number(data?.max_resin ?? rule.max) || rule.max;
    const homeCurrent = Number(data?.current_home_coin ?? 0);
    const homeMax = Number(data?.max_home_coin ?? 0);
    const expCurrent = Number(data?.current_expedition_num ?? 0);
    const expMax = Number(data?.max_expedition_num ?? 0);
    const finishedExp = Array.isArray(data?.expeditions)
      ? data.expeditions.filter((e) => String(e?.status || '').toLowerCase() === 'finished').length
      : 0;
  
    const extras = [];
    if (homeMax > 0 || data?.current_home_coin !== undefined) {
      extras.push({
        label: '洞天宝钱',
        valueText: `${homeCurrent}/${homeMax}`,
        status: homeMax > 0 && homeCurrent >= homeMax ? 'warn' : 'ok',
      });
    }
    if (expMax > 0 || data?.current_expedition_num !== undefined) {
      extras.push({
        label: '探索派遣',
        valueText: finishedExp > 0 ? `${expCurrent}/${expMax} (可领${finishedExp})` : `${expCurrent}/${expMax}`,
        status: finishedExp > 0 ? 'done' : 'ok',
      });
    }
  
    return {
      accountId,
      gameId: 'genshin',
      uid: String(role.uid),
      nickname: String(role.nickname ?? ''),
      stamina: {
        label: rule.label,
        current,
        max,
        recoverySecPerPt: rule.recoverySecPerPt,
        fullAtIso: miyousheBuildIsoFromSec(
          nowMs,
          data?.resin_recovery_time,
          current,
          max,
          rule.recoverySecPerPt,
        ),
      },
      dailies: {
        label: '每日委托',
        current: Number(data?.finished_task_num ?? 0),
        max: Number(data?.total_task_num ?? 4),
        claimed: Boolean(data?.is_extra_task_reward_received),
      },
      weeklyBosses: {
        label: '周本减半',
        remaining: Number(data?.remain_resin_discount_num ?? 0),
        max: Number(data?.resin_discount_num_limit ?? 3),
      },
      extras,
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'api',
    };
  }

  function miyousheNormalizeZzzNote(accountId, role, data, nowMs) {
    const rule = DEFAULT_STAMINA_RULES.zzz;
    const energy = data?.energy && typeof data.energy === 'object' ? data.energy : null;
    const prog = energy?.progress && typeof energy.progress === 'object' ? energy.progress : null;
    const current = Number(prog?.current ?? energy?.current ?? data?.current_stamina ?? 0);
    const max = Number(prog?.max ?? energy?.max ?? data?.max_stamina ?? rule.max) || rule.max;
    const restoreSec = energy?.restore ?? data?.stamina_recover_time;
    const vitality = data?.vitality && typeof data.vitality === 'object' ? data.vitality : null;
    const extras = [];
    const vhsState = String(data?.vhs_sale?.sale_state || '');
    if (vhsState) {
      const vhsDone = /SaleStateDoing|Doing/i.test(vhsState);
      const vhsNeed = /SaleStateNo|No/i.test(vhsState) || /SaleStateDone/i.test(vhsState);
      extras.push({
        label: '录像店营业',
        valueText: vhsDone ? '营业中' : vhsNeed ? '待上架/结算' : vhsState,
        status: vhsDone ? 'done' : vhsNeed ? 'warn' : 'ok',
      });
    }
    const cardState = String(data?.card_sign || '');
    if (cardState) {
      const cardDone = /CardSignDone|Done/i.test(cardState);
      extras.push({
        label: '报刊亭刮刮卡',
        valueText: cardDone ? '已刮开' : '未完成',
        status: cardDone ? 'done' : 'warn',
      });
    }
    const bounty = data?.bounty_commission;
    if (bounty && typeof bounty === 'object' && bounty.total !== undefined) {
      const bCur = Number(bounty.num ?? 0);
      const bMax = Number(bounty.total ?? 0);
      if (bMax > 0) {
        extras.push({
          label: '零号空洞悬赏',
          valueText: `${bCur}/${bMax}`,
          status: bCur >= bMax ? 'done' : 'ok',
        });
      }
    }
    return {
      accountId,
      gameId: 'zzz',
      uid: String(role.uid),
      nickname: String(role.nickname ?? ''),
      stamina: {
        label: rule.label,
        current,
        max,
        recoverySecPerPt: rule.recoverySecPerPt,
        fullAtIso: miyousheBuildIsoFromSec(nowMs, restoreSec, current, max, rule.recoverySecPerPt),
      },
      dailies: {
        label: '活跃度',
        current: Number(vitality?.current ?? 0),
        max: Number(vitality?.max ?? 400),
        claimed: Number(vitality?.max ?? 400) > 0 && Number(vitality?.current ?? 0) >= Number(vitality?.max ?? 400),
      },
      extras,
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'api',
    };
  }
  
  function miyousheNormalizeHsrNote(accountId, role, data, nowMs) {
    const rule = DEFAULT_STAMINA_RULES.hsr;
    const current = Number(data?.current_stamina ?? 0);
    const max = Number(data?.max_stamina ?? rule.max) || rule.max;
    const reserveCurrent = Number(data?.current_reserve_stamina ?? 0);
    const reserveMax = 2400;
    const rogueCurrent = Number(data?.current_rogue_score ?? 0);
    const rogueMax = Number(data?.max_rogue_score ?? 0);
    const trainCurrent = Number(data?.current_train_score ?? 0);
    const trainMax = Number(data?.max_train_score ?? 500);
  
    const stamina = {
      label: rule.label,
      current,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      fullAtIso: miyousheBuildIsoFromSec(
        nowMs,
        data?.stamina_recover_time,
        current,
        max,
        rule.recoverySecPerPt,
      ),
      reserve: {
        label: '后备开拓力',
        current: reserveCurrent,
        max: reserveMax,
      },
    };
  
    const extras = [
      {
        label: '后备开拓力',
        valueText: `${reserveCurrent}/${reserveMax}`,
        status: data?.is_reserve_stamina_full ? 'warn' : 'ok',
      },
    ];
    if (rogueMax > 0 || data?.current_rogue_score !== undefined) {
      extras.push({
        label: '模拟宇宙',
        valueText: `${rogueCurrent}/${rogueMax}`,
        status: rogueMax > 0 && rogueCurrent >= rogueMax ? 'done' : 'ok',
      });
    }
  
    return {
      accountId,
      gameId: 'hsr',
      uid: String(role.uid),
      nickname: String(role.nickname ?? ''),
      stamina,
      dailies: {
        label: '每日实训',
        current: trainCurrent,
        max: trainMax,
        claimed: trainMax > 0 && trainCurrent >= trainMax,
      },
      weeklyBosses: (() => {
        const wMax = Math.max(1, Number(data?.weekly_cocoon_limit ?? 3) || 3);
        // MiYouShe HSR `weekly_cocoon_cnt` reports remaining Echo of War attempts when `weekly_cocoon_cnt` is remaining? Wait: in MiYouShe CN `weekly_cocoon_cnt` is remaining OR used? Let's check!
        const rawCnt = Math.max(0, Number(data?.weekly_cocoon_cnt ?? 0) || 0);
        return {
          label: '历战余响',
          current: Math.min(wMax, rawCnt),
          remaining: Math.max(0, wMax - rawCnt),
          max: wMax,
        };
      })(),
      extras,
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'api',
    };
  }
  
  function miyousheParseMissionQuotas(data) {
    const defaults = { sign: 1, read: 3, like: 5, share: 1 };
    const states = Array.isArray(data?.states) ? data.states : [];
    if (states.length === 0) {
      return { remaining: defaults, allDone: false };
    }
  
    const byId = new Map();
    for (const state of states) {
      const id = Number(state?.mission_id);
      if (Number.isFinite(id)) {
        byId.set(id, state);
      }
    }
  
    const calcRemaining = (missionId, fallbackTotal) => {
      const entry = byId.get(missionId);
      if (!entry) return fallbackTotal;
      const total = Number(entry.total_times ?? fallbackTotal);
      const done = Number(entry.happened_times ?? 0);
      return Math.max(0, total - done);
    };
  
    const remaining = {
      sign: calcRemaining(MIYOUSHE_MISSION_IDS.sign, defaults.sign),
      read: calcRemaining(MIYOUSHE_MISSION_IDS.read, defaults.read),
      like: calcRemaining(MIYOUSHE_MISSION_IDS.like, defaults.like),
      share: calcRemaining(MIYOUSHE_MISSION_IDS.share, defaults.share),
    };
  
    const allDone =
      remaining.sign === 0 &&
      remaining.read === 0 &&
      remaining.like === 0 &&
      remaining.share === 0;
  
    return { remaining, allDone };
  }
  
  function miyousheTargetGames(account) {
    const enabled = Array.isArray(account?.enabledGames) && account.enabledGames.length > 0
      ? account.enabledGames
      : ['genshin', 'hsr', 'zzz'];
    return enabled.map((id) => MIYOUSHE_GAMES[id]).filter(Boolean);
  }
  
  function miyousheExtractRoles(game, payload) {
    const list = Array.isArray(payload?.data?.list) ? payload.data.list : [];
    return list
      .filter((item) => item && (item.game_uid || item.uid))
      .map((item) => ({
        gameId: game.gameId,
        gameBiz: item.game_biz || game.gameBiz,
        region: String(item.region || ''),
        channel: miyousheRegionToChannel(item.region),
        uid: String(item.game_uid ?? item.uid),
        nickname: String(item.nickname ?? ''),
        level: Number(item.level ?? 0),
      }));
  }
  
  function createMiyousheAdapter(opts = {}) {
    const appVersion = opts.appVersion ?? MIYOUSHE_APP_VERSION;
    const salts = { ...MIYOUSHE_SALTS, ...(opts.salts ?? {}) };
    const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
    const random = typeof opts.random === 'function' ? opts.random : Math.random;
    const defaultSleep =
      typeof opts.sleep === 'function'
        ? opts.sleep
        : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const delayRange = Array.isArray(opts.delayRange)
      ? opts.delayRange
      : MIYOUSHE_DEFAULT_DELAY_RANGE;
    const maxRequestsPerRun = Math.max(
      1,
      Math.min(MIYOUSHE_MAX_REQUESTS_CEILING, Number(opts.maxRequestsPerRun ?? MIYOUSHE_MAX_REQUESTS_CEILING)),
    );
    const forumId = Number(opts.forumId ?? MIYOUSHE_DEFAULT_FORUM_ID);
    const boardGids = Array.isArray(opts.boardGids) && opts.boardGids.length > 0
      ? opts.boardGids
      : MIYOUSHE_DEFAULT_BOARD_GIDS;
    const unlikeAfterLike = Boolean(opts.unlikeAfterLike);
  
    function gameHeaders(gameCookie, signGame, dsHeader) {
      const headers = {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json;charset=UTF-8',
        Cookie: gameCookie,
        'x-rpc-app_version': appVersion,
        'x-rpc-client_type': '5',
        DS: dsHeader,
      };
      if (signGame) {
        headers['x-rpc-signgame'] = signGame;
      }
      return headers;
    }
  
    function forumHeaders(forumCookie, dsHeader) {
      return {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json;charset=UTF-8',
        Cookie: forumCookie,
        'x-rpc-app_version': appVersion,
        'x-rpc-client_type': '2',
        DS: dsHeader,
      };
    }
  
    async function requestJson(bridge, account, { url, method = 'GET', headers, body }) {
      const req = {
        url,
        method,
        headers,
        accountId: account.accountId,
      };
      if (body !== undefined) {
        req.body = body;
      }
      const res = await bridge.http.request(req);
      return { res, payload: miyousheParseJson(res) };
    }
  
    async function refreshGameCookiesFromStoken(bridge, account, creds) {
      if (!creds || !creds.jar) return false;
      const stoken = creds.jar.stoken_v2 || creds.jar.stoken;
      const mid = creds.jar.mid || creds.jar.account_mid_v2 || creds.jar.ltmid_v2 || '';
      const uid =
        creds.jar.stuid ||
        creds.jar.ltuid ||
        creds.jar.account_id ||
        creds.jar.ltuid_v2 ||
        creds.jar.account_id_v2 ||
        '';
      if (!stoken) return false;
      if (stoken.startsWith('v2_') && !mid) return false;
      if (!stoken.startsWith('v2_') && !mid && !uid) return false;

      const cookieParts = [`stoken=${stoken}`];
      if (mid) cookieParts.push(`mid=${mid}`);
      if (uid) cookieParts.push(`stuid=${uid}`);
      const passportCookie = cookieParts.join('; ');

      const makePassportHeaders = () => ({
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json;charset=UTF-8',
        Cookie: passportCookie,
        'x-rpc-app_version': appVersion,
        'x-rpc-client_type': '2',
        'x-rpc-app_id': 'bll8iq97cem8',
        'x-rpc-game_biz': 'bbs_cn',
        DS: createMiyousheDs2Header({
          salt: salts['6X'],
          body: '',
          query: '',
          timestampSec: Math.floor(clock() / 1000),
          random,
        }),
      });

      const { payload: cookiePayload } = await requestJson(bridge, account, {
        url: MIYOUSHE_ENDPOINTS.cookieBySToken,
        method: 'GET',
        headers: makePassportHeaders(),
      });
      const freshCookieToken = String(cookiePayload?.data?.cookie_token ?? '').trim();
      if (Number(cookiePayload?.retcode) !== 0 || !freshCookieToken) {
        return false;
      }

      let freshLtoken = '';
      try {
        const { payload: ltokenPayload } = await requestJson(bridge, account, {
          url: MIYOUSHE_ENDPOINTS.ltokenBySToken,
          method: 'GET',
          headers: makePassportHeaders(),
        });
        if (Number(ltokenPayload?.retcode) === 0 && ltokenPayload?.data?.ltoken) {
          freshLtoken = String(ltokenPayload.data.ltoken).trim();
        }
      } catch {
        // Optional ltoken refresh failure does not block cookie_token usage.
      }

      const resolvedUid = String(cookiePayload?.data?.uid || uid || '').trim();
      creds.jar.cookie_token = freshCookieToken;
      delete creds.jar.cookie_token_v2;
      if (resolvedUid) {
        creds.jar.account_id = resolvedUid;
        creds.jar.ltuid = resolvedUid;
        creds.jar.stuid = creds.jar.stuid || resolvedUid;
      }
      if (freshLtoken) {
        creds.jar.ltoken = freshLtoken;
      }
      creds.hasGameCreds = true;

      if (typeof bridge?.vault?.set === 'function') {
        const existing =
          typeof bridge?.vault?.get === 'function'
            ? bridge.vault.get(MIYOUSHE_ADAPTER_ID, account.accountId)
            : null;
        const base = existing && typeof existing === 'object' ? { ...existing } : {};
        delete base.cookie_token_v2;
        if (base.capturedTokens && typeof base.capturedTokens === 'object') {
          base.capturedTokens = { ...base.capturedTokens, cookie_token: freshCookieToken };
          delete base.capturedTokens.cookie_token_v2;
        }
        const updated = {
          ...base,
          cookie_token: freshCookieToken,
          ...(resolvedUid ? { account_id: resolvedUid, ltuid: resolvedUid, stuid: resolvedUid } : {}),
          ...(freshLtoken ? { ltoken: freshLtoken } : {}),
        };
        bridge.vault.set(MIYOUSHE_ADAPTER_ID, account.accountId, updated);
      }
      return true;
    }

    async function fetchRolesForGames(bridge, account, initialGameCookie, creds = null) {
      let gameCookie = initialGameCookie;
      let refreshedOnce = false;
      const games = miyousheTargetGames(account);
      const roles = [];
      const errors = [];
      for (const game of games) {
        const url = `${MIYOUSHE_ENDPOINTS.roles}?game_biz=${encodeURIComponent(game.gameBiz)}`;
        let ds = createMiyousheDsHeader({
          salt: salts.LK2,
          timestampSec: Math.floor(clock() / 1000),
          random,
        });
        let { res, payload } = await requestJson(bridge, account, {
          url,
          method: 'GET',
          headers: gameHeaders(gameCookie, game.signGame, ds),
        });

        if (miyousheIsAuthExpired(payload, res) && creds?.hasForumCreds && !refreshedOnce) {
          refreshedOnce = true;
          const refreshed = await refreshGameCookiesFromStoken(bridge, account, creds);
          if (refreshed) {
            gameCookie = miyousheBuildGameCookie(creds.jar);
            ds = createMiyousheDsHeader({
              salt: salts.LK2,
              timestampSec: Math.floor(clock() / 1000),
              random,
            });
            ({ res, payload } = await requestJson(bridge, account, {
              url,
              method: 'GET',
              headers: gameHeaders(gameCookie, game.signGame, ds),
            }));
          }
        }

        const risk = miyousheDetectRisk(payload, MIYOUSHE_CHECKIN_PORTAL_URL);
        if (risk) {
          return { errorResult: risk, roles, errors, gameCookie };
        }
        if (miyousheIsAuthExpired(payload, res)) {
          return {
            errorResult: {
              ...loginFailure('roles', res, payload),
              adapterId: MIYOUSHE_ADAPTER_ID,
              message: payload?.message || 'MiYouShe session expired',
            },
            roles,
            errors,
            gameCookie,
          };
        }
        if (String(payload?.retcode) === '0' && Array.isArray(payload?.data?.list)) {
          roles.push(...miyousheExtractRoles(game, payload));
        } else {
          errors.push({
            gameId: game.gameId,
            status: RUN_STATUS.FAILED,
            retcode: payload && Number.isFinite(Number(payload.retcode)) ? Number(payload.retcode) : null,
            message: payload?.message || 'role lookup failed',
          });
        }
      }
      return { errorResult: null, roles, errors, gameCookie };
    }

    async function startQrLogin(bridge, account, { deviceId } = {}) {
      const device =
        typeof deviceId === 'string' && deviceId.trim()
          ? deviceId.trim()
          : sha256Hex(`miyoushe-qr:${String(account?.accountId || 'default')}`).slice(0, 32);
      const { payload } = await requestJson(bridge, account, {
        url: MIYOUSHE_ENDPOINTS.qrFetch,
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/json;charset=UTF-8',
          'x-rpc-app_version': appVersion,
          'x-rpc-client_type': '2',
        },
        body: JSON.stringify({ app_id: 4, device }),
      });
      const qrUrl = String(payload?.data?.url ?? '').trim();
      if (Number(payload?.retcode) !== 0 || !qrUrl) {
        return {
          ok: false,
          error: payload?.message || '获取米游社二维码失败',
        };
      }
      let ticket = '';
      try {
        ticket = new URL(qrUrl).searchParams.get('ticket') || '';
      } catch {
        const m = /[?&]ticket=([^&]+)/.exec(qrUrl);
        ticket = m ? decodeURIComponent(m[1]) : '';
      }
      return { ok: true, url: qrUrl, ticket, device };
    }

    async function pollQrLogin(bridge, account, { ticket, device: rawDevice } = {}) {
      const device =
        typeof rawDevice === 'string' && rawDevice.trim()
          ? rawDevice.trim()
          : sha256Hex(`miyoushe-qr:${String(account?.accountId || 'default')}`).slice(0, 32);
      const { payload } = await requestJson(bridge, account, {
        url: MIYOUSHE_ENDPOINTS.qrQuery,
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/json;charset=UTF-8',
          'x-rpc-app_version': appVersion,
          'x-rpc-client_type': '2',
        },
        body: JSON.stringify({ app_id: 4, device, ticket: String(ticket || '') }),
      });
      const retcode = Number(payload?.retcode);
      if (retcode === -106 || retcode === -105) {
        return { ok: true, stat: 'Expired', completed: false };
      }
      if (retcode !== 0) {
        return { ok: false, stat: 'Error', completed: false, error: payload?.message || '二维码状态查询失败' };
      }
      const stat = String(payload?.data?.stat || 'Init');
      if (stat !== 'Confirmed') {
        return { ok: true, stat, completed: false };
      }

      let rawAccount = null;
      try {
        rawAccount = JSON.parse(String(payload?.data?.payload?.raw || '{}'));
      } catch {
        rawAccount = null;
      }
      const uid = String(rawAccount?.uid ?? '').trim();
      const gameToken = String(rawAccount?.token ?? '').trim();
      if (!uid || !gameToken) {
        return { ok: false, stat, completed: false, error: '扫码回调缺少 game_token' };
      }

      const bodyStr = JSON.stringify({
        account_id: /^\d+$/.test(uid) ? Number(uid) : uid,
        game_token: gameToken,
      });
      const ds2 = createMiyousheDs2Header({
        salt: salts['6X'],
        body: bodyStr,
        query: '',
        timestampSec: Math.floor(clock() / 1000),
        random,
      });
      const { payload: tokenPayload } = await requestJson(bridge, account, {
        url: MIYOUSHE_ENDPOINTS.tokenByGameToken,
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/json;charset=UTF-8',
          'x-rpc-app_id': 'bll8iq97cem8',
          'x-rpc-client_type': '2',
          'x-rpc-app_version': appVersion,
          'x-rpc-game_biz': 'bbs_cn',
          DS: ds2,
        },
        body: bodyStr,
      });

      const stoken = String(tokenPayload?.data?.token?.token ?? '').trim();
      const mid = String(tokenPayload?.data?.user_info?.mid ?? '').trim();
      const aid = String(tokenPayload?.data?.user_info?.aid ?? uid).trim();
      if (Number(tokenPayload?.retcode) !== 0 || !stoken) {
        return {
          ok: false,
          stat,
          completed: false,
          error: tokenPayload?.message || 'game_token 换取长效 stoken_v2 失败',
        };
      }

      const toSave = {
        stoken,
        stoken_v2: stoken,
        mid,
        stuid: aid,
        ltuid: aid,
        account_id: aid,
      };
      if (typeof bridge?.vault?.set === 'function') {
        bridge.vault.set(MIYOUSHE_ADAPTER_ID, account.accountId, toSave);
      }
      const creds = miyousheReadCredentials(bridge, account.accountId);
      if (creds) {
        await refreshGameCookiesFromStoken(bridge, account, creds);
      }
      return { ok: true, stat: 'Confirmed', completed: true, aid, mid };
    }
  
    async function loginByQrOrWebView(bridge, account) {
      const openAuth = bridge?.interactiveWebView?.openAuth;
      if (typeof openAuth !== 'function') {
        return {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: MIYOUSHE_ADAPTER_ID,
          portalUrl: MIYOUSHE_LOGIN_URL,
        };
      }
  
      const result = await openAuth({
        adapterId: MIYOUSHE_ADAPTER_ID,
        accountId: account.accountId,
        url: MIYOUSHE_LOGIN_URL,
      });
  
      if (!result?.completed) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: MIYOUSHE_ADAPTER_ID,
          completed: false,
          loginUrl: MIYOUSHE_LOGIN_URL,
        };
      }
  
      const captured = {};
      miyousheParseCookieSource(result.localStorage, captured);
      for (const values of Object.values(result.cookiesByHost ?? {})) {
        miyousheParseCookieSource(values, captured);
      }
      miyousheParseCookieSource(result.cookie, captured);
      miyousheParseCookieSource(result.cookies, captured);
      miyousheParseCookieSource(result.capturedTokens, captured);
      if (result.savedToVault !== true && !(captured.cookie_token || captured.cookie_token_v2 ||
          captured.ltoken || captured.ltoken_v2 || captured.stoken || captured.stoken_v2)) {
        return { status: RUN_STATUS.NEEDS_LOGIN, adapterId: MIYOUSHE_ADAPTER_ID, completed: false, loginUrl: MIYOUSHE_LOGIN_URL };
      }
      if (Object.keys(captured).length > 0 && typeof bridge?.vault?.set === 'function') {
        const existing =
          typeof bridge?.vault?.get === 'function'
            ? bridge.vault.get(MIYOUSHE_ADAPTER_ID, account.accountId)
            : null;
        const merged = {
          ...(existing && typeof existing === 'object' ? existing : {}),
          ...captured,
          ...(result.cookies !== undefined ? { cookies: result.cookies } : {}),
        };
        bridge.vault.set(MIYOUSHE_ADAPTER_ID, account.accountId, merged);
      }
  
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: MIYOUSHE_ADAPTER_ID,
        completed: true,
      };
    }
  
    async function inspectAccount(bridge, account) {
      const creds = miyousheReadCredentials(bridge, account.accountId);
      if (creds && !creds.hasGameCreds && creds.hasForumCreds) {
        await refreshGameCookiesFromStoken(bridge, account, creds);
      }
      if (!creds || !creds.hasGameCreds) {
        return {
          ...loginFailure(creds?.hasForumCreds ? 'forumOnly' : 'local'),
          adapterId: MIYOUSHE_ADAPTER_ID,
          roles: [],
        };
      }
      const gameCookie = miyousheBuildGameCookie(creds.jar);
      const { errorResult, roles, errors } = await fetchRolesForGames(bridge, account, gameCookie, creds);
      if (errorResult) {
        return { ...errorResult, roles };
      }
      if (roles.length === 0 && errors.length > 0) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: MIYOUSHE_ADAPTER_ID,
          roles,
          errors,
        };
      }
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: MIYOUSHE_ADAPTER_ID,
        roles,
      };
    }
  
    async function runGameCheckins(bridge, account) {
      const creds = miyousheReadCredentials(bridge, account.accountId);
      if (creds && !creds.hasGameCreds && creds.hasForumCreds) {
        await refreshGameCookiesFromStoken(bridge, account, creds);
      }
      if (!creds || !creds.hasGameCreds) {
        return {
          ...loginFailure(creds?.hasForumCreds ? 'forumOnly' : 'local'),
          adapterId: MIYOUSHE_ADAPTER_ID,
          results: [],
        };
      }
  
      const initialGameCookie = miyousheBuildGameCookie(creds.jar);
      const {
        errorResult,
        roles,
        errors: roleErrors,
        gameCookie,
      } = await fetchRolesForGames(bridge, account, initialGameCookie, creds);
      if (errorResult) {
        return { ...errorResult, results: [] };
      }
      if (roles.length === 0) {
        if (roleErrors.length > 0) {
          return {
            status: RUN_STATUS.FAILED,
            adapterId: MIYOUSHE_ADAPTER_ID,
            results: [],
            errors: roleErrors,
          };
        }
        return {
          status: RUN_STATUS.FAILED,
          reason: 'NO_BOUND_ROLE',
          adapterId: MIYOUSHE_ADAPTER_ID,
          results: [],
        };
      }
  
      const results = [];
      for (const role of roles) {
        const game = MIYOUSHE_GAMES[role.gameId];
        if (!game) continue;
        const bodyStr = JSON.stringify({
          act_id: game.actId,
          region: role.region,
          uid: role.uid,
        });
        const ds = createMiyousheDsHeader({
          salt: salts.LK2,
          timestampSec: Math.floor(clock() / 1000),
          random,
        });
        let { res, payload } = await requestJson(bridge, account, {
          url: MIYOUSHE_ENDPOINTS.sign,
          method: 'POST',
          headers: gameHeaders(gameCookie, game.signGame, ds),
          body: bodyStr,
        });
        if (
          game.signUrl &&
          game.signUrl !== MIYOUSHE_ENDPOINTS.sign &&
          Number(res?.status) !== 401 &&
          Number(payload?.retcode) !== -100 &&
          Number(payload?.retcode) !== 10001 &&
          !miyousheDetectRisk(payload, MIYOUSHE_CHECKIN_PORTAL_URL) &&
          Number(payload?.retcode) !== 0 &&
          Number(payload?.retcode) !== -5003
        ) {
          const fallbackSign = await requestJson(bridge, account, {
            url: game.signUrl,
            method: 'POST',
            headers: gameHeaders(gameCookie, game.signGame, ds),
            body: bodyStr,
          });
          res = fallbackSign.res;
          payload = fallbackSign.payload;
        }
  
        const risk = miyousheDetectRisk(payload, MIYOUSHE_CHECKIN_PORTAL_URL);
        if (risk) {
          return { ...risk, results };
        }
        if (miyousheIsAuthExpired(payload, res)) {
          return {
            ...loginFailure('game', res, payload),
            adapterId: MIYOUSHE_ADAPTER_ID,
            message: payload?.message || 'MiYouShe session expired',
            results,
          };
        }
  
        const retcode = Number(payload?.retcode ?? NaN);
        if (retcode === -5003) {
          results.push({
            gameId: role.gameId,
            region: role.region,
            channel: role.channel,
            uid: role.uid,
            status: RUN_STATUS.ALREADY_DONE,
          });
        } else if (retcode === 0) {
          results.push({
            gameId: role.gameId,
            region: role.region,
            channel: role.channel,
            uid: role.uid,
            status: RUN_STATUS.SUCCESS,
          });
        } else {
          results.push({
            gameId: role.gameId,
            region: role.region,
            channel: role.channel,
            uid: role.uid,
            status: RUN_STATUS.FAILED,
            retcode: Number.isFinite(retcode) ? retcode : null,
            message: payload?.message || 'check-in failed',
          });
        }
      }
  
      const hasFailed = results.some((r) => r.status === RUN_STATUS.FAILED);
      const hasSuccess = results.some((r) => r.status === RUN_STATUS.SUCCESS);
      const finalStatus = hasFailed
        ? RUN_STATUS.FAILED
        : hasSuccess
          ? RUN_STATUS.SUCCESS
          : RUN_STATUS.ALREADY_DONE;
  
      return {
        status: finalStatus,
        adapterId: MIYOUSHE_ADAPTER_ID,
        results,
      };
    }
  
    async function runForumTasks(bridge, account, ctx = {}) {
      const creds = miyousheReadCredentials(bridge, account.accountId);
      if (!creds || !creds.hasForumCreds) {
        return {
          ...loginFailure('noForumAuth'),
          adapterId: MIYOUSHE_ADAPTER_ID,
          message: 'missing stoken for MiYouBi forum tasks',
        };
      }
  
      const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
      const forumCookie = miyousheBuildForumCookie(creds.jar);
      let requestsUsed = 0;
      let didAction = false;
      let cappedByBudget = false;
      const completed = { sign: 0, read: 0, like: 0, share: 0, unlike: 0 };
  
      const sendForum = async ({ url, method = 'GET', body }) => {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          return { capped: true, payload: null };
        }
        requestsUsed += 1;
        const ds = createMiyousheDsHeader({
          salt: salts.K2,
          timestampSec: Math.floor(clock() / 1000),
          random,
        });
        const { res, payload } = await requestJson(bridge, account, {
          url,
          method,
          headers: forumHeaders(forumCookie, ds),
          body,
        });
        return { capped: false, res, payload };
      };
  
      const paceAction = async () => {
        if (didAction) {
          await sleepFn(miyousheResolveDelayMs(delayRange, random));
        }
        didAction = true;
      };
  
      const checkImmediateStop = ({ res, payload }) => {
        const risk = miyousheDetectRisk(payload, MIYOUSHE_LOGIN_URL);
        if (risk) {
          return { ...risk, requestsUsed, completed };
        }
        if (miyousheIsAuthExpired(payload, res)) {
          return {
            ...loginFailure('forum', res, payload),
            adapterId: MIYOUSHE_ADAPTER_ID,
            message: payload?.message || 'MiYouShe stoken expired',
            requestsUsed,
            completed,
          };
        }
        return null;
      };
  
      // 1) Check remaining daily mission quotas first
      const missionsRes = await sendForum({
        url: `${MIYOUSHE_ENDPOINTS.forumMissions}?point_sn=myb`,
        method: 'GET',
      });
      if (missionsRes.capped) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: MIYOUSHE_ADAPTER_ID,
          cappedByBudget: true,
          requestsUsed,
          completed,
        };
      }
      const missionsStop = checkImmediateStop(missionsRes);
      if (missionsStop) return missionsStop;
      if (!missionsRes.payload || Number(missionsRes.payload.retcode) !== 0) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: MIYOUSHE_ADAPTER_ID,
          message: missionsRes.payload?.message || 'failed to fetch forum missions state',
          requestsUsed,
          completed,
        };
      }
  
      const { remaining, allDone } = miyousheParseMissionQuotas(missionsRes.payload?.data);
      if (allDone) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: MIYOUSHE_ADAPTER_ID,
          requestsUsed,
          completed,
        };
      }
  
      // 2) Board sign
      if (remaining.sign > 0) {
        for (const gid of boardGids) {
          if (requestsUsed >= maxRequestsPerRun) {
            cappedByBudget = true;
            break;
          }
          await paceAction();
          const signRes = await sendForum({
            url: MIYOUSHE_ENDPOINTS.forumSignIn,
            method: 'POST',
            body: JSON.stringify({ gids: Number(gid) || gid }),
          });
          if (signRes.capped) break;
          const stop = checkImmediateStop(signRes);
          if (stop) return stop;
          const retcode = Number(signRes.payload?.retcode);
          if (retcode === 0 || retcode === 1008) {
            completed.sign += 1;
          }
        }
      }
  
      // 3) Fetch forum post list once if read/like/share still have quota
      const needPosts = remaining.read > 0 || remaining.like > 0 || remaining.share > 0;
      let postIds = [];
      if (needPosts && requestsUsed < maxRequestsPerRun) {
        const listRes = await sendForum({
          url: `${MIYOUSHE_ENDPOINTS.forumPostList}?forum_id=${forumId}&is_good=false&is_hot=false&page_size=20&sort_type=1`,
          method: 'GET',
        });
        if (!listRes.capped) {
          const stop = checkImmediateStop(listRes);
          if (stop) return stop;
          const list = Array.isArray(listRes.payload?.data?.list) ? listRes.payload.data.list : [];
          postIds = list
            .map((item) => item?.post?.post_id ?? item?.post_id)
            .filter((id) => id !== undefined && id !== null && String(id) !== '')
            .map((id) => String(id));
        }
      } else if (needPosts) {
        cappedByBudget = true;
      }
  
      // 4) Read up to remaining.read posts
      for (let i = 0; i < Math.min(remaining.read, postIds.length); i += 1) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const readRes = await sendForum({
          url: `${MIYOUSHE_ENDPOINTS.forumPostFull}?post_id=${encodeURIComponent(postIds[i])}`,
          method: 'GET',
        });
        if (readRes.capped) break;
        const stop = checkImmediateStop(readRes);
        if (stop) return stop;
        if (Number(readRes.payload?.retcode) === 0) {
          completed.read += 1;
        }
      }
  
      // 5) Like up to remaining.like posts
      const likedIds = [];
      for (let i = 0; i < Math.min(remaining.like, postIds.length); i += 1) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const likeRes = await sendForum({
          url: MIYOUSHE_ENDPOINTS.forumUpvote,
          method: 'POST',
          body: JSON.stringify({ post_id: postIds[i], is_cancel: false }),
        });
        if (likeRes.capped) break;
        const stop = checkImmediateStop(likeRes);
        if (stop) return stop;
        if (Number(likeRes.payload?.retcode) === 0) {
          completed.like += 1;
          likedIds.push(postIds[i]);
        }
      }
  
      if (unlikeAfterLike) {
        for (const postId of likedIds) {
          if (requestsUsed >= maxRequestsPerRun) {
            cappedByBudget = true;
            break;
          }
          await paceAction();
          const unlikeRes = await sendForum({
            url: MIYOUSHE_ENDPOINTS.forumUpvote,
            method: 'POST',
            body: JSON.stringify({ post_id: postId, is_cancel: true }),
          });
          if (unlikeRes.capped) break;
          const stop = checkImmediateStop(unlikeRes);
          if (stop) return stop;
          if (Number(unlikeRes.payload?.retcode) === 0) {
            completed.unlike += 1;
          }
        }
      }
  
      // 6) Share up to remaining.share posts
      for (let i = 0; i < Math.min(remaining.share, postIds.length); i += 1) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const shareRes = await sendForum({
          url: `${MIYOUSHE_ENDPOINTS.forumShare}?entity_id=${encodeURIComponent(postIds[i])}&entity_type=1`,
          method: 'GET',
        });
        if (shareRes.capped) break;
        const stop = checkImmediateStop(shareRes);
        if (stop) return stop;
        if (Number(shareRes.payload?.retcode) === 0) {
          completed.share += 1;
        }
      }
  
      const totalCompleted =
        completed.sign + completed.read + completed.like + completed.share;
      return {
        status: totalCompleted > 0 ? RUN_STATUS.SUCCESS : RUN_STATUS.FAILED,
        adapterId: MIYOUSHE_ADAPTER_ID,
        requestsUsed,
        cappedByBudget,
        completed,
      };
    }
  
    async function fetchDailyNotes(bridge, account) {
      const creds = miyousheReadCredentials(bridge, account.accountId);
      if (creds && !creds.hasGameCreds && creds.hasForumCreds) {
        await refreshGameCookiesFromStoken(bridge, account, creds);
      }
      if (!creds || !creds.hasGameCreds) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: MIYOUSHE_ADAPTER_ID,
          notes: [],
        };
      }
  
      const initialGameCookie = miyousheBuildGameCookie(creds.jar);
      const {
        errorResult,
        roles,
        errors: roleErrors,
        gameCookie,
      } = await fetchRolesForGames(bridge, account, initialGameCookie, creds);
      if (errorResult) {
        return { ...errorResult, notes: [] };
      }
  
      const nowMs = clock();
      const notes = [];
      const errors = [...roleErrors];
      const riskGames = new Set();
      let riskHit = null;
      let authExpired = false;
  
      for (const role of roles) {
        if (riskGames.has(role.gameId)) continue;
        const game = MIYOUSHE_GAMES[role.gameId];
        if (!game) continue;
        const query = `role_id=${encodeURIComponent(role.uid)}&server=${encodeURIComponent(role.region)}`;
        const url = `${game.dailyNoteUrl}?${query}`;
        const ds2 = createMiyousheDs2Header({
          salt: salts['4X'],
          query,
          body: '',
          timestampSec: Math.floor(nowMs / 1000),
          random,
        });
  
        let activeCookie = gameCookie;
        let { res, payload } = await requestJson(bridge, account, {
          url,
          method: 'GET',
          headers: gameHeaders(activeCookie, null, ds2),
        });
        if (miyousheIsAuthExpired(payload, res) && creds.hasForumCreds) {
          const refreshed = await refreshGameCookiesFromStoken(bridge, account, creds);
          if (refreshed) {
            activeCookie = miyousheBuildGameCookie(creds.jar);
            const retryRes = await requestJson(bridge, account, {
              url,
              method: 'GET',
              headers: gameHeaders(activeCookie, null, ds2),
            });
            res = retryRes.res;
            payload = retryRes.payload;
          }
        }

        const risk = miyousheDetectRisk(payload, MIYOUSHE_CHECKIN_PORTAL_URL);
        if (risk) {
          if (!riskHit) riskHit = risk;
          riskGames.add(role.gameId);
          errors.push({ gameId: role.gameId, uid: role.uid, status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION, retcode: risk.retcode });
          continue;
        }
        if (miyousheIsAuthExpired(payload, res)) {
          authExpired = true;
          errors.push({ gameId: role.gameId, uid: role.uid, status: RUN_STATUS.NEEDS_LOGIN, retcode: payload?.retcode ?? -100 });
          continue;
        }
        if (payload && Number(payload.retcode) === 0 && payload.data) {
          const note =
            role.gameId === 'genshin'
              ? miyousheNormalizeGenshinNote(account.accountId, role, payload.data, nowMs)
              : role.gameId === 'zzz'
                ? miyousheNormalizeZzzNote(account.accountId, role, payload.data, nowMs)
                : miyousheNormalizeHsrNote(account.accountId, role, payload.data, nowMs);
          notes.push(note);
        } else {
          errors.push({
            gameId: role.gameId,
            uid: role.uid,
            status: RUN_STATUS.FAILED,
            retcode: payload?.retcode ?? null,
            message: payload?.message || 'daily note failed',
          });
        }
      }
  
      if (riskHit) {
        return {
          ...riskHit,
          notes,
          errors,
        };
      }
      if (notes.length === 0 && authExpired) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: MIYOUSHE_ADAPTER_ID,
          notes,
          errors,
        };
      }
      if (notes.length === 0 && errors.length > 0) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: MIYOUSHE_ADAPTER_ID,
          notes,
          errors,
        };
      }
  
      const result = {
        status: RUN_STATUS.SUCCESS,
        adapterId: MIYOUSHE_ADAPTER_ID,
        notes,
      };
      if (errors.length > 0) {
        result.errors = errors;
      }
      return result;
    }
  
    return Object.freeze({
      id: MIYOUSHE_ADAPTER_ID,
      region: 'cn',
      nameZh: '米游社',
      supportedGames: Object.freeze(['genshin', 'hsr', 'zzz']),
      mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
      allowedHosts: MIYOUSHE_ALLOWED_HOSTS,
      loginUrl: MIYOUSHE_LOGIN_URL,
      checkinPortalUrl: MIYOUSHE_CHECKIN_PORTAL_URL,
      loginByQrOrWebView,
      startQrLogin,
      pollQrLogin,
      inspectAccount,
      runGameCheckins,
      runForumTasks,
      fetchDailyNotes,
    });
  }

  // --- src/adapters/kurobbs.mjs ---
  const KUROBBS_ADAPTER_ID = 'kurobbs';
  const KUROBBS_ALLOWED_HOSTS = Object.freeze(['api.kurobbs.com', 'www.kurobbs.com']);
  const KUROBBS_CHECKIN_PORTAL_URL = 'https://www.kurobbs.com/mc/home/9';
  const KUROBBS_LOGIN_URL = KUROBBS_CHECKIN_PORTAL_URL;
  const KUROBBS_WUWA_GAME_ID = 3;
  const KUROBBS_DEFAULT_FORUM_ID = 9;
  const KUROBBS_DEFAULT_COMMUNITY_GAME_ID = 3;
  const KUROBBS_DEFAULT_SOURCE = 'android';
  const KUROBBS_DEFAULT_USER_AGENT = 'okhttp/3.11.0';
  const KUROBBS_H5_USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const KUROBBS_DEFAULT_DELAY_RANGE = Object.freeze([1200, 2800]);
  const KUROBBS_DEFAULT_MAX_REQUESTS = 18;
  const KUROBBS_MAX_REQUESTS_CEILING = 20;
  
  const KUROBBS_ENDPOINTS = Object.freeze({
    findRoleList: 'https://api.kurobbs.com/user/role/findRoleList',
    initSignIn: 'https://api.kurobbs.com/encourage/signIn/initSignInV2',
    gameSignIn: 'https://api.kurobbs.com/encourage/signIn/v2',
    taskProcess: 'https://api.kurobbs.com/encourage/level/getTaskProcess',
    forumSignIn: 'https://api.kurobbs.com/user/signIn',
    forumList: 'https://api.kurobbs.com/forum/list',
    postDetail: 'https://api.kurobbs.com/forum/getPostDetail',
    forumLike: 'https://api.kurobbs.com/forum/like',
    shareTask: 'https://api.kurobbs.com/encourage/level/shareTask',
    widgetRefresh: 'https://api.kurobbs.com/gamer/widget/game3/refresh',
    widgetGetData: 'https://api.kurobbs.com/gamer/widget/game3/getData',
  });
  
  const KUROBBS_ALREADY_SIGNED_CODES = new Set([1511, 2002]);
  const KUROBBS_RISK_CODES = new Set([10002, 2001, 10902]);
  const KUROBBS_AUTH_EXPIRED_CODES = new Set([220]);
  const KUROBBS_RISK_MSG_RE = /geetest|captcha|滑块|人机|风控|验证码/i;
  const KUROBBS_HTTP_CHALLENGE_RE = /geetest|captcha|challenge|verify|risk|滑块|人机|风控|验证/i;
  
  function kurobbsParseKeyValues(source, target) {
    if (!source) return;
    if (typeof source === 'string') {
      for (const part of source.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const key = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        if (key && value && !(key in target)) {
          target[key] = value;
        }
      }
      return;
    }
    if (Array.isArray(source)) {
      for (const item of source) {
        if (item && typeof item === 'object' && item.name && item.value !== undefined) {
          const key = String(item.name).trim();
          const value = String(item.value).trim();
          if (key && value && !(key in target)) {
            target[key] = value;
          }
        }
      }
      return;
    }
    if (typeof source === 'object') {
      for (const [k, v] of Object.entries(source)) {
        if (typeof v === 'string' || typeof v === 'number') {
          const value = String(v).trim();
          if (k && value && !(k in target)) {
            target[k] = value;
          }
        }
      }
    }
  }
  
  function kurobbsDeriveDevCode(accountId) {
    const hex = sha256Hex(`kurobbs-dev:${String(accountId ?? 'default')}`).slice(0, 32).toUpperCase();
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }
  
  function kurobbsExtractCredFields(raw) {
    const bag = {};
    if (!raw || typeof raw !== 'object') {
      return bag;
    }
    // Prefer explicit top-level values, then capturedTokens, localStorage, cookies, cookiesByHost.
    kurobbsParseKeyValues(raw, bag);
    kurobbsParseKeyValues(raw.capturedTokens, bag);
    kurobbsParseKeyValues(raw.localStorage, bag);
    kurobbsParseKeyValues(raw.cookie, bag);
    kurobbsParseKeyValues(raw.cookies, bag);
    if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object') {
      for (const hostCookies of Object.values(raw.cookiesByHost)) {
        kurobbsParseKeyValues(hostCookies, bag);
      }
    }
    for (const jsonCandidate of [bag.userInfo, bag.user_info]) {
      if (typeof jsonCandidate === 'string' && jsonCandidate.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(jsonCandidate);
          const nested = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
          kurobbsParseKeyValues(parsed, bag);
          if (nested !== parsed) kurobbsParseKeyValues(nested, bag);
        } catch {}
      }
    }
    return bag;
  }
  
  function kurobbsLoginToken(bag) {
    const value = String(bag.auth_token || bag.token || bag.kuro_token || bag.rawToken || '').trim();
    // Some web storage providers JSON-encode strings.
    if (value.startsWith('"')) {
      try {
        const token = JSON.parse(value);
        return typeof token === 'string' ? token.trim() : '';
      } catch { return ''; }
    }
    return value;
  }
  
  function kurobbsReadCredentials(bridge, accountId, defaultSource = KUROBBS_DEFAULT_SOURCE) {
    if (typeof bridge?.vault?.get !== 'function') {
      return null;
    }
    const raw = bridge.vault.get(KUROBBS_ADAPTER_ID, accountId);
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const bag = kurobbsExtractCredFields(raw);
    const token = kurobbsLoginToken(bag);
    if (!token) {
      return null;
    }
    const userId = String(bag.userId || bag.user_id || '').trim();
    const devCode = String(bag.devCode || bag.dev_code || '').trim() || kurobbsDeriveDevCode(accountId);
    const bat = String(bag['b-at'] || bag.bat || '').trim();
    const inferredDefault = bat ? 'h5' : defaultSource || KUROBBS_DEFAULT_SOURCE;
    const source = String(bag.source || inferredDefault).trim();
    return { token, userId, devCode, source, bat };
  }
  
  function kurobbsFormBody(params) {
    const parts = [];
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
      }
    }
    return parts.join('&');
  }
  
  function kurobbsParseJson(res) {
    if (res === null || res === undefined) return null;
    if (typeof res === 'string') {
      try {
        return JSON.parse(res);
      } catch {
        return null;
      }
    }
    if (typeof res !== 'object') return null;
    if (res.json && typeof res.json === 'object') return res.json;
    if (typeof res.text === 'string' && res.text.trim()) {
      try {
        return JSON.parse(res.text);
      } catch {
        return null;
      }
    }
    if (typeof res.body === 'string' && res.body.trim()) {
      try {
        return JSON.parse(res.body);
      } catch {
        return null;
      }
    }
    if (res.body && typeof res.body === 'object') return res.body;
    if (typeof res.code === 'number') return res;
    return null;
  }
  
  function kurobbsHasNonEmptyValue(value) {
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === 'object') return Object.keys(value).length > 0;
    return false;
  }
  
  function kurobbsHasNonEmptyCookiesByHost(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    return Object.values(value).some(kurobbsHasNonEmptyValue);
  }
  
  function kurobbsExtractVerifyUrl(payload, fallbackVerifyUrl) {
    const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
    const candidates = [data.verifyUrl, payload?.verifyUrl, data.verify_url, payload?.verify_url];
    for (const url of candidates) {
      if (typeof url !== 'string' || !url.trim()) continue;
      try {
        const safeUrl = assertAllowedHost(
          { id: KUROBBS_ADAPTER_ID, allowedHosts: KUROBBS_ALLOWED_HOSTS },
          url.trim(),
        );
        const parsed = new URL(safeUrl);
        if (parsed.username || parsed.password) continue;
        return safeUrl;
      } catch {
        continue;
      }
    }
    return fallbackVerifyUrl;
  }
  
  function kurobbsDetectRisk(res, payload, fallbackVerifyUrl = KUROBBS_CHECKIN_PORTAL_URL) {
    const obj = payload && typeof payload === 'object' ? payload : {};
    const data = obj.data && typeof obj.data === 'object' ? obj.data : {};
    const httpStatus = Number(res?.status);
    const hasCode = obj.code !== undefined && obj.code !== null && obj.code !== '';
    const code = hasCode ? Number(obj.code) : Number.NaN;
    const msg = String(obj.msg ?? obj.message ?? '');
    const rawText = typeof res?.text === 'string' ? res.text : '';
    const riskCode = data.riskCode ?? obj.riskCode ?? data.risk_code ?? obj.risk_code;
    const hasRiskCode =
      riskCode !== undefined && riskCode !== null && riskCode !== '' && Number(riskCode) !== 0;
    const isRiskFlag =
      data.isRisk === true || obj.isRisk === true || data.is_risk === true || obj.is_risk === true;
    const hasChallengeField = Boolean(
      data.geetest ||
        obj.geetest ||
        data.captcha ||
        obj.captcha ||
        (typeof data.verifyUrl === 'string' && data.verifyUrl.trim()) ||
        (typeof obj.verifyUrl === 'string' && obj.verifyUrl.trim()) ||
        (typeof data.verify_url === 'string' && data.verify_url.trim()) ||
        (typeof obj.verify_url === 'string' && obj.verify_url.trim()),
    );
    const isRiskCode = Number.isFinite(code) && KUROBBS_RISK_CODES.has(code);
    const isRiskMsg = KUROBBS_RISK_MSG_RE.test(msg);
    const isHttpChallenge =
      (httpStatus === 403 || httpStatus === 429) &&
      (KUROBBS_HTTP_CHALLENGE_RE.test(msg) || KUROBBS_HTTP_CHALLENGE_RE.test(rawText));
  
    if (isRiskCode || isRiskFlag || hasRiskCode || hasChallengeField || isRiskMsg || isHttpChallenge) {
      return {
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        adapterId: KUROBBS_ADAPTER_ID,
        humanVerifyUrl: kurobbsExtractVerifyUrl(obj, fallbackVerifyUrl),
        code: Number.isFinite(code) ? code : Number.isFinite(httpStatus) ? httpStatus : null,
        message: msg || 'risk verification required',
      };
    }
    return null;
  }
  
  function kurobbsIsAuthExpired(res, payload) {
    if (Number(res?.status) === 401) return true;
    const rawCode = payload?.code;
    if (rawCode === undefined || rawCode === null || rawCode === '') return false;
    return KUROBBS_AUTH_EXPIRED_CODES.has(Number(rawCode));
  }
  
  function kurobbsIsSuccessCode(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const rawCode = payload.code;
    if (rawCode === undefined || rawCode === null || rawCode === '') return false;
    return Number(rawCode) === 200;
  }
  
  function kurobbsIsAlreadySigned(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const rawCode = payload.code;
    const code = rawCode !== undefined && rawCode !== null && rawCode !== '' ? Number(rawCode) : Number.NaN;
    const msg = String(payload.msg ?? payload.message ?? '');
    return (
      (Number.isFinite(code) && KUROBBS_ALREADY_SIGNED_CODES.has(code)) ||
      msg.includes('已签到') ||
      msg.includes('请勿重复签到')
    );
  }
  
  function kurobbsIsWuwaEnabled(account) {
    if (!Array.isArray(account?.enabledGames) || account.enabledGames.length === 0) {
      return true;
    }
    return account.enabledGames.includes('wuwa');
  }
  
  function kurobbsDetectChannel(item) {
    if (item?.channel === 'bilibili') return 'bilibili';
    const serverName = String(item?.serverName ?? '');
    const serverId = String(item?.serverId ?? '');
    if (/bilibili|b服/i.test(serverName) || /bilibili|bili/i.test(serverId)) {
      return 'bilibili';
    }
    return 'official';
  }
  
  function kurobbsNormalizeRole(item) {
    if (!item || typeof item !== 'object') return null;
    const roleId = String(item.roleId ?? item.uid ?? '').trim();
    const serverId = String(item.serverId ?? '').trim();
    if (!roleId) return null;
    const roleName = String(item.roleName ?? item.nickname ?? '');
    return {
      gameId: 'wuwa',
      uid: roleId,
      roleId,
      nickname: roleName,
      roleName,
      serverId,
      serverName: String(item.serverName ?? ''),
      userId:
        item.userId !== undefined && item.userId !== null && String(item.userId).trim() !== ''
          ? String(item.userId).trim()
          : '',
      level: Number(item.roleLevel ?? item.gameLevel ?? item.level ?? 0),
      channel: kurobbsDetectChannel(item),
    };
  }
  
  function kurobbsExtractRoles(payload) {
    const list = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.data?.list)
        ? payload.data.list
        : [];
    return list.map(kurobbsNormalizeRole).filter(Boolean);
  }
  
  function kurobbsCachedRoles(account) {
    if (!Array.isArray(account?.roles) || account.roles.length === 0) {
      return [];
    }
    return account.roles
      .filter((item) => item && (!item.gameId || item.gameId === 'wuwa'))
      .map(kurobbsNormalizeRole)
      .filter((role) => role && role.serverId);
  }
  
  function kurobbsReqMonth(localDate, nowMs) {
    const match = typeof localDate === 'string' ? localDate.match(/^\d{4}-(\d{2})-\d{2}$/) : null;
    if (match) return match[1];
    const resolved = formatLocalDate(nowMs);
    return resolved.slice(5, 7);
  }
  
  function kurobbsResolveDelayMs(delayRange, random) {
    const rawMin = Number(delayRange?.[0] ?? KUROBBS_DEFAULT_DELAY_RANGE[0]);
    const rawMax = Number(delayRange?.[1] ?? KUROBBS_DEFAULT_DELAY_RANGE[1]);
    const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
    const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
    if (max <= min) return Math.round(min);
    const r = Math.max(0, Math.min(1, Number(random())));
    return Math.round(min + r * (max - min));
  }
  
  function kurobbsParseTaskQuotas(data) {
    const defaults = { sign: 1, read: 3, like: 5, share: 1 };
    const tasks = Array.isArray(data?.dailyTask) ? data.dailyTask : [];
    if (tasks.length === 0) {
      return { remaining: defaults, allDone: false };
    }
  
    const remaining = { ...defaults };
    const matchers = [
      ['sign', /签到/],
      ['read', /浏览/],
      ['like', /点赞/],
      ['share', /分享/],
    ];
  
    for (const task of tasks) {
      if (!task || typeof task !== 'object') continue;
      const remark = String(task.remark ?? task.taskName ?? '');
      for (const [key, pattern] of matchers) {
        if (!pattern.test(remark)) continue;
        if (Number(task.process) >= 1) {
          remaining[key] = 0;
        } else {
          const rawNeed = Number(task.needActionTimes);
          const need = Number.isFinite(rawNeed) && rawNeed > 0 ? rawNeed : defaults[key];
          const rawDone = Number(task.completeTimes ?? 0);
          const done = Number.isFinite(rawDone) && rawDone > 0 ? rawDone : 0;
          remaining[key] = Math.max(0, need - done);
        }
      }
    }
  
    const allDone =
      remaining.sign === 0 &&
      remaining.read === 0 &&
      remaining.like === 0 &&
      remaining.share === 0;
  
    return { remaining, allDone };
  }
  
  function kurobbsExtractPosts(payload) {
    const list = Array.isArray(payload?.data?.postList)
      ? payload.data.postList
      : Array.isArray(payload?.data?.list)
        ? payload.data.list
        : [];
    const posts = [];
    for (const item of list) {
      const postId = item?.postId ?? item?.id ?? item?.post?.postId;
      if (postId === undefined || postId === null || String(postId).trim() === '') continue;
      const toUserId = item?.userId ?? item?.postUserId ?? item?.post?.userId ?? '';
      posts.push({
        postId: String(postId).trim(),
        toUserId: toUserId !== undefined && toUserId !== null ? String(toUserId).trim() : '',
      });
    }
    return posts;
  }
  
  function kurobbsBuildFullAtIso(nowMs, refreshTimeStamp, current, max, recoverySecPerPt) {
    const remainingPts = Math.max(0, max - current);
    if (remainingPts === 0) return null;
  
    if (refreshTimeStamp !== undefined && refreshTimeStamp !== null && refreshTimeStamp !== '') {
      const parsedTs = Number(refreshTimeStamp);
      if (Number.isFinite(parsedTs) && parsedTs > 0) {
        const tsMs = parsedTs > 1e12 ? parsedTs : parsedTs * 1000;
        if (tsMs > nowMs) {
          return new Date(tsMs).toISOString();
        }
      }
    }
  
    return new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString();
  }
  
  const KUROBBS_PIONEER_PODCAST_MAX_LEVEL = 70;

  function kurobbsResolveProgressTotal(label, rawTotal) {
    if (Number.isFinite(rawTotal) && rawTotal > 0) return rawTotal;
    if ((label.includes('电台') || label.includes('先约')) && !label.includes('经验')) {
      return KUROBBS_PIONEER_PODCAST_MAX_LEVEL;
    }
    return 0;
  }

  function kurobbsPushProgressExtra(extras, entry, fallbackLabel) {
    if (!entry || typeof entry !== 'object') return;
    const cur = Number(entry.cur ?? 0);
    const rawTotal = Number(entry.total ?? 0);
    if (!Number.isFinite(cur) || !Number.isFinite(rawTotal)) return;
    const label = String(entry.name || fallbackLabel);
    const total = kurobbsResolveProgressTotal(label, rawTotal);
    extras.push({
      label,
      valueText: total > 0 ? `${cur}/${total}` : `${cur}`,
      status: total > 0 && cur >= total ? 'done' : 'ok',
    });
  }
  
  function kurobbsNormalizeWidgetNote(accountId, role, data, nowMs) {
    if (!data || typeof data !== 'object') return null;
    const energy = data.energyData;
    if (
      !energy ||
      typeof energy !== 'object' ||
      energy.cur === undefined ||
      energy.cur === null ||
      energy.cur === '' ||
      !Number.isFinite(Number(energy.cur))
    ) {
      return null;
    }
  
    const rule = DEFAULT_STAMINA_RULES.wuwa;
    const current = Math.max(0, Number(energy.cur));
    const rawMax = Number(energy.total ?? rule.max);
    const max = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : rule.max;
  
    const stamina = {
      label: rule.label,
      current,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      fullAtIso: kurobbsBuildFullAtIso(
        nowMs,
        energy.refreshTimeStamp,
        current,
        max,
        rule.recoverySecPerPt,
      ),
    };
  
    const extras = [];
    if (data.storeEnergyData && typeof data.storeEnergyData === 'object') {
      const reserveLabel = String(data.storeEnergyData.name || '结晶单质');
      const rCur = Number.isFinite(Number(data.storeEnergyData.cur)) ? Number(data.storeEnergyData.cur) : 0;
      const rawRMax = Number(data.storeEnergyData.total ?? 480);
      const rMax = Number.isFinite(rawRMax) && rawRMax > 0 ? rawRMax : 480;
      stamina.reserve = { label: reserveLabel, current: rCur, max: rMax };
      extras.push({
        label: reserveLabel,
        valueText: `${rCur}/${rMax}`,
        status: rMax > 0 && rCur >= rMax ? 'warn' : 'ok',
      });
    }
  
    const liveness = data.livenessData && typeof data.livenessData === 'object' ? data.livenessData : {};
    const dailyCur = Number.isFinite(Number(liveness.cur)) ? Number(liveness.cur) : 0;
    const rawDailyMax = Number(liveness.total ?? 100);
    const dailyMax = Number.isFinite(rawDailyMax) && rawDailyMax > 0 ? rawDailyMax : 100;
  
    let weeklyBosses;
    if (data.weeklyInstCount !== undefined && data.weeklyInstCount !== null && data.weeklyInstCount !== '') {
      const rawRem = Number(data.weeklyInstCount);
      if (Number.isFinite(rawRem)) {
        const rem = Math.max(0, Math.min(3, rawRem));
        weeklyBosses = {
          label: '战歌重奏',
          current: Math.max(0, 3 - rem),
          remaining: rem,
          max: 3,
        };
      }
    } else if (data.weeklyData && typeof data.weeklyData === 'object') {
      const rawWMax = Number(data.weeklyData.total ?? 3);
      const wMax = Number.isFinite(rawWMax) && rawWMax > 0 ? rawWMax : 3;
      const rawWCur = Number(data.weeklyData.cur ?? 0);
      // KuroBBS game3 widget `weeklyData.cur` reports remaining weekly reward claims (0 when all 3 bosses are cleared).
      const rem = Number.isFinite(rawWCur) ? Math.max(0, Math.min(wMax, rawWCur)) : 0;
      weeklyBosses = {
        label: String(data.weeklyData.name || '战歌重奏'),
        current: Math.max(0, wMax - rem),
        remaining: rem,
        max: wMax,
      };
    }
  
    if (Array.isArray(data.battlePassData)) {
      for (const bp of data.battlePassData) {
        kurobbsPushProgressExtra(extras, bp, '先约电台');
      }
    } else if (data.battlePassData && typeof data.battlePassData === 'object') {
      kurobbsPushProgressExtra(extras, data.battlePassData, '先约电台');
    }
  
    kurobbsPushProgressExtra(extras, data.rougeScoreData ?? data.weeklyRougeData, '千道门扉');
    kurobbsPushProgressExtra(extras, data.towerData, '逆境深塔');
  
    const note = {
      accountId,
      gameId: 'wuwa',
      uid: String(role.roleId),
      nickname: String(role.roleName ?? role.nickname ?? ''),
      stamina,
      dailies: {
        label: '每日活跃度',
        current: dailyCur,
        max: dailyMax,
        claimed: dailyMax > 0 && dailyCur >= dailyMax,
      },
      extras,
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'api',
    };
    if (weeklyBosses) {
      note.weeklyBosses = weeklyBosses;
    }
    return note;
  }
  
  function createKurobbsAdapter(opts = {}) {
    const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
    const random = typeof opts.random === 'function' ? opts.random : Math.random;
    const defaultSleep =
      typeof opts.sleep === 'function'
        ? opts.sleep
        : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const delayRange = Array.isArray(opts.delayRange)
      ? opts.delayRange
      : KUROBBS_DEFAULT_DELAY_RANGE;
    const rawMaxReq = Number(opts.maxRequestsPerRun);
    const maxRequestsPerRun =
      Number.isFinite(rawMaxReq) && rawMaxReq > 0
        ? Math.min(KUROBBS_MAX_REQUESTS_CEILING, Math.floor(rawMaxReq))
        : KUROBBS_DEFAULT_MAX_REQUESTS;
    const forumId = Number.isFinite(Number(opts.forumId))
      ? Number(opts.forumId)
      : KUROBBS_DEFAULT_FORUM_ID;
    const communityGameId = Number.isFinite(Number(opts.communityGameId))
      ? Number(opts.communityGameId)
      : KUROBBS_DEFAULT_COMMUNITY_GAME_ID;
    const defaultSource =
      typeof opts.source === 'string' && opts.source.trim()
        ? opts.source.trim()
        : KUROBBS_DEFAULT_SOURCE;
    const userAgent =
      typeof opts.userAgent === 'string' && opts.userAgent.trim()
        ? opts.userAgent.trim()
        : KUROBBS_DEFAULT_USER_AGENT;
    const unlikeAfterLike = Boolean(opts.unlikeAfterLike);
  
    const hasCustomUa = typeof opts.userAgent === 'string' && opts.userAgent.trim().length > 0;

    function buildHeaders(creds) {
      const isH5 = String(creds.source || '').toLowerCase() === 'h5';
      const headers = {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        source: creds.source,
        token: creds.token,
        devCode: creds.devCode,
        'User-Agent': !hasCustomUa && isH5 ? KUROBBS_H5_USER_AGENT : userAgent,
      };
      if (isH5) {
        headers.Origin = 'https://www.kurobbs.com';
        headers.Referer = 'https://www.kurobbs.com/';
      }
      if (creds.bat) {
        headers['b-at'] = creds.bat;
      }
      if (creds.userId) {
        headers.userId = creds.userId;
      }
      return headers;
    }
  
    async function requestForm(bridge, account, creds, url, params = {}) {
      const res = await bridge.http.request({
        url,
        method: 'POST',
        headers: buildHeaders(creds),
        body: kurobbsFormBody(params),
        accountId: account.accountId,
      });
      return { res, payload: kurobbsParseJson(res) };
    }
  
    async function fetchRoles(bridge, account, creds, { allowCached = false, _retried = false } = {}) {
      if (allowCached) {
        const cached = kurobbsCachedRoles(account);
        if (cached.length > 0) {
          return { errorResult: null, roles: cached, errors: [] };
        }
      }
  
      const { res, payload } = await requestForm(
        bridge,
        account,
        creds,
        KUROBBS_ENDPOINTS.findRoleList,
        { gameId: KUROBBS_WUWA_GAME_ID },
      );
  
      const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
      if (risk) {
        return { errorResult: risk, roles: [], errors: [] };
      }
      if (kurobbsIsAuthExpired(res, payload)) {
        return {
          errorResult: {
            ...loginFailure('roles', res, payload),
            adapterId: KUROBBS_ADAPTER_ID,
            message: payload?.msg || payload?.message || 'KuroBBS session expired',
          },
          roles: [],
          errors: [],
        };
      }
      if (!kurobbsIsSuccessCode(payload)) {
        return {
          errorResult: null,
          roles: [],
          errors: [
            {
              gameId: 'wuwa',
              status: RUN_STATUS.FAILED,
              httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
              code:
                payload && payload.code !== undefined && Number.isFinite(Number(payload.code))
                  ? Number(payload.code)
                  : null,
              message: payload?.msg || payload?.message || 'role lookup failed',
            },
          ],
        };
      }
      return { errorResult: null, roles: kurobbsExtractRoles(payload), errors: [] };
    }
  
    async function loginByQrOrWebView(bridge, account) {
      const openAuth = bridge?.interactiveWebView?.openAuth;
      if (typeof openAuth !== 'function') {
        return {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: KUROBBS_ADAPTER_ID,
          portalUrl: KUROBBS_LOGIN_URL,
        };
      }
  
      const result = await openAuth({
        adapterId: KUROBBS_ADAPTER_ID,
        accountId: account.accountId,
        url: KUROBBS_LOGIN_URL,
      });
  
      if (!result?.completed) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: KUROBBS_ADAPTER_ID,
          completed: false,
          loginUrl: KUROBBS_LOGIN_URL,
        };
      }
  
      const existing =
        typeof bridge?.vault?.get === 'function'
          ? bridge.vault.get(KUROBBS_ADAPTER_ID, account.accountId)
          : null;
      const existingObj = existing && typeof existing === 'object' ? existing : {};
  
      const bag = kurobbsExtractCredFields(result);
      const token = kurobbsLoginToken(bag);
      const userId = String(bag.userId || bag.user_id || '').trim();
      const devCode = String(bag.devCode || bag.dev_code || '').trim();
      const bAt = String(bag['b-at'] || bag.bat || '').trim();
      const source = String(bag.source || '').trim();
      const toSave = {};
      if (token) toSave.token = token;
      if (userId) toSave.userId = userId;
      if (devCode) toSave.devCode = devCode;
      if (bAt) toSave['b-at'] = bAt;
      if (source) toSave.source = source;
      if (kurobbsHasNonEmptyValue(result.cookies)) toSave.cookies = result.cookies;
      if (kurobbsHasNonEmptyCookiesByHost(result.cookiesByHost)) {
        toSave.cookiesByHost = result.cookiesByHost;
      }
  
      // Only a complete new login may replace the saved identity. Do not mix
      // alternate token names or user IDs from two different sessions.
      if (token && typeof bridge?.vault?.set === 'function') {
        bridge.vault.set(KUROBBS_ADAPTER_ID, account.accountId, toSave);
      }
  
      if (!token && !kurobbsLoginToken(kurobbsExtractCredFields(existingObj))) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: KUROBBS_ADAPTER_ID,
          completed: false,
          loginUrl: KUROBBS_LOGIN_URL,
        };
      }
  
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: KUROBBS_ADAPTER_ID,
        completed: true,
      };
    }
  
    async function inspectAccount(bridge, account) {
      const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
      if (!creds) {
        return {
          ...loginFailure('local'),
          adapterId: KUROBBS_ADAPTER_ID,
          roles: [],
        };
      }
  
      const { errorResult, roles, errors } = await fetchRoles(bridge, account, creds);
      if (errorResult) {
        return { ...errorResult, roles };
      }
      if (roles.length === 0 && errors.length > 0) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: KUROBBS_ADAPTER_ID,
          roles,
          errors,
        };
      }
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: KUROBBS_ADAPTER_ID,
        roles,
      };
    }
  
    async function runGameCheckins(bridge, account, ctx = {}) {
      const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
      if (!creds) {
        return {
          ...loginFailure('local'),
          adapterId: KUROBBS_ADAPTER_ID,
          results: [],
        };
      }
  
      if (!kurobbsIsWuwaEnabled(account)) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: KUROBBS_ADAPTER_ID,
          skipped: true,
          results: [],
        };
      }
  
      const { errorResult, roles, errors: roleErrors } = await fetchRoles(bridge, account, creds, {
        allowCached: true,
      });
      if (errorResult) {
        return { ...errorResult, results: [] };
      }
      if (roles.length === 0) {
        if (roleErrors.length > 0) {
          return {
            status: RUN_STATUS.FAILED,
            adapterId: KUROBBS_ADAPTER_ID,
            results: [],
            errors: roleErrors,
          };
        }
        return {
          status: RUN_STATUS.FAILED,
          reason: 'NO_BOUND_ROLE',
          adapterId: KUROBBS_ADAPTER_ID,
          results: [],
        };
      }
  
      const reqMonth = kurobbsReqMonth(ctx?.localDate, clock());
      const results = [];
      for (const role of roles) {
        const initOutcome = await requestForm(
          bridge,
          account,
          creds,
          KUROBBS_ENDPOINTS.initSignIn,
          {
            gameId: KUROBBS_WUWA_GAME_ID,
            serverId: role.serverId,
            roleId: role.roleId,
            userId: role.userId || creds.userId,
          },
        );
        const initRisk = kurobbsDetectRisk(initOutcome.res, initOutcome.payload, KUROBBS_CHECKIN_PORTAL_URL);
        if (initRisk) {
          return { ...initRisk, results };
        }
        if (kurobbsIsAuthExpired(initOutcome.res, initOutcome.payload)) {
          return {
            ...loginFailure('game', initOutcome.res, initOutcome.payload),
            adapterId: KUROBBS_ADAPTER_ID,
            message: initOutcome.payload?.msg || initOutcome.payload?.message || 'KuroBBS session expired',
            results,
          };
        }
        if (
          kurobbsIsSuccessCode(initOutcome.payload) &&
          (initOutcome.payload?.data?.isSigIn === true || initOutcome.payload?.data?.isSignIn === true)
        ) {
          results.push({
            gameId: 'wuwa',
            uid: role.roleId,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.ALREADY_DONE,
          });
          continue;
        }

        const { res, payload } = await requestForm(
          bridge,
          account,
          creds,
          KUROBBS_ENDPOINTS.gameSignIn,
          {
            gameId: KUROBBS_WUWA_GAME_ID,
            serverId: role.serverId,
            roleId: role.roleId,
            userId: role.userId || creds.userId,
            reqMonth,
          },
        );
  
        const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
        if (risk) {
          return { ...risk, results };
        }
        if (kurobbsIsAuthExpired(res, payload)) {
          return {
            ...loginFailure('game', res, payload),
            adapterId: KUROBBS_ADAPTER_ID,
            message: payload?.msg || payload?.message || 'KuroBBS session expired',
            results,
          };
        }
  
        if (kurobbsIsAlreadySigned(payload)) {
          results.push({
            gameId: 'wuwa',
            uid: role.roleId,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.ALREADY_DONE,
          });
        } else if (kurobbsIsSuccessCode(payload)) {
          results.push({
            gameId: 'wuwa',
            uid: role.roleId,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.SUCCESS,
          });
        } else {
          results.push({
            gameId: 'wuwa',
            uid: role.roleId,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.FAILED,
            code:
              payload && payload.code !== undefined && Number.isFinite(Number(payload.code))
                ? Number(payload.code)
                : null,
            message: payload?.msg || payload?.message || 'check-in failed',
          });
        }
      }
  
      const hasFailed = results.some((r) => r.status === RUN_STATUS.FAILED);
      const hasSuccess = results.some((r) => r.status === RUN_STATUS.SUCCESS);
      const finalStatus = hasFailed
        ? RUN_STATUS.FAILED
        : hasSuccess
          ? RUN_STATUS.SUCCESS
          : RUN_STATUS.ALREADY_DONE;
  
      return {
        status: finalStatus,
        adapterId: KUROBBS_ADAPTER_ID,
        results,
      };
    }
  
    async function runForumTasks(bridge, account, ctx = {}) {
      const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
      if (!creds) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: KUROBBS_ADAPTER_ID,
          message: 'missing token for KuroBBS forum tasks',
        };
      }
  
      const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
      let requestsUsed = 0;
      let didAction = false;
      let cappedByBudget = false;
      const completed = { sign: 0, read: 0, like: 0, share: 0, unlike: 0 };
  
      const sendForum = async (url, params = {}) => {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          return { capped: true, res: null, payload: null };
        }
        requestsUsed += 1;
        const { res, payload } = await requestForm(bridge, account, creds, url, params);
        return { capped: false, res, payload };
      };
  
      const paceAction = async () => {
        if (didAction) {
          await sleepFn(kurobbsResolveDelayMs(delayRange, random));
        }
        didAction = true;
      };
  
      const checkImmediateStop = (res, payload) => {
        const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
        if (risk) {
          return { ...risk, requestsUsed, completed };
        }
        if (kurobbsIsAuthExpired(res, payload)) {
          return {
            ...loginFailure('forum', res, payload),
            adapterId: KUROBBS_ADAPTER_ID,
            message: payload?.msg || payload?.message || 'KuroBBS token expired',
            requestsUsed,
            completed,
          };
        }
        return null;
      };
  
      // 1) Query daily task progress first
      const progressRes = await sendForum(KUROBBS_ENDPOINTS.taskProcess, {
        gameId: 0,
      });
      if (progressRes.capped) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: KUROBBS_ADAPTER_ID,
          cappedByBudget: true,
          requestsUsed,
          completed,
        };
      }
      const progressStop = checkImmediateStop(progressRes.res, progressRes.payload);
      if (progressStop) return progressStop;
      if (!kurobbsIsSuccessCode(progressRes.payload)) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: KUROBBS_ADAPTER_ID,
          message: progressRes.payload?.msg || progressRes.payload?.message || 'failed to fetch forum task process',
          requestsUsed,
          completed,
        };
      }
  
      const { remaining, allDone } = kurobbsParseTaskQuotas(progressRes.payload?.data);
      if (allDone) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: KUROBBS_ADAPTER_ID,
          requestsUsed,
          completed,
        };
      }
  
      // 2) Community check-in
      if (remaining.sign > 0) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
        } else {
          await paceAction();
          const signRes = await sendForum(KUROBBS_ENDPOINTS.forumSignIn, {
            gameId: communityGameId,
          });
          if (!signRes.capped) {
            const stop = checkImmediateStop(signRes.res, signRes.payload);
            if (stop) return stop;
            if (kurobbsIsSuccessCode(signRes.payload) || kurobbsIsAlreadySigned(signRes.payload)) {
              completed.sign += 1;
            }
          }
        }
      }
  
      // 3) Fetch forum post list once if read or like quota remains
      const needPosts = remaining.read > 0 || remaining.like > 0;
      let posts = [];
      if (needPosts && requestsUsed < maxRequestsPerRun) {
        const listRes = await sendForum(KUROBBS_ENDPOINTS.forumList, {
          forumId,
          gameId: KUROBBS_WUWA_GAME_ID,
          pageIndex: 1,
          pageSize: 20,
          searchType: 2,
          timeType: 0,
        });
        if (!listRes.capped) {
          const stop = checkImmediateStop(listRes.res, listRes.payload);
          if (stop) return stop;
          if (kurobbsIsSuccessCode(listRes.payload)) {
            posts = kurobbsExtractPosts(listRes.payload);
          }
        }
      } else if (needPosts) {
        cappedByBudget = true;
      }
  
      // 4) Browse up to remaining.read posts
      for (let i = 0; i < Math.min(remaining.read, posts.length); i += 1) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const readRes = await sendForum(KUROBBS_ENDPOINTS.postDetail, {
          isOnlyPublisher: 0,
          postId: posts[i].postId,
          showOrderType: 2,
        });
        if (readRes.capped) break;
        const stop = checkImmediateStop(readRes.res, readRes.payload);
        if (stop) return stop;
        if (kurobbsIsSuccessCode(readRes.payload)) {
          completed.read += 1;
        }
      }
  
      // 5) Like up to remaining.like posts
      const likedPosts = [];
      for (let i = 0; i < Math.min(remaining.like, posts.length); i += 1) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const likeRes = await sendForum(KUROBBS_ENDPOINTS.forumLike, {
          forumId,
          gameId: KUROBBS_WUWA_GAME_ID,
          likeType: 1,
          operateType: 1,
          postCommentId: '',
          postCommentReplyId: '',
          postId: posts[i].postId,
          postType: 1,
          toUserId: posts[i].toUserId,
        });
        if (likeRes.capped) break;
        const stop = checkImmediateStop(likeRes.res, likeRes.payload);
        if (stop) return stop;
        if (kurobbsIsSuccessCode(likeRes.payload)) {
          completed.like += 1;
          likedPosts.push(posts[i]);
        }
      }
  
      if (unlikeAfterLike) {
        for (const post of likedPosts) {
          if (requestsUsed >= maxRequestsPerRun) {
            cappedByBudget = true;
            break;
          }
          await paceAction();
          const unlikeRes = await sendForum(KUROBBS_ENDPOINTS.forumLike, {
            forumId,
            gameId: KUROBBS_WUWA_GAME_ID,
            likeType: 1,
            operateType: 2,
            postCommentId: '',
            postCommentReplyId: '',
            postId: post.postId,
            postType: 1,
            toUserId: post.toUserId,
          });
          if (unlikeRes.capped) break;
          const stop = checkImmediateStop(unlikeRes.res, unlikeRes.payload);
          if (stop) return stop;
          if (kurobbsIsSuccessCode(unlikeRes.payload)) {
            completed.unlike += 1;
          }
        }
      }
  
      // 6) Share up to remaining.share times
      for (let i = 0; i < remaining.share; i += 1) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        await paceAction();
        const shareRes = await sendForum(KUROBBS_ENDPOINTS.shareTask, {
          gameId: KUROBBS_WUWA_GAME_ID,
        });
        if (shareRes.capped) break;
        const stop = checkImmediateStop(shareRes.res, shareRes.payload);
        if (stop) return stop;
        if (kurobbsIsSuccessCode(shareRes.payload)) {
          completed.share += 1;
        }
      }
  
      const totalCompleted =
        completed.sign + completed.read + completed.like + completed.share;
      return {
        status: totalCompleted > 0 ? RUN_STATUS.SUCCESS : RUN_STATUS.FAILED,
        adapterId: KUROBBS_ADAPTER_ID,
        requestsUsed,
        cappedByBudget,
        completed,
      };
    }
  
    async function fetchDailyNotes(bridge, account) {
      const creds = kurobbsReadCredentials(bridge, account.accountId, defaultSource);
      if (!creds) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: KUROBBS_ADAPTER_ID,
          notes: [],
        };
      }
  
      if (!kurobbsIsWuwaEnabled(account)) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: KUROBBS_ADAPTER_ID,
          skipped: true,
          notes: [],
        };
      }
  
      const { errorResult, roles, errors: roleErrors } = await fetchRoles(bridge, account, creds, {
        allowCached: true,
      });
      if (errorResult) {
        return { ...errorResult, notes: [] };
      }
      if (roles.length === 0 && roleErrors.length > 0) {
        const isServerError = roleErrors.some((e) => e.httpStatus >= 500 || e.code === 500);
        return {
          status: isServerError ? RUN_STATUS.DEGRADED_WEBVIEW : RUN_STATUS.FAILED,
          adapterId: KUROBBS_ADAPTER_ID,
          ...(isServerError ? { portalUrl: KUROBBS_CHECKIN_PORTAL_URL } : {}),
          notes: [],
          errors: roleErrors,
        };
      }
  
      const nowMs = clock();
      const notes = [];
      const errors = [...roleErrors];
      let authExpired = false;
  
      for (const role of roles) {
        const reqParams = {
          gameId: KUROBBS_WUWA_GAME_ID,
          serverId: role.serverId,
          roleId: role.roleId,
        };
  
        const attemptEndpoints = [
          KUROBBS_ENDPOINTS.widgetRefresh,
          KUROBBS_ENDPOINTS.widgetGetData,
        ];
        let resolvedNote = null;
        let lastError = null;
  
        for (const endpoint of attemptEndpoints) {
          const { res, payload } = await requestForm(bridge, account, creds, endpoint, reqParams);
          const risk = kurobbsDetectRisk(res, payload, KUROBBS_CHECKIN_PORTAL_URL);
          if (risk) {
            return {
              ...risk,
              notes,
              errors: [
                ...errors,
                {
                  gameId: 'wuwa',
                  uid: role.roleId,
                  status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
                  code: risk.code,
                },
              ],
            };
          }
          if (kurobbsIsAuthExpired(res, payload)) {
            authExpired = true;
            lastError = {
              gameId: 'wuwa',
              uid: role.roleId,
              status: RUN_STATUS.NEEDS_LOGIN,
              message: payload?.msg || payload?.message || 'KuroBBS session expired',
            };
            break;
          }
          if (kurobbsIsSuccessCode(payload)) {
            const normalized = kurobbsNormalizeWidgetNote(
              account.accountId,
              role,
              payload.data,
              nowMs,
            );
            if (normalized) {
              resolvedNote = normalized;
              break;
            }
            lastError = {
              gameId: 'wuwa',
              uid: role.roleId,
              status: RUN_STATUS.DEGRADED_WEBVIEW,
              message: 'malformed widget payload',
            };
            break;
          }
          lastError = {
            gameId: 'wuwa',
            uid: role.roleId,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
            code:
              payload && payload.code !== undefined && Number.isFinite(Number(payload.code))
                ? Number(payload.code)
                : null,
            message: payload?.msg || payload?.message || 'daily note failed',
          };
        }
  
        if (resolvedNote) {
          notes.push(resolvedNote);
        } else if (lastError) {
          errors.push(lastError);
        }
        if (authExpired) {
          break;
        }
      }
  
      if (notes.length === 0 && authExpired) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: KUROBBS_ADAPTER_ID,
          notes,
          errors,
        };
      }
      if (notes.length === 0 && errors.length > 0) {
        return {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: KUROBBS_ADAPTER_ID,
          portalUrl: KUROBBS_CHECKIN_PORTAL_URL,
          notes: [],
          errors,
        };
      }
  
      const result = {
        status: RUN_STATUS.SUCCESS,
        adapterId: KUROBBS_ADAPTER_ID,
        notes,
      };
      if (errors.length > 0) {
        result.errors = errors;
      }
      return result;
    }
  
    return Object.freeze({
      id: KUROBBS_ADAPTER_ID,
      region: 'cn',
      nameZh: '库街区',
      supportedGames: Object.freeze(['wuwa']),
      mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
      allowedHosts: KUROBBS_ALLOWED_HOSTS,
      loginUrl: KUROBBS_LOGIN_URL,
      checkinPortalUrl: KUROBBS_CHECKIN_PORTAL_URL,
      loginByQrOrWebView,
      inspectAccount,
      runGameCheckins,
      runForumTasks,
      fetchDailyNotes,
    });
  }

  // --- src/adapters/skland-sign.mjs ---
  function createSklandSignHeaders({
    path,
    queryOrBody = '',
    token,
    cred,
    timestamp,
    platform = '3',
    vName = '1.0.0',
    dId = '',
  } = {}) {
    if (typeof path !== 'string' || !path.trim()) {
      throw new TypeError('skland sign path must be a non-empty string');
    }
    if (typeof token !== 'string' || !token.trim()) {
      throw new TypeError('skland sign token must be a non-empty string');
    }
  
    const rawTs =
      timestamp !== undefined && timestamp !== null ? Number(timestamp) : Date.now() / 1000;
    if (!Number.isFinite(rawTs) || rawTs < 0) {
      throw new TypeError('skland sign timestamp must be a non-negative finite number');
    }
  
    const ts = String(Math.floor(rawTs));
    const resolvedPlatform = String(platform);
    const resolvedDid = String(dId);
    const resolvedVName = String(vName);
    const headerJson = JSON.stringify({
      platform: resolvedPlatform,
      timestamp: ts,
      dId: resolvedDid,
      vName: resolvedVName,
    });
  
    const payload = String(path) + String(queryOrBody ?? '') + ts + headerJson;
    const hmac = hmacSha256Hex(String(token), payload);
    const sign = md5Hex(hmac);
  
    const headers = {
      platform: resolvedPlatform,
      timestamp: ts,
      dId: resolvedDid,
      vName: resolvedVName,
      sign,
    };
  
    if (cred !== undefined && cred !== null && String(cred).trim() !== '') {
      headers.cred = String(cred);
    }
  
    return headers;
  }

  // --- src/adapters/skland.mjs ---
  const SKLAND_ADAPTER_ID = 'skland';
  const SKLAND_ALLOWED_HOSTS = Object.freeze([
    'zonai.skland.com',
    'as.hypergryph.com',
    'www.skland.com',
  ]);
  const SKLAND_LOGIN_URL = 'https://www.skland.com/';
  const SKLAND_PORTAL_URL = 'https://www.skland.com/';
  const SKLAND_APP_CODE = '4ca99fa6b56cc2ba';
  const SKLAND_DEFAULT_PLATFORM = '3';
  const SKLAND_DEFAULT_VNAME = '1.0.0';
  const SKLAND_DEFAULT_USER_AGENT =
    'Skland/1.21.0 (com.hypergryph.skland; build:102100065; Android 33; ) Okhttp/4.11.0';
  const SKLAND_DEFAULT_DELAY_RANGE = Object.freeze([1200, 2600]);
  const SKLAND_DEFAULT_MAX_REQUESTS = 10;
  const SKLAND_MAX_REQUESTS_CEILING = 20;
  
  const SKLAND_ENDPOINTS = Object.freeze({
    oauthGrant: 'https://as.hypergryph.com/user/oauth2/v2/grant',
    generateCred: 'https://zonai.skland.com/api/v1/user/auth/generate_cred_by_code',
    binding: 'https://zonai.skland.com/api/v1/game/player/binding',
    arknightsAttendance: 'https://zonai.skland.com/api/v1/game/attendance',
    arknightsInfo: 'https://zonai.skland.com/api/v1/game/player/info',
    endfieldAttendance: 'https://zonai.skland.com/api/v1/game/endfield/attendance',
    endfieldDetail: 'https://zonai.skland.com/api/v1/game/endfield/card/detail',
    scoreCheckin: 'https://zonai.skland.com/api/v1/score/checkin',
  });
  
  const SKLAND_GAME_BOARDS = Object.freeze({
    arknights: '1',
    endfield: '3',
  });
  
  const SKLAND_ALREADY_SIGNED_CODES = new Set([10001]);
  const SKLAND_AUTH_EXPIRED_CODES = new Set([10000, 10002]);
  const SKLAND_RISK_CODES = new Set([10003, 10004, 10010, 40300, 40301]);
  const SKLAND_RISK_MSG_RE = /geetest|captcha|滑块|人机|风控|验证码|安全验证/i;
  const SKLAND_HTTP_CHALLENGE_RE = /geetest|captcha|challenge|verify|risk|滑块|人机|风控|验证/i;
  
  function sklandParseKeyValues(source, target) {
    if (!source) return;
    if (typeof source === 'string') {
      for (const part of source.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const key = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        if (key && value && !(key in target)) {
          target[key] = value;
        }
      }
      return;
    }
    if (Array.isArray(source)) {
      for (const item of source) {
        if (item && typeof item === 'object' && item.name && item.value !== undefined) {
          const key = String(item.name).trim();
          const value = String(item.value).trim();
          if (key && value && !(key in target)) {
            target[key] = value;
          }
        }
      }
      return;
    }
    if (typeof source === 'object') {
      for (const [k, v] of Object.entries(source)) {
        if (typeof v === 'string' || typeof v === 'number') {
          const value = String(v).trim();
          if (k && value && !(k in target)) {
            target[k] = value;
          }
        }
      }
    }
  }
  
  function sklandExtractCredFields(raw) {
    const bag = {};
    if (!raw || typeof raw !== 'object') {
      return bag;
    }
    sklandParseKeyValues(raw, bag);
    sklandParseKeyValues(raw.tokens, bag);
    sklandParseKeyValues(raw.capturedTokens, bag);
    sklandParseKeyValues(raw.localStorage, bag);
    sklandParseKeyValues(raw.cookie, bag);
    sklandParseKeyValues(raw.cookies, bag);
    if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object') {
      for (const hostCookies of Object.values(raw.cookiesByHost)) {
        sklandParseKeyValues(hostCookies, bag);
      }
    }
    return bag;
  }
  
  function sklandHasNonEmptyValue(value) {
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === 'object') return Object.keys(value).length > 0;
    return false;
  }
  
  function sklandHasNonEmptyCookiesByHost(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    return Object.values(value).some(sklandHasNonEmptyValue);
  }
  
  function sklandRedactSecrets(text, secrets = []) {
    let out = String(text ?? '');
    for (const secret of secrets) {
      if (typeof secret === 'string' && secret.trim().length > 0) {
        out = out.split(secret).join('[redacted]');
      }
    }
    return out;
  }
  
  function sklandReadVaultRecord(bridge, accountId) {
    if (typeof bridge?.vault?.get !== 'function') {
      return null;
    }
    const raw = bridge.vault.get(SKLAND_ADAPTER_ID, accountId);
    return raw && typeof raw === 'object' ? raw : null;
  }
  
  // Web storage can contain a JSON-encoded string. An object or a placeholder
  // is not a valid login and must never be submitted as one.
  function storedString(raw) {
    let value = String(raw ?? '').trim();
    if (value.startsWith('"')) {
      try { value = JSON.parse(value).trim(); } catch { return ''; }
    }
    return /^(?:null$|undefined$|\{|\[)/i.test(value) ? '' : value;
  }
  
  function sklandUnpackJsonField(raw, fieldNames) {
    const direct = storedString(raw);
    if (direct) return direct;
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(raw);
        const nested = obj?.data && typeof obj.data === 'object' ? obj.data : obj;
        for (const f of fieldNames) {
          const cand = storedString(obj?.[f] ?? nested?.[f]);
          if (cand) return cand;
        }
      } catch {}
    }
    return '';
  }

  function sklandExtractAuthFromBag(bag) {
    const cred =
      sklandUnpackJsonField(bag.cred, ['cred', 'value']) ||
      sklandUnpackJsonField(bag.SK_OAUTH_CRED_KEY, ['cred', 'value']);
    const token =
      sklandUnpackJsonField(bag.token, ['token', 'value']) ||
      sklandUnpackJsonField(bag.signToken, ['signToken', 'token', 'value']) ||
      sklandUnpackJsonField(bag.SK_TOKEN_CACHE_KEY, ['token', 'value']) ||
      sklandUnpackJsonField(bag.SK_OAUTH_CRED_KEY, ['token']);
    const hgToken =
      sklandUnpackJsonField(bag.hgToken, ['hgToken', 'token', 'content']) ||
      sklandUnpackJsonField(bag.oauthToken, ['oauthToken', 'token', 'content']) ||
      sklandUnpackJsonField(bag.HG_INFO_KEY, ['token', 'hgToken', 'content']) ||
      sklandUnpackJsonField(bag.ACCOUNT_TOKEN, ['token', 'hgToken', 'content']);
    const dId = String(bag.dId || bag.did || '').trim();
    const platform = String(bag.platform || SKLAND_DEFAULT_PLATFORM).trim() || SKLAND_DEFAULT_PLATFORM;
    const vName = String(bag.vName || SKLAND_DEFAULT_VNAME).trim() || SKLAND_DEFAULT_VNAME;
    return { cred, token, hgToken, dId, platform, vName };
  }
  
  function sklandParseJson(res) {
    if (res === null || res === undefined) return null;
    if (typeof res === 'string') {
      try {
        return JSON.parse(res);
      } catch {
        return null;
      }
    }
    if (typeof res !== 'object') return null;
    if (res.json && typeof res.json === 'object') return res.json;
    if (typeof res.text === 'string' && res.text.trim()) {
      try {
        return JSON.parse(res.text);
      } catch {
        return null;
      }
    }
    if (typeof res.body === 'string' && res.body.trim()) {
      try {
        return JSON.parse(res.body);
      } catch {
        return null;
      }
    }
    if (res.body && typeof res.body === 'object') return res.body;
    if (typeof res.code === 'number' || typeof res.status === 'number') return res;
    return null;
  }
  
  function sklandExtractVerifyUrl(payload, fallbackVerifyUrl = SKLAND_PORTAL_URL) {
    const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
    const candidates = [data.verifyUrl, payload?.verifyUrl, data.verify_url, payload?.verify_url];
    for (const url of candidates) {
      if (typeof url !== 'string' || !url.trim()) continue;
      try {
        const safeUrl = assertAllowedHost(
          { id: SKLAND_ADAPTER_ID, allowedHosts: SKLAND_ALLOWED_HOSTS },
          url.trim(),
        );
        const parsed = new URL(safeUrl);
        if (parsed.username || parsed.password) continue;
        return safeUrl;
      } catch {
        continue;
      }
    }
    return fallbackVerifyUrl;
  }
  
  function sklandDetectRisk(res, payload, fallbackVerifyUrl = SKLAND_PORTAL_URL, secrets = []) {
    const obj = payload && typeof payload === 'object' ? payload : {};
    const data = obj.data && typeof obj.data === 'object' ? obj.data : {};
    const httpStatus = Number(res?.status);
    const hasCode = obj.code !== undefined && obj.code !== null && obj.code !== '';
    const code = hasCode ? Number(obj.code) : Number.NaN;
    const msg = sklandRedactSecrets(obj.msg ?? obj.message ?? '', secrets);
    const rawText = typeof res?.text === 'string' ? res.text : '';
    const rawBody = typeof res?.body === 'string' ? res.body : '';
    const riskCode = data.riskCode ?? obj.riskCode ?? data.risk_code ?? obj.risk_code;
    const hasRiskCode =
      riskCode !== undefined && riskCode !== null && riskCode !== '' && Number(riskCode) !== 0;
    const isRiskFlag =
      data.isRisk === true || obj.isRisk === true || data.is_risk === true || obj.is_risk === true;
    const hasChallengeField = Boolean(
      data.geetest ||
        obj.geetest ||
        data.captcha ||
        obj.captcha ||
        (typeof data.verifyUrl === 'string' && data.verifyUrl.trim()) ||
        (typeof obj.verifyUrl === 'string' && obj.verifyUrl.trim()) ||
        (typeof data.verify_url === 'string' && data.verify_url.trim()) ||
        (typeof obj.verify_url === 'string' && obj.verify_url.trim()),
    );
    const isRiskCode = Number.isFinite(code) && SKLAND_RISK_CODES.has(code);
    const isRiskMsg = SKLAND_RISK_MSG_RE.test(msg);
    const isHttpChallenge =
      (httpStatus === 403 || httpStatus === 429) &&
      (SKLAND_HTTP_CHALLENGE_RE.test(msg) ||
        SKLAND_HTTP_CHALLENGE_RE.test(rawText) ||
        SKLAND_HTTP_CHALLENGE_RE.test(rawBody));
  
    if (isRiskCode || isRiskFlag || hasRiskCode || hasChallengeField || isRiskMsg || isHttpChallenge) {
      return {
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        adapterId: SKLAND_ADAPTER_ID,
        humanVerifyUrl: sklandExtractVerifyUrl(obj, fallbackVerifyUrl),
        code: Number.isFinite(code) ? code : Number.isFinite(httpStatus) ? httpStatus : null,
        message: msg || 'risk verification required',
      };
    }
    return null;
  }
  
  function sklandIsAuthExpired(res, payload) {
    if (Number(res?.status) === 401) return true;
    const rawCode = payload?.code;
    if (rawCode === undefined || rawCode === null || rawCode === '') return false;
    return SKLAND_AUTH_EXPIRED_CODES.has(Number(rawCode));
  }
  
  function sklandIsOauthSuccess(payload) {
    if (!payload || typeof payload !== 'object') return false;
    if (payload.status !== undefined && payload.status !== null && payload.status !== '') {
      return Number(payload.status) === 0;
    }
    if (payload.code !== undefined && payload.code !== null && payload.code !== '') {
      return Number(payload.code) === 0;
    }
    return false;
  }
  
  function sklandIsSuccessCode(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const rawCode = payload.code;
    if (rawCode === undefined || rawCode === null || rawCode === '') return false;
    return Number(rawCode) === 0;
  }
  
  function sklandHasNumericCode(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const rawCode = payload.code;
    if (rawCode === undefined || rawCode === null || rawCode === '') return false;
    return Number.isFinite(Number(rawCode));
  }
  
  function sklandIsAlreadySigned(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const rawCode = payload.code;
    const code =
      rawCode !== undefined && rawCode !== null && rawCode !== '' ? Number(rawCode) : Number.NaN;
    const msg = String(payload.msg ?? payload.message ?? '');
    return (
      (Number.isFinite(code) && SKLAND_ALREADY_SIGNED_CODES.has(code)) ||
      msg.includes('已签到') ||
      msg.includes('请勿重复签到')
    );
  }
  
  function sklandIsServerOrDriftError(res, payload, networkError) {
    if (networkError) return true;
    const httpStatus = Number(res?.status);
    if (Number.isFinite(httpStatus) && (httpStatus >= 500 || httpStatus === 404)) {
      return true;
    }
    return !sklandHasNumericCode(payload);
  }
  
  function sklandDetectChannel(item) {
    if (item?.channel === 'bilibili') return 'bilibili';
    if (String(item?.channelMasterId ?? '') === '2') return 'bilibili';
    if (String(item?.channelMasterId ?? '') === '1') return 'official';
    const label = `${String(item?.channelName ?? '')} ${String(item?.serverName ?? '')} ${String(item?.serverId ?? '')}`;
    if (/bilibili|b服|b站/i.test(label)) {
      return 'bilibili';
    }
    return 'official';
  }
  
  function sklandNormalizeBindingRoles(appCode, binding) {
    if (!binding || typeof binding !== 'object') return [];
    const channel = sklandDetectChannel(binding);
    const channelServer = String(binding.serverId ?? binding.channelMasterId ?? '1').trim() || '1';
    const channelName = String(binding.channelName ?? binding.serverName ?? '');
    const numericGameId = appCode === 'endfield' ? 3 : 1;
  
    if (Array.isArray(binding.roles) && binding.roles.length > 0) {
      const out = [];
      for (const r of binding.roles) {
        if (!r || typeof r !== 'object') continue;
        const roleId = String(r.roleId ?? r.uid ?? binding.uid ?? '').trim();
        if (!roleId) continue;
        const serverId = String(r.serverId ?? channelServer).trim() || '1';
        const nickname = String(
          r.nickname ?? r.nickName ?? r.roleName ?? binding.nickName ?? binding.nickname ?? '',
        );
        out.push({
          gameId: appCode,
          appCode,
          numericGameId,
          uid: roleId,
          roleId,
          nickname,
          serverId,
          serverName: String(r.serverName ?? channelName),
          level: Number(r.level ?? binding.level ?? 0),
          channel,
        });
      }
      return out;
    }
  
    const uid = String(binding.uid ?? binding.roleId ?? '').trim();
    if (!uid) return [];
    return [
      {
        gameId: appCode,
        appCode,
        numericGameId,
        uid,
        roleId: uid,
        nickname: String(binding.nickName ?? binding.nickname ?? binding.roleName ?? ''),
        serverId: channelServer,
        serverName: channelName,
        level: Number(binding.level ?? 0),
        channel,
      },
    ];
  }
  
  function sklandExtractRoles(payload) {
    const list = Array.isArray(payload?.data?.list) ? payload.data.list : [];
    const roles = [];
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      const appCode = String(entry.appCode ?? '').trim();
      if (appCode !== 'arknights' && appCode !== 'endfield') continue;
      if (Array.isArray(entry.bindingList)) {
        for (const binding of entry.bindingList) {
          roles.push(...sklandNormalizeBindingRoles(appCode, binding));
        }
      } else {
        roles.push(...sklandNormalizeBindingRoles(appCode, entry));
      }
    }
    return roles;
  }
  
  function sklandCachedRoles(account) {
    if (!Array.isArray(account?.roles) || account.roles.length === 0) {
      return [];
    }
    const out = [];
    for (const item of account.roles) {
      if (!item || typeof item !== 'object') continue;
      const appCode = String(item.gameId ?? item.appCode ?? '').trim();
      if (appCode !== 'arknights' && appCode !== 'endfield') continue;
      out.push(...sklandNormalizeBindingRoles(appCode, item));
    }
    return out;
  }
  
  function sklandFilterRolesByEnabledGames(roles, account) {
    if (!Array.isArray(account?.enabledGames) || account.enabledGames.length === 0) {
      return roles;
    }
    return roles.filter((role) => account.enabledGames.includes(role.gameId));
  }
  
  function sklandTargetForumBoards(account) {
    if (!Array.isArray(account?.enabledGames) || account.enabledGames.length === 0) {
      return [
        { gameId: 'arknights', boardId: SKLAND_GAME_BOARDS.arknights },
        { gameId: 'endfield', boardId: SKLAND_GAME_BOARDS.endfield },
      ];
    }
    const seen = new Set();
    const boards = [];
    for (const gameId of account.enabledGames) {
      const boardId = SKLAND_GAME_BOARDS[gameId];
      if (boardId && !seen.has(gameId)) {
        seen.add(gameId);
        boards.push({ gameId, boardId });
      }
    }
    return boards;
  }
  
  function sklandResolveDelayMs(delayRange, random) {
    const rawMin = Number(delayRange?.[0] ?? SKLAND_DEFAULT_DELAY_RANGE[0]);
    const rawMax = Number(delayRange?.[1] ?? SKLAND_DEFAULT_DELAY_RANGE[1]);
    const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
    const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
    if (max <= min) return Math.round(min);
    const rawR = Number(random());
    const r = Number.isFinite(rawR) ? Math.max(0, Math.min(1, rawR)) : 0.5;
    return Math.round(min + r * (max - min));
  }
  
  function sklandParseOptionalNumber(value) {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  
  function sklandResolveRealtimeStamina({
    nowMs,
    rawCurrent,
    max,
    recoverySecPerPt,
    rawCompleteRecoveryTs,
    rawLastAddTs,
  }) {
    const baseCurrent = Math.max(0, rawCurrent);
    if (baseCurrent >= max) {
      return { current: baseCurrent, fullAtIso: null };
    }

    const completeTs = sklandParseOptionalNumber(rawCompleteRecoveryTs);
    if (completeTs !== null && completeTs > 0) {
      const tsMs = completeTs > 1e12 ? completeTs : completeTs * 1000;
      if (tsMs <= nowMs) {
        return { current: max, fullAtIso: null };
      }
      const remainingSec = Math.max(0, (tsMs - nowMs) / 1000);
      const missingPts =
        recoverySecPerPt > 0
          ? Math.ceil(remainingSec / recoverySecPerPt)
          : Math.max(0, max - baseCurrent);
      const realtimeCurrent = Math.max(baseCurrent, Math.min(max, max - missingPts));
      return {
        current: realtimeCurrent,
        fullAtIso: realtimeCurrent >= max ? null : new Date(tsMs).toISOString(),
      };
    }

    const lastAddTs = sklandParseOptionalNumber(rawLastAddTs);
    if (lastAddTs !== null && lastAddTs > 0) {
      const addMs = lastAddTs > 1e12 ? lastAddTs : lastAddTs * 1000;
      if (addMs <= nowMs && recoverySecPerPt > 0) {
        const elapsedSec = Math.max(0, Math.floor((nowMs - addMs) / 1000));
        const gained = Math.floor(elapsedSec / recoverySecPerPt);
        const realtimeCurrent = Math.min(max, baseCurrent + gained);
        if (realtimeCurrent >= max) {
          return { current: max, fullAtIso: null };
        }
        const remSec = Math.max(0, (max - baseCurrent) * recoverySecPerPt - elapsedSec);
        return {
          current: realtimeCurrent,
          fullAtIso: remSec === 0 ? null : new Date(nowMs + remSec * 1000).toISOString(),
        };
      }
    }

    if (completeTs === -1) {
      return { current: Math.max(baseCurrent, max), fullAtIso: null };
    }

    const remainingPts = Math.max(0, max - baseCurrent);
    return {
      current: baseCurrent,
      fullAtIso:
        remainingPts === 0
          ? null
          : new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString(),
    };
  }

  function sklandNormalizeArknightsNote(accountId, role, data, nowMs) {
    if (!data || typeof data !== 'object') return null;
    const status = data.status && typeof data.status === 'object' ? data.status : null;
    const ap = status?.ap && typeof status.ap === 'object' ? status.ap : null;
    const parsedCurrent = sklandParseOptionalNumber(ap?.current);
    if (parsedCurrent === null) return null;

    const rule = DEFAULT_STAMINA_RULES.arknights;
    const parsedMax = sklandParseOptionalNumber(ap?.max);
    const max = parsedMax !== null && parsedMax > 0 ? parsedMax : rule.max;
    const resolvedAp = sklandResolveRealtimeStamina({
      nowMs,
      rawCurrent: parsedCurrent,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      rawCompleteRecoveryTs: ap?.completeRecoveryTime,
      rawLastAddTs: ap?.lastApAddTime,
    });

    const stamina = {
      label: rule.label,
      current: resolvedAp.current,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      fullAtIso: resolvedAp.fullAtIso,
    };
  
    const dailyObj = data.routine?.daily && typeof data.routine.daily === 'object'
      ? data.routine.daily
      : {};
    const dailyCur = Math.max(0, sklandParseOptionalNumber(dailyObj.current) ?? 0);
    const dailyMax = Math.max(0, sklandParseOptionalNumber(dailyObj.total ?? dailyObj.max) ?? 0);
  
    const note = {
      accountId,
      gameId: 'arknights',
      uid: String(role.uid),
      nickname: String(status.name ?? role.nickname ?? ''),
      stamina,
      dailies: {
        label: '日常任务',
        current: dailyCur,
        max: dailyMax,
        claimed: dailyMax > 0 && dailyCur >= dailyMax,
      },
      extras: [],
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'api',
    };
  
    const campaignReward = data.campaign?.reward;
    if (campaignReward && typeof campaignReward === 'object') {
      const cCur = sklandParseOptionalNumber(campaignReward.current);
      const cTotal = sklandParseOptionalNumber(campaignReward.total);
      if (cCur !== null && cTotal !== null && cTotal > 0) {
        note.weeklyBosses = {
          label: '剿灭作战',
          remaining: Math.max(0, cTotal - cCur),
          max: cTotal,
        };
      }
    }
  
    const labor = data.building?.labor;
    if (labor && typeof labor === 'object') {
      const lVal = sklandParseOptionalNumber(labor.value);
      const lMax = sklandParseOptionalNumber(labor.maxValue);
      if (lVal !== null && lMax !== null) {
        let realLabor = Math.max(0, lVal);
        const lastUpd = sklandParseOptionalNumber(labor.lastUpdateTime);
        const remSecs = sklandParseOptionalNumber(labor.remainSecs);
        if (realLabor < lMax && lastUpd !== null && lastUpd > 0) {
          const updMs = lastUpd > 1e12 ? lastUpd : lastUpd * 1000;
          if (remSecs !== null && remSecs >= 0) {
            const fullLaborMs = updMs + remSecs * 1000;
            if (fullLaborMs <= nowMs || remSecs === 0) {
              realLabor = lMax;
            } else if (updMs < nowMs && lMax > realLabor) {
              const secPerDrone = remSecs / (lMax - realLabor);
              if (secPerDrone > 0) {
                const gained = Math.floor((nowMs - updMs) / 1000 / secPerDrone);
                realLabor = Math.min(lMax, realLabor + Math.max(0, gained));
              }
            }
          }
        }
        note.extras.push({
          label: '基建无人机',
          valueText: `${realLabor}/${lMax}`,
          status: lMax > 0 && realLabor >= lMax ? 'warn' : 'ok',
        });
      }
    }
  
    if (Array.isArray(data.building?.tiredChars)) {
      const tiredCount = data.building.tiredChars.length;
      note.extras.push({
        label: '干员疲劳',
        valueText: String(tiredCount),
        status: tiredCount > 0 ? 'warn' : 'ok',
      });
    }
  
    const weeklyObj = data.routine?.weekly;
    if (weeklyObj && typeof weeklyObj === 'object') {
      const wCur = sklandParseOptionalNumber(weeklyObj.current);
      const wTotal = sklandParseOptionalNumber(weeklyObj.total ?? weeklyObj.max);
      if (wCur !== null && wTotal !== null) {
        note.extras.push({
          label: '周常任务',
          valueText: `${wCur}/${wTotal}`,
          status: wTotal > 0 && wCur >= wTotal ? 'done' : 'ok',
        });
      }
    }
  
    if (Array.isArray(data.recruit)) {
      const readyCount = data.recruit.filter((slot) => {
        if (!slot || typeof slot !== 'object') return false;
        if (Number(slot.state) === 3) return true;
        const finishTs = sklandParseOptionalNumber(slot.finishTs);
        if (finishTs !== null && finishTs > 0) {
          const ms = finishTs > 1e12 ? finishTs : finishTs * 1000;
          return ms <= nowMs;
        }
        return false;
      }).length;
      note.extras.push({
        label: '公开招募',
        valueText: String(readyCount),
        status: readyCount > 0 ? 'warn' : 'ok',
      });
    }
  
    return note;
  }
  
  function sklandNormalizeEndfieldNote(accountId, role, data, nowMs) {
    if (!data || typeof data !== 'object') return null;
    const detail = data.detail && typeof data.detail === 'object' ? data.detail : data;
    const dungeon = detail.dungeon && typeof detail.dungeon === 'object' ? detail.dungeon : null;
    const fallbackStamina =
      detail.stamina && typeof detail.stamina === 'object'
        ? detail.stamina
        : detail.status?.ap && typeof detail.status.ap === 'object'
          ? detail.status.ap
          : null;
  
    const parsedCurrent = dungeon
      ? sklandParseOptionalNumber(dungeon.curStamina ?? dungeon.current)
      : sklandParseOptionalNumber(fallbackStamina?.current ?? fallbackStamina?.curStamina);
    if (parsedCurrent === null) return null;
  
    const rule = DEFAULT_STAMINA_RULES.endfield;
    const parsedMax = dungeon
      ? sklandParseOptionalNumber(dungeon.maxStamina ?? dungeon.max)
      : sklandParseOptionalNumber(fallbackStamina?.max ?? fallbackStamina?.maxStamina);
    const max = parsedMax !== null && parsedMax > 0 ? parsedMax : rule.max;
    const recoveryTs = dungeon
      ? (dungeon.maxTs ?? dungeon.completeRecoveryTime)
      : (fallbackStamina?.completeRecoveryTime ?? fallbackStamina?.maxTs);
    const lastAddTs = dungeon
      ? (dungeon.lastRecoveryTime ?? dungeon.lastUpdateTime)
      : (fallbackStamina?.lastApAddTime ?? fallbackStamina?.lastUpdateTime);
    const resolvedStamina = sklandResolveRealtimeStamina({
      nowMs,
      rawCurrent: parsedCurrent,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      rawCompleteRecoveryTs: recoveryTs,
      rawLastAddTs: lastAddTs,
    });

    const stamina = {
      label: rule.label,
      current: resolvedStamina.current,
      max,
      recoverySecPerPt: rule.recoverySecPerPt,
      fullAtIso: resolvedStamina.fullAtIso,
    };
  
    const dailyObj =
      detail.dailyMission && typeof detail.dailyMission === 'object'
        ? detail.dailyMission
        : detail.routine?.daily && typeof detail.routine.daily === 'object'
          ? detail.routine.daily
          : {};
    const dailyCur = Math.max(
      0,
      sklandParseOptionalNumber(dailyObj.dailyActivation ?? dailyObj.current) ?? 0,
    );
    const dailyMax = Math.max(
      0,
      sklandParseOptionalNumber(dailyObj.maxDailyActivation ?? dailyObj.total ?? dailyObj.max) ?? 0,
    );
  
    const note = {
      accountId,
      gameId: 'endfield',
      uid: String(role.roleId),
      nickname: String(detail.base?.name ?? detail.status?.name ?? role.nickname ?? ''),
      stamina,
      dailies: {
        label: '日常任务',
        current: dailyCur,
        max: dailyMax,
        claimed: dailyMax > 0 && dailyCur >= dailyMax,
      },
      extras: [],
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'api',
    };
  
    const weeklyObj = detail.weeklyBosses ?? detail.weekly;
    if (weeklyObj && typeof weeklyObj === 'object') {
      const wMax = sklandParseOptionalNumber(weeklyObj.max ?? weeklyObj.total);
      const wRem = sklandParseOptionalNumber(weeklyObj.remaining);
      const wCur = sklandParseOptionalNumber(weeklyObj.current);
      if (wMax !== null && wMax > 0) {
        const remaining =
          wRem !== null ? Math.max(0, wRem) : wCur !== null ? Math.max(0, wMax - wCur) : null;
        if (remaining !== null) {
          note.weeklyBosses = {
            label: '周常首领',
            remaining,
            max: wMax,
          };
        }
      }
    }
  
    const bp = detail.bpSystem;
    if (bp && typeof bp === 'object') {
      const bpCur = sklandParseOptionalNumber(bp.curLevel ?? bp.current);
      const bpMax = sklandParseOptionalNumber(bp.maxLevel ?? bp.total);
      if (bpCur !== null && bpMax !== null) {
        note.extras.push({
          label: '通行证',
          valueText: `${bpCur}/${bpMax}`,
          status: bpMax > 0 && bpCur >= bpMax ? 'done' : 'ok',
        });
      }
    }
  
    return note;
  }
  
  function sklandAddUnique(list, item) {
    if (!list.includes(item)) {
      list.push(item);
    }
  }
  
  function createSklandAdapter(opts = {}) {
    const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
    const random = typeof opts.random === 'function' ? opts.random : Math.random;
    const defaultSleep =
      typeof opts.sleep === 'function'
        ? opts.sleep
        : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const delayRange = Array.isArray(opts.delayRange)
      ? opts.delayRange
      : SKLAND_DEFAULT_DELAY_RANGE;
    const rawMaxReq = Number(opts.maxRequestsPerRun);
    const maxRequestsPerRun =
      Number.isFinite(rawMaxReq) && rawMaxReq >= 1
        ? Math.min(SKLAND_MAX_REQUESTS_CEILING, Math.floor(rawMaxReq))
        : SKLAND_DEFAULT_MAX_REQUESTS;
    const userAgent =
      typeof opts.userAgent === 'string' && opts.userAgent.trim()
        ? opts.userAgent.trim()
        : SKLAND_DEFAULT_USER_AGENT;
  
    async function requestJsonRaw(bridge, account, { url, method = 'GET', headers = {}, body = undefined }) {
      const req = {
        url,
        method,
        headers,
        accountId: account.accountId,
      };
      if (body !== undefined) {
        req.body = body;
      }
      try {
        const res = await bridge.http.request(req);
        if (!res || Number(res.status) === 0) throw new Error('Network unavailable');
        return { res, payload: sklandParseJson(res), networkError: null };
      } catch (err) {
        if (err?.name === 'HostNotAllowedError') {
          throw err;
        }
        return { res: null, payload: null, networkError: err };
      }
    }
  
    async function signedRequest(
      bridge,
      account,
      creds,
      { url, method = 'GET', bodyObj = null, extraHeaders = {}, _retriedAuth = false },
    ) {
      const parsed = new URL(url);
      const queryStr = parsed.search.startsWith('?') ? parsed.search.slice(1) : parsed.search;
      const isGet = method.toUpperCase() === 'GET';
      const bodyStr =
        isGet || bodyObj === null
          ? ''
          : typeof bodyObj === 'string'
            ? bodyObj
            : JSON.stringify(bodyObj);
      const queryOrBody = isGet ? queryStr : bodyStr;

      const signHeaders = createSklandSignHeaders({
        path: parsed.pathname,
        queryOrBody,
        token: creds.token,
        cred: creds.cred,
        timestamp: Math.floor(clock() / 1000),
        platform: creds.platform,
        vName: creds.vName,
        dId: creds.dId,
      });

      const headers = {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': userAgent,
        ...(!isGet && bodyStr ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}),
        ...signHeaders,
        ...extraHeaders,
      };

      const first = await requestJsonRaw(bridge, account, {
        url,
        method,
        headers,
        body: isGet || bodyObj === null ? undefined : bodyStr,
      });
      if (
        !_retriedAuth &&
        !first.networkError &&
        sklandIsAuthExpired(first.res, first.payload) &&
        creds?.hgToken
      ) {
        const refreshed = await resolveCredentials(bridge, account, { forceRefresh: true });
        if (refreshed?.creds) {
          Object.assign(creds, refreshed.creds);
          return signedRequest(bridge, account, creds, {
            url,
            method,
            bodyObj,
            extraHeaders,
            _retriedAuth: true,
          });
        }
      }
      return first;
    }
  
    async function resolveCredentials(bridge, account, { forceRefresh = false } = {}) {
      const existingObj = sklandReadVaultRecord(bridge, account.accountId);
      if (!existingObj) {
        return {
          creds: null,
          errorResult: {
            ...loginFailure('local'),
            adapterId: SKLAND_ADAPTER_ID,
            message: 'missing Skland credentials',
          },
        };
      }
  
      const bag = sklandExtractCredFields(existingObj);
      const auth = sklandExtractAuthFromBag(bag);
      if (!forceRefresh && auth.cred && auth.token) {
        return { creds: auth, errorResult: null };
      }
      if (!auth.hgToken) {
        return {
          creds: null,
          errorResult: {
            ...loginFailure('local'),
            adapterId: SKLAND_ADAPTER_ID,
            message: 'missing Skland credentials',
          },
        };
      }
  
      const secrets = [auth.hgToken];
  
      // Step 1: Exchange Hypergryph OAuth token -> oauth code
      const grantRes = await requestJsonRaw(bridge, account, {
        url: SKLAND_ENDPOINTS.oauthGrant,
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/json; charset=UTF-8',
          'User-Agent': userAgent,
        },
        body: JSON.stringify({
          appCode: SKLAND_APP_CODE,
          token: auth.hgToken,
          type: 0,
        }),
      });
  
      if (grantRes.networkError) {
        return {
          creds: null,
          errorResult: {
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            adapterId: SKLAND_ADAPTER_ID,
            portalUrl: SKLAND_PORTAL_URL,
            message: sklandRedactSecrets(grantRes.networkError.message || 'oauth grant network error', secrets),
          },
        };
      }
  
      const grantRisk = sklandDetectRisk(grantRes.res, grantRes.payload, SKLAND_PORTAL_URL, secrets);
      if (grantRisk) {
        return { creds: null, errorResult: grantRisk };
      }
  
      const grantHttpStatus = Number(grantRes.res?.status);
      if (sklandIsAuthExpired(grantRes.res, grantRes.payload) ||
          /invalid token|token (?:is )?expired|登录已失效|登录已过期/i.test(grantRes.payload?.msg ?? grantRes.payload?.message ?? '')) {
        return {
          creds: null,
          errorResult: {
            ...loginFailure('authorize', grantRes.res, grantRes.payload),
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              grantRes.payload?.msg || grantRes.payload?.message || 'Hypergryph token expired',
              secrets,
            ),
          },
        };
      }
      if (Number.isFinite(grantHttpStatus) && (grantHttpStatus >= 500 || grantHttpStatus === 404)) {
        return {
          creds: null,
          errorResult: {
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            adapterId: SKLAND_ADAPTER_ID,
            portalUrl: SKLAND_PORTAL_URL,
            message: 'Hypergryph oauth endpoint unavailable',
          },
        };
      }
  
      const oauthCode = String(grantRes.payload?.data?.code ?? '').trim();
      if (!sklandIsOauthSuccess(grantRes.payload) || !oauthCode) {
        return {
          creds: null,
          errorResult: {
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: SKLAND_PORTAL_URL,
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              grantRes.payload?.msg || grantRes.payload?.message || 'Hypergryph oauth grant failed',
              secrets,
            ),
          },
        };
      }
  
      secrets.push(oauthCode);
  
      // Step 2: Exchange oauth code -> Skland cred + token
      const credRes = await requestJsonRaw(bridge, account, {
        url: SKLAND_ENDPOINTS.generateCred,
        method: 'POST',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'Content-Type': 'application/json; charset=UTF-8',
          'User-Agent': userAgent,
        },
        body: JSON.stringify({ code: oauthCode, kind: 1 }),
      });
  
      if (credRes.networkError) {
        return {
          creds: null,
          errorResult: {
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            adapterId: SKLAND_ADAPTER_ID,
            portalUrl: SKLAND_PORTAL_URL,
            message: sklandRedactSecrets(credRes.networkError.message || 'cred exchange network error', secrets),
          },
        };
      }
  
      const credRisk = sklandDetectRisk(credRes.res, credRes.payload, SKLAND_PORTAL_URL, secrets);
      if (credRisk) {
        return { creds: null, errorResult: credRisk };
      }
      if (sklandIsAuthExpired(credRes.res, credRes.payload)) {
        return {
          creds: null,
          errorResult: {
            ...loginFailure('authorize', credRes.res, credRes.payload),
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              credRes.payload?.msg || credRes.payload?.message || 'Skland cred exchange unauthorized',
              secrets,
            ),
          },
        };
      }
      if (sklandIsServerOrDriftError(credRes.res, credRes.payload, null)) {
        return {
          creds: null,
          errorResult: {
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            adapterId: SKLAND_ADAPTER_ID,
            portalUrl: SKLAND_PORTAL_URL,
            message: 'Skland cred exchange unavailable',
          },
        };
      }
  
      const cred = String(credRes.payload?.data?.cred ?? '').trim();
      const token = String(credRes.payload?.data?.token ?? '').trim();
      if (!sklandIsSuccessCode(credRes.payload) || !cred || !token) {
        return {
          creds: null,
          errorResult: {
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: SKLAND_PORTAL_URL,
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              credRes.payload?.msg || credRes.payload?.message || 'Skland cred exchange failed',
              [...secrets, cred, token],
            ),
          },
        };
      }
  
      // Step 3: Persist merged cred + token back to vault without overwriting existing non-empty fields
      if (typeof bridge?.vault?.set === 'function') {
        const merged = { ...existingObj, cred, token };
        bridge.vault.set(SKLAND_ADAPTER_ID, account.accountId, merged);
      }
  
      return {
        creds: {
          cred,
          token,
          hgToken: auth.hgToken,
          dId: auth.dId,
          platform: auth.platform,
          vName: auth.vName,
        },
        errorResult: null,
      };
    }
  
    async function fetchRoles(bridge, account, creds, { allowCached = false, _retried = false } = {}) {
      if (allowCached) {
        const cached = sklandCachedRoles(account);
        if (cached.length > 0) {
          return { errorResult: null, roles: cached, errors: [], isServerError: false };
        }
      }
  
      const secrets = [creds.cred, creds.token, creds.hgToken];
      const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
        url: SKLAND_ENDPOINTS.binding,
        method: 'GET',
      });
  
      if (networkError) {
        return {
          errorResult: null,
          roles: [],
          isServerError: true,
          errors: [
            {
              status: RUN_STATUS.DEGRADED_WEBVIEW,
              httpStatus: null,
              message: sklandRedactSecrets(networkError.message || 'binding lookup network error', secrets),
            },
          ],
        };
      }
  
      const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
      if (risk) {
        return { errorResult: risk, roles: [], errors: [], isServerError: false };
      }
      if (sklandIsAuthExpired(res, payload)) {
        if (!_retried && creds.hgToken) {
          const refreshed = await resolveCredentials(bridge, account, { forceRefresh: true });
          if (refreshed.creds) {
            Object.assign(creds, refreshed.creds);
            return fetchRoles(bridge, account, creds, { allowCached: false, _retried: true });
          }
        }
        return {
          errorResult: {
            ...loginFailure('roles', res, payload),
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'Skland session expired',
              secrets,
            ),
          },
          roles: [],
          errors: [],
          isServerError: false,
        };
      }
      if (sklandIsServerOrDriftError(res, payload, null) || !sklandIsSuccessCode(payload)) {
        const httpStatus = Number.isFinite(Number(res?.status)) ? Number(res.status) : null;
        return {
          errorResult: null,
          roles: [],
          isServerError:
            (httpStatus !== null && (httpStatus >= 500 || httpStatus === 404)) ||
            !sklandHasNumericCode(payload),
          errors: [
            {
              status: RUN_STATUS.FAILED,
              httpStatus,
              code: sklandParseOptionalNumber(payload?.code),
              message: sklandRedactSecrets(
                payload?.msg || payload?.message || 'binding lookup failed',
                secrets,
              ),
            },
          ],
        };
      }
  
      return { errorResult: null, roles: sklandExtractRoles(payload), errors: [], isServerError: false };
    }
  
    async function loginByQrOrWebView(bridge, account) {
      const openAuth = bridge?.interactiveWebView?.openAuth;
      if (typeof openAuth !== 'function') {
        return {
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          adapterId: SKLAND_ADAPTER_ID,
          portalUrl: SKLAND_LOGIN_URL,
        };
      }
  
      const result = await openAuth({
        adapterId: SKLAND_ADAPTER_ID,
        accountId: account.accountId,
        url: SKLAND_LOGIN_URL,
      });
  
      if (!result?.completed) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: SKLAND_ADAPTER_ID,
          completed: false,
          loginUrl: SKLAND_LOGIN_URL,
        };
      }
  
      const existingObj = sklandReadVaultRecord(bridge, account.accountId) ?? {};
      const bag = sklandExtractCredFields(result);
      const toSave = {};
  
      const cred = String(bag.cred || '').trim();
      const token = String(bag.token || '').trim();
      const hgToken = String(bag.hgToken || '').trim();
      const oauthToken = String(bag.oauthToken || '').trim();
      const skOauthKey = String(bag.SK_OAUTH_CRED_KEY || '').trim();
      const skTokenKey = String(bag.SK_TOKEN_CACHE_KEY || '').trim();
      const hgInfoKey = String(bag.HG_INFO_KEY || '').trim();
      const accountTokenKey = String(bag.ACCOUNT_TOKEN || '').trim();
      const dId = String(bag.dId || bag.did || '').trim();
      const platform = String(bag.platform || '').trim();
      const vName = String(bag.vName || '').trim();
  
      if (cred) toSave.cred = cred;
      if (token) toSave.token = token;
      if (hgToken) toSave.hgToken = hgToken;
      if (oauthToken) toSave.oauthToken = oauthToken;
      if (skOauthKey) toSave.SK_OAUTH_CRED_KEY = skOauthKey;
      if (skTokenKey) toSave.SK_TOKEN_CACHE_KEY = skTokenKey;
      if (hgInfoKey) toSave.HG_INFO_KEY = hgInfoKey;
      if (accountTokenKey) toSave.ACCOUNT_TOKEN = accountTokenKey;
      if (dId) toSave.dId = dId;
      if (platform) toSave.platform = platform;
      if (vName) toSave.vName = vName;
      if (sklandHasNonEmptyValue(result.cookies)) {
        toSave.cookies = result.cookies;
      }
      if (sklandHasNonEmptyCookiesByHost(result.cookiesByHost)) {
        toSave.cookiesByHost = result.cookiesByHost;
      }
  
      const incoming = sklandExtractAuthFromBag(toSave);
      const fresh = Boolean((incoming.cred && incoming.token) || incoming.hgToken);
      const merged = fresh ? toSave : existingObj;
      if (fresh && typeof bridge?.vault?.set === 'function') {
        bridge.vault.set(SKLAND_ADAPTER_ID, account.accountId, merged);
      }
  
      const mergedAuth = sklandExtractAuthFromBag(sklandExtractCredFields(merged));
      if ((!fresh && Object.keys(toSave).length) || !((mergedAuth.cred && mergedAuth.token) || mergedAuth.hgToken)) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: SKLAND_ADAPTER_ID,
          completed: false,
          loginUrl: SKLAND_LOGIN_URL,
        };
      }
  
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: SKLAND_ADAPTER_ID,
        completed: true,
      };
    }
  
    async function inspectAccount(bridge, account) {
      const { creds, errorResult } = await resolveCredentials(bridge, account);
      if (errorResult) {
        return { ...errorResult, roles: [] };
      }
  
      const { errorResult: roleErr, roles, errors } = await fetchRoles(bridge, account, creds);
      if (roleErr) {
        return { ...roleErr, roles };
      }
      if (roles.length === 0 && errors.length > 0) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: SKLAND_ADAPTER_ID,
          roles: [],
          errors,
        };
      }
  
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: SKLAND_ADAPTER_ID,
        roles,
      };
    }
  
    async function runGameCheckins(bridge, account) {
      const { creds, errorResult } = await resolveCredentials(bridge, account);
      if (errorResult) {
        return { ...errorResult, results: [], degradedGames: [], partialSuccess: false };
      }
  
      const {
        errorResult: roleErr,
        roles: allRoles,
        errors: roleErrors,
        isServerError,
      } = await fetchRoles(bridge, account, creds, { allowCached: true });
      if (roleErr) {
        return { ...roleErr, results: [], degradedGames: [], partialSuccess: false };
      }
      if (allRoles.length === 0) {
        if (roleErrors.length > 0) {
          return {
            status: isServerError ? RUN_STATUS.DEGRADED_WEBVIEW : RUN_STATUS.FAILED,
            adapterId: SKLAND_ADAPTER_ID,
            ...(isServerError ? { portalUrl: SKLAND_PORTAL_URL } : {}),
            results: [],
            degradedGames: [],
            partialSuccess: false,
            errors: roleErrors,
          };
        }
        return {
          status: RUN_STATUS.FAILED,
          reason: 'NO_BOUND_ROLE',
          adapterId: SKLAND_ADAPTER_ID,
          results: [],
          degradedGames: [],
          partialSuccess: false,
        };
      }
  
      const roles = sklandFilterRolesByEnabledGames(allRoles, account);
      if (roles.length === 0) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: SKLAND_ADAPTER_ID,
          skipped: true,
          results: [],
          degradedGames: [],
          partialSuccess: false,
        };
      }
  
      const secrets = [creds.cred, creds.token, creds.hgToken];
      const results = [];
      const degradedGames = [];
      const haltedGames = new Set();
      let lastRisk = null;
  
      for (const role of roles) {
        if (haltedGames.has(role.gameId)) {
          continue;
        }
  
        const isEndfield = role.gameId === 'endfield';
        const url = isEndfield
          ? SKLAND_ENDPOINTS.endfieldAttendance
          : SKLAND_ENDPOINTS.arknightsAttendance;
        const bodyObj = isEndfield
          ? { gameId: 3, uid: role.roleId, serverId: role.serverId }
          : { gameId: 1, uid: role.uid };
        const extraHeaders = isEndfield
          ? { 'sk-game-role': `3_${role.roleId}_${role.serverId}` }
          : {};
  
        const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
          url,
          method: 'POST',
          bodyObj,
          extraHeaders,
        });
  
        if (networkError) {
          sklandAddUnique(degradedGames, role.gameId);
          results.push({
            gameId: role.gameId,
            uid: role.uid,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: SKLAND_PORTAL_URL,
            message: sklandRedactSecrets(networkError.message || 'check-in network error', secrets),
          });
          continue;
        }
  
        const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
        if (risk) {
          haltedGames.add(role.gameId);
          lastRisk = risk;
          results.push({
            gameId: role.gameId,
            uid: role.uid,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
            humanVerifyUrl: risk.humanVerifyUrl,
            code: risk.code,
            message: risk.message,
          });
          continue;
        }
  
        if (sklandIsAuthExpired(res, payload)) {
          return {
            ...loginFailure('game', res, payload),
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'Skland session expired',
              secrets,
            ),
            results,
            degradedGames,
            partialSuccess: false,
          };
        }
  
        if (sklandIsServerOrDriftError(res, payload, null)) {
          sklandAddUnique(degradedGames, role.gameId);
          results.push({
            gameId: role.gameId,
            uid: role.uid,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: SKLAND_PORTAL_URL,
            httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'check-in service degraded',
              secrets,
            ),
          });
          continue;
        }
  
        if (sklandIsAlreadySigned(payload)) {
          results.push({
            gameId: role.gameId,
            uid: role.uid,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.ALREADY_DONE,
          });
        } else if (sklandIsSuccessCode(payload)) {
          results.push({
            gameId: role.gameId,
            uid: role.uid,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.SUCCESS,
          });
        } else {
          results.push({
            gameId: role.gameId,
            uid: role.uid,
            serverId: role.serverId,
            channel: role.channel,
            status: RUN_STATUS.FAILED,
            code: sklandParseOptionalNumber(payload?.code),
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'check-in failed',
              secrets,
            ),
          });
        }
      }
  
      const hasSuccessOrDone = results.some(
        (r) => r.status === RUN_STATUS.SUCCESS || r.status === RUN_STATUS.ALREADY_DONE,
      );
      const hasDegraded = degradedGames.length > 0;
      const hasFailed = results.some((r) => r.status === RUN_STATUS.FAILED);
      const hasSuccess = results.some((r) => r.status === RUN_STATUS.SUCCESS);
      const partialSuccess = hasSuccessOrDone && hasDegraded;
  
      const finalStatus = lastRisk
        ? RUN_STATUS.NEEDS_HUMAN_VERIFICATION
        : hasFailed
          ? RUN_STATUS.FAILED
          : hasDegraded
            ? RUN_STATUS.DEGRADED_WEBVIEW
            : hasSuccess
              ? RUN_STATUS.SUCCESS
              : RUN_STATUS.ALREADY_DONE;
  
      return {
        status: finalStatus,
        adapterId: SKLAND_ADAPTER_ID,
        results,
        degradedGames,
        partialSuccess,
        ...(hasDegraded ? { portalUrl: SKLAND_PORTAL_URL } : {}),
        ...(lastRisk ? { humanVerifyUrl: lastRisk.humanVerifyUrl } : {}),
      };
    }
  
    async function runForumTasks(bridge, account, ctx = {}) {
      const { creds, errorResult } = await resolveCredentials(bridge, account);
      if (errorResult) {
        return errorResult;
      }
  
      const boards = sklandTargetForumBoards(account);
      if (boards.length === 0) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: SKLAND_ADAPTER_ID,
          skipped: true,
          requestsUsed: 0,
          cappedByBudget: false,
          completed: { checkin: 0 },
          degradedGames: [],
          results: [],
        };
      }
  
      const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
      const secrets = [creds.cred, creds.token, creds.hgToken];
      const completed = { checkin: 0 };
      const degradedGames = [];
      const results = [];
      let requestsUsed = 0;
      let didAction = false;
      let cappedByBudget = false;
  
      for (const board of boards) {
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
  
        if (didAction) {
          await sleepFn(sklandResolveDelayMs(delayRange, random));
        }
        didAction = true;
        requestsUsed += 1;
  
        const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
          url: SKLAND_ENDPOINTS.scoreCheckin,
          method: 'POST',
          bodyObj: { gameId: board.boardId },
        });
  
        if (networkError) {
          sklandAddUnique(degradedGames, board.gameId);
          results.push({
            gameId: board.gameId,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: SKLAND_PORTAL_URL,
            message: sklandRedactSecrets(networkError.message || 'forum task network error', secrets),
          });
          continue;
        }
  
        const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
        if (risk) {
          return {
            ...risk,
            requestsUsed,
            cappedByBudget,
            completed,
            degradedGames,
            results,
          };
        }
  
        if (sklandIsAuthExpired(res, payload)) {
          return {
            ...loginFailure('forum', res, payload),
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'Skland session expired',
              secrets,
            ),
            requestsUsed,
            cappedByBudget,
            completed,
            degradedGames,
            results,
          };
        }
  
        if (sklandIsServerOrDriftError(res, payload, null)) {
          sklandAddUnique(degradedGames, board.gameId);
          results.push({
            gameId: board.gameId,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: SKLAND_PORTAL_URL,
            httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'forum check-in degraded',
              secrets,
            ),
          });
          continue;
        }
  
        if (sklandIsAlreadySigned(payload)) {
          completed.checkin += 1;
          results.push({ gameId: board.gameId, status: RUN_STATUS.ALREADY_DONE });
        } else if (sklandIsSuccessCode(payload)) {
          completed.checkin += 1;
          results.push({ gameId: board.gameId, status: RUN_STATUS.SUCCESS });
        } else {
          results.push({
            gameId: board.gameId,
            status: RUN_STATUS.FAILED,
            code: sklandParseOptionalNumber(payload?.code),
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'forum check-in failed',
              secrets,
            ),
          });
        }
      }
  
      const totalCompleted = completed.checkin;
      const hasFailed = results.some((r) => r.status === RUN_STATUS.FAILED);
      const hasDegraded = degradedGames.length > 0;
      const hasSuccess = results.some((r) => r.status === RUN_STATUS.SUCCESS);
      const hasAlreadyDone = results.some((r) => r.status === RUN_STATUS.ALREADY_DONE);
      const partialSuccess = totalCompleted > 0 && hasDegraded;
  
      const finalStatus =
        cappedByBudget && totalCompleted === 0 && !hasDegraded
          ? RUN_STATUS.FAILED
          : hasFailed
            ? RUN_STATUS.FAILED
            : hasDegraded
              ? RUN_STATUS.DEGRADED_WEBVIEW
              : hasSuccess
                ? RUN_STATUS.SUCCESS
                : hasAlreadyDone
                  ? RUN_STATUS.ALREADY_DONE
                  : RUN_STATUS.FAILED;
  
      return {
        status: finalStatus,
        adapterId: SKLAND_ADAPTER_ID,
        requestsUsed,
        cappedByBudget,
        completed,
        degradedGames,
        partialSuccess,
        results,
        ...(hasDegraded ? { portalUrl: SKLAND_PORTAL_URL } : {}),
      };
    }
  
    async function fetchDailyNotes(bridge, account) {
      const { creds, errorResult } = await resolveCredentials(bridge, account);
      if (errorResult) {
        return { ...errorResult, notes: [], degradedGames: [], partialSuccess: false };
      }
  
      const {
        errorResult: roleErr,
        roles: allRoles,
        errors: roleErrors,
        isServerError,
      } = await fetchRoles(bridge, account, creds, { allowCached: true });
      if (roleErr) {
        return { ...roleErr, notes: [], degradedGames: [], partialSuccess: false };
      }
      if (allRoles.length === 0) {
        if (roleErrors.length > 0) {
          return {
            status: isServerError ? RUN_STATUS.DEGRADED_WEBVIEW : RUN_STATUS.FAILED,
            adapterId: SKLAND_ADAPTER_ID,
            ...(isServerError ? { portalUrl: SKLAND_PORTAL_URL } : {}),
            notes: [],
            degradedGames: [],
            partialSuccess: false,
            errors: roleErrors,
          };
        }
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: SKLAND_ADAPTER_ID,
          notes: [],
          degradedGames: [],
          partialSuccess: false,
        };
      }
  
      const roles = sklandFilterRolesByEnabledGames(allRoles, account);
      if (roles.length === 0) {
        return {
          status: RUN_STATUS.ALREADY_DONE,
          adapterId: SKLAND_ADAPTER_ID,
          skipped: true,
          notes: [],
          degradedGames: [],
          partialSuccess: false,
        };
      }
  
      const nowMs = clock();
      const secrets = [creds.cred, creds.token, creds.hgToken];
      const notes = [];
      const degradedGames = [];
      const errors = [];
      const haltedGames = new Set();
      let lastRisk = null;
  
      for (const role of roles) {
        if (haltedGames.has(role.gameId)) {
          continue;
        }
  
        const isEndfield = role.gameId === 'endfield';
        const url = isEndfield
          ? `${SKLAND_ENDPOINTS.endfieldDetail}?roleId=${encodeURIComponent(role.roleId)}&serverId=${encodeURIComponent(role.serverId)}`
          : `${SKLAND_ENDPOINTS.arknightsInfo}?uid=${encodeURIComponent(role.uid)}`;
        const extraHeaders = isEndfield
          ? { 'sk-game-role': `3_${role.roleId}_${role.serverId}` }
          : {};
  
        const { res, payload, networkError } = await signedRequest(bridge, account, creds, {
          url,
          method: 'GET',
          extraHeaders,
        });
  
        if (networkError) {
          sklandAddUnique(degradedGames, role.gameId);
          errors.push({
            gameId: role.gameId,
            uid: role.uid,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            message: sklandRedactSecrets(networkError.message || 'daily note network error', secrets),
          });
          continue;
        }
  
        const risk = sklandDetectRisk(res, payload, SKLAND_PORTAL_URL, secrets);
        if (risk) {
          haltedGames.add(role.gameId);
          lastRisk = risk;
          errors.push({
            gameId: role.gameId,
            uid: role.uid,
            status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
            humanVerifyUrl: risk.humanVerifyUrl,
            code: risk.code,
            message: risk.message,
          });
          continue;
        }
  
        if (sklandIsAuthExpired(res, payload)) {
          return {
            status: RUN_STATUS.NEEDS_LOGIN,
            adapterId: SKLAND_ADAPTER_ID,
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'Skland session expired',
              secrets,
            ),
            notes,
            degradedGames,
            partialSuccess: notes.length > 0 && degradedGames.length > 0,
            errors,
          };
        }
  
        if (sklandIsServerOrDriftError(res, payload, null) || !sklandIsSuccessCode(payload)) {
          sklandAddUnique(degradedGames, role.gameId);
          errors.push({
            gameId: role.gameId,
            uid: role.uid,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
            code: sklandParseOptionalNumber(payload?.code),
            message: sklandRedactSecrets(
              payload?.msg || payload?.message || 'daily note failed',
              secrets,
            ),
          });
          continue;
        }
  
        const normalized = isEndfield
          ? sklandNormalizeEndfieldNote(account.accountId, role, payload.data, nowMs)
          : sklandNormalizeArknightsNote(account.accountId, role, payload.data, nowMs);
  
        if (!normalized) {
          sklandAddUnique(degradedGames, role.gameId);
          errors.push({
            gameId: role.gameId,
            uid: role.uid,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            message: 'malformed daily note payload',
          });
          continue;
        }
  
        notes.push(normalized);
      }
  
      const hasDegraded = degradedGames.length > 0;
      const partialSuccess = notes.length > 0 && (hasDegraded || lastRisk !== null);
      const finalStatus = lastRisk
        ? RUN_STATUS.NEEDS_HUMAN_VERIFICATION
        : hasDegraded
          ? RUN_STATUS.DEGRADED_WEBVIEW
          : RUN_STATUS.SUCCESS;
  
      const output = {
        status: finalStatus,
        adapterId: SKLAND_ADAPTER_ID,
        notes,
        degradedGames,
        partialSuccess,
      };
      if (hasDegraded) {
        output.portalUrl = SKLAND_PORTAL_URL;
      }
      if (lastRisk) {
        output.humanVerifyUrl = lastRisk.humanVerifyUrl;
      }
      if (errors.length > 0) {
        output.errors = errors;
      }
      return output;
    }
  
    return Object.freeze({
      id: SKLAND_ADAPTER_ID,
      region: 'cn',
      nameZh: '森空岛',
      supportedGames: Object.freeze(['arknights', 'endfield']),
      mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
      allowedHosts: SKLAND_ALLOWED_HOSTS,
      loginUrl: SKLAND_LOGIN_URL,
      checkinPortalUrl: SKLAND_PORTAL_URL,
      loginByQrOrWebView,
      inspectAccount,
      runGameCheckins,
      runForumTasks,
      fetchDailyNotes,
    });
  }

  // --- src/adapters/nte.mjs ---
  const NTE_ADAPTER_ID = 'nte';
  const NTE_ALLOWED_HOSTS = Object.freeze([
    'bbs-api.tajiduo.com',
    'www.tajiduo.com',
    'tajiduo.com',
    'yh.wanmei.com',
    'id.wanmei.com',
    'passport.wanmei.com',
    'wmpassport.wanmei.com',
    'user.laohu.com',
  ]);
  const TAJIDUO_DS_SALT = 'pUds3dfMkl';
  function createTajiduoDsHeader({ salt = TAJIDUO_DS_SALT, timestampSec, random = Math.random } = {}) {
    const t =
      timestampSec === undefined ? Math.floor(Date.now() / 1000) : Math.floor(Number(timestampSec));
    const r = miyousheRandomStr(6, random);
    const sign = md5Hex(`salt=${salt}&t=${t}&r=${r}`);
    return `${t},${r},${sign}`;
  }
  const NTE_PORTAL_URL = 'https://www.tajiduo.com/bbs/index.html#/home?id=2';
  const NTE_LOGIN_URL = NTE_PORTAL_URL;
  const NTE_DEFAULT_DELAY_RANGE = Object.freeze([1200, 2600]);
  const NTE_DEFAULT_MAX_REQUESTS = 10;
  const NTE_MAX_REQUESTS_CEILING = 20;
  
  const NTE_ENDPOINTS = Object.freeze({
    roles: 'https://bbs-api.tajiduo.com/usercenter/api/v2/getGameRoles',
    refreshToken: 'https://bbs-api.tajiduo.com/usercenter/api/refreshToken',
    sign: 'https://bbs-api.tajiduo.com/apihub/awapi/sign',
    signState: 'https://bbs-api.tajiduo.com/apihub/awapi/signin/state',
    forumSign: 'https://bbs-api.tajiduo.com/apihub/api/signin',
    forumTasks: 'https://bbs-api.tajiduo.com/apihub/api/signin',
    forumTaskSign: 'https://bbs-api.tajiduo.com/apihub/api/signin',
    dailyNote: 'https://bbs-api.tajiduo.com/apihub/api/dailyNote',
  });
  
  const NTE_ALREADY_SIGNED_CODES = new Set([10001, 1511, 2002]);
  const NTE_AUTH_EXPIRED_CODES = new Set([401, 10000, 10002, 220]);
  const NTE_RISK_CODES = new Set([10003, 10004, 10010, 40300, 40301, 2001]);
  const NTE_RISK_MSG_RE = /geetest|captcha|滑块|人机|风控|验证码|安全验证/i;
  const NTE_HTTP_CHALLENGE_RE = /geetest|captcha|challenge|verify|risk|滑块|人机|风控|验证/i;
  
  function nteHasNonEmptyValue(value) {
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) {
      return value.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          String(item.name ?? '').trim().length > 0 &&
          String(item.value ?? '').trim().length > 0,
      );
    }
    if (value && typeof value === 'object') {
      return Object.entries(value).some(([k, v]) => k.trim().length > 0 && nteHasNonEmptyValue(v));
    }
    return false;
  }
  
  function nteSerializeCookieSource(source) {
    if (!source) return '';
    if (typeof source === 'string') {
      const parts = [];
      for (const seg of source.split(';')) {
        const idx = seg.indexOf('=');
        if (idx <= 0) continue;
        const k = seg.slice(0, idx).trim();
        const v = seg.slice(idx + 1).trim();
        if (k && v) parts.push(`${k}=${v}`);
      }
      return parts.join('; ');
    }
    if (Array.isArray(source)) {
      const parts = [];
      for (const item of source) {
        if (!item || typeof item !== 'object') continue;
        const k = String(item.name ?? '').trim();
        const v = String(item.value ?? '').trim();
        if (k && v) parts.push(`${k}=${v}`);
      }
      return parts.join('; ');
    }
    if (typeof source === 'object') {
      const parts = [];
      for (const [k, v] of Object.entries(source)) {
        if ((typeof v === 'string' || typeof v === 'number') && k.trim() && String(v).trim()) {
          parts.push(`${k.trim()}=${String(v).trim()}`);
        }
      }
      return parts.join('; ');
    }
    return '';
  }
  
  function nteExtractTokenFields(raw) {
    if (!raw || typeof raw !== 'object') {
      return { token: '', authorization: '', refreshToken: '', deviceId: '', clientType: '' };
    }
    const sources = [raw, raw.capturedTokens, raw.localStorage];
    let token = '';
    let authorization = '';
    let refreshToken = '';
    let deviceId = '';
    let clientType = '';
    for (const src of sources) {
      if (!src || typeof src !== 'object') continue;
      if (!token) {
        const cand = String(
          src.tjdToken ?? src.TJD_TOKEN ?? src.token ?? src.accessToken ?? src.nte_token ?? src.nteToken ?? '',
        ).trim();
        if (cand) token = cand;
      }
      if (!authorization) {
        const cand = String(src.authorization ?? src.Authorization ?? '').trim();
        if (cand) authorization = cand;
      }
      if (!refreshToken) {
        const cand = String(src.refreshToken ?? src.refresh_token ?? '').trim();
        if (cand) refreshToken = cand;
      }
      if (!deviceId) {
        const cand = String(src.deviceId ?? src['device-id'] ?? '').trim();
        if (cand) deviceId = cand;
      }
      if (!clientType) {
        const cand = String(src.clientType ?? src['client-type'] ?? '').trim();
        if (cand) clientType = cand;
      }
    }
    return { token, authorization, refreshToken, deviceId, clientType };
  }
  
  function nteHasUsableCookies(raw) {
    if (!raw || typeof raw !== 'object') return false;
    if (raw.cookiesByHost && typeof raw.cookiesByHost === 'object' && !Array.isArray(raw.cookiesByHost)) {
      // A login page cookie is not necessarily scoped to the API origin.
      return nteSerializeCookieSource(raw.cookiesByHost[new URL(NTE_ENDPOINTS.roles).hostname]).length > 0;
    }
    return Boolean(nteSerializeCookieSource(raw.cookies) || nteSerializeCookieSource(raw.cookie));
  }
  
  function nteHasUsableAuth(raw) {
    if (!raw || typeof raw !== 'object') return false;
    const { token, authorization } = nteExtractTokenFields(raw);
    return Boolean(token || authorization || nteHasUsableCookies(raw));
  }
  
  function nteReadVaultRecord(bridge, accountId) {
    if (typeof bridge?.vault?.get !== 'function') {
      return null;
    }
    const raw = bridge.vault.get(NTE_ADAPTER_ID, accountId);
    return raw && typeof raw === 'object' ? raw : null;
  }
  
  function nteBuildAuthHeaders(raw, url, { clock, random } = {}) {
    const { token, authorization, refreshToken, deviceId, clientType } = nteExtractTokenFields(raw);
    const nowSec = Math.floor((typeof clock === 'function' ? clock() : Date.now()) / 1000);
    const headers = {
      Accept: 'application/json, text/plain, */*',
      platform: 'android',
      'client-type': clientType || 'h5',
      ds: createTajiduoDsHeader({ timestampSec: nowSec, random }),
    };
    if (deviceId) {
      headers['device-id'] = deviceId;
    }
    const secrets = [];
    if (authorization) {
      headers.Authorization = authorization;
      secrets.push(authorization);
    } else if (token) {
      headers.Authorization = `Bearer ${token}`;
      secrets.push(token);
    }
    if (refreshToken) {
      secrets.push(refreshToken);
    }
  
    let cookieHeader = '';
    const hasHostMap =
      raw.cookiesByHost && typeof raw.cookiesByHost === 'object' && !Array.isArray(raw.cookiesByHost);
    if (hasHostMap) {
      try {
        const host = new URL(url).hostname.toLowerCase();
        cookieHeader = nteSerializeCookieSource(raw.cookiesByHost[host]);
      } catch {
        cookieHeader = '';
      }
    } else {
      cookieHeader =
        nteSerializeCookieSource(raw.cookies) || nteSerializeCookieSource(raw.cookie);
    }
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
      secrets.push(cookieHeader);
    }
    return { headers, secrets };
  }
  
  function nteRedactSecrets(text, secrets = []) {
    let out = String(text ?? '');
    for (const secret of secrets) {
      if (typeof secret === 'string' && secret.trim().length > 0) {
        out = out.split(secret).join('[redacted]');
      }
    }
    return out;
  }
  
  function nteParseJson(res) {
    if (res === null || res === undefined) return null;
    if (typeof res === 'string') {
      try {
        return JSON.parse(res);
      } catch {
        return null;
      }
    }
    if (typeof res !== 'object') return null;
    if (res.json && typeof res.json === 'object') return res.json;
    if (typeof res.text === 'string' && res.text.trim()) {
      try {
        return JSON.parse(res.text);
      } catch {
        return null;
      }
    }
    if (typeof res.body === 'string' && res.body.trim()) {
      try {
        return JSON.parse(res.body);
      } catch {
        return null;
      }
    }
    if (res.body && typeof res.body === 'object') return res.body;
    if (typeof res.code === 'number' || typeof res.status === 'number') return res;
    return null;
  }
  
  function nteExtractVerifyUrl(payload, fallbackVerifyUrl = NTE_PORTAL_URL) {
    const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
    const candidates = [data.verifyUrl, payload?.verifyUrl, data.verify_url, payload?.verify_url];
    for (const url of candidates) {
      if (typeof url !== 'string' || !url.trim()) continue;
      try {
        const safeUrl = assertAllowedHost(
          { id: NTE_ADAPTER_ID, allowedHosts: NTE_ALLOWED_HOSTS },
          url.trim(),
        );
        const parsed = new URL(safeUrl);
        if (parsed.username || parsed.password) continue;
        return safeUrl;
      } catch {
        continue;
      }
    }
    return fallbackVerifyUrl;
  }
  
  function nteDetectRisk(res, payload, fallbackVerifyUrl = NTE_PORTAL_URL, secrets = []) {
    const obj = payload && typeof payload === 'object' ? payload : {};
    const data = obj.data && typeof obj.data === 'object' ? obj.data : {};
    const httpStatus = Number(res?.status);
    const hasCode = obj.code !== undefined && obj.code !== null && obj.code !== '';
    const code = hasCode ? Number(obj.code) : Number.NaN;
    const msg = nteRedactSecrets(obj.msg ?? obj.message ?? '', secrets);
    const rawText = typeof res?.text === 'string' ? res.text : '';
    const rawBody = typeof res?.body === 'string' ? res.body : '';
    const riskCode = data.riskCode ?? obj.riskCode ?? data.risk_code ?? obj.risk_code;
    const hasRiskCode =
      riskCode !== undefined && riskCode !== null && riskCode !== '' && Number(riskCode) !== 0;
    const isRiskFlag =
      data.isRisk === true || obj.isRisk === true || data.is_risk === true || obj.is_risk === true;
    const hasChallengeField = Boolean(
      data.geetest ||
        obj.geetest ||
        data.captcha ||
        obj.captcha ||
        (typeof data.verifyUrl === 'string' && data.verifyUrl.trim()) ||
        (typeof obj.verifyUrl === 'string' && obj.verifyUrl.trim()) ||
        (typeof data.verify_url === 'string' && data.verify_url.trim()) ||
        (typeof obj.verify_url === 'string' && obj.verify_url.trim()),
    );
    const isRiskCode = Number.isFinite(code) && NTE_RISK_CODES.has(code);
    const isRiskMsg = NTE_RISK_MSG_RE.test(msg);
    const isHttpChallenge =
      (httpStatus === 403 || httpStatus === 429) &&
      (NTE_HTTP_CHALLENGE_RE.test(msg) ||
        NTE_HTTP_CHALLENGE_RE.test(rawText) ||
        NTE_HTTP_CHALLENGE_RE.test(rawBody));
  
    if (isRiskCode || isRiskFlag || hasRiskCode || hasChallengeField || isRiskMsg || isHttpChallenge) {
      return {
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        adapterId: NTE_ADAPTER_ID,
        humanVerifyUrl: nteExtractVerifyUrl(obj, fallbackVerifyUrl),
        code: Number.isFinite(code) ? code : Number.isFinite(httpStatus) ? httpStatus : null,
        message: msg || 'risk verification required',
      };
    }
    return null;
  }
  
  function nteHasNumericCode(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const rawCode = payload.code;
    if (rawCode === undefined || rawCode === null || rawCode === '') return false;
    return Number.isFinite(Number(rawCode));
  }
  
  function nteIsSuccessCode(payload) {
    if (!nteHasNumericCode(payload)) return false;
    const code = Number(payload.code);
    return code === 0 || code === 200;
  }
  
  function nteIsAuthExpired(res, payload) {
    if (Number(res?.status) === 401) return true;
    if (!nteHasNumericCode(payload)) return false;
    return NTE_AUTH_EXPIRED_CODES.has(Number(payload.code));
  }
  
  function nteIsAlreadySigned(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const code = nteHasNumericCode(payload) ? Number(payload.code) : Number.NaN;
    const msg = String(payload.msg ?? payload.message ?? '');
    return (
      payload.data?.alreadySigned === true ||
      (Number.isFinite(code) && NTE_ALREADY_SIGNED_CODES.has(code)) ||
      msg.includes('已签到') ||
      msg.includes('重复签到')
    );
  }
  
  function nteIsServerOrDriftError(res, payload, networkError) {
    if (networkError) return true;
    const httpStatus = Number(res?.status);
    if (Number.isFinite(httpStatus) && (httpStatus >= 500 || httpStatus === 404)) {
      return true;
    }
    return !nteHasNumericCode(payload);
  }
  
  function nteParseOptionalNumber(value) {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }
  
  function nteBuildFullAtIso(nowMs, rawRecoveryTs, current, max, recoverySecPerPt) {
    const remainingPts = Math.max(0, max - current);
    if (remainingPts === 0) return null;
  
    const parsedTs = nteParseOptionalNumber(rawRecoveryTs);
    if (parsedTs !== null && parsedTs > 0) {
      const tsMs = parsedTs > 1e12 ? parsedTs : parsedTs * 1000;
      if (tsMs > nowMs) {
        return new Date(tsMs).toISOString();
      }
    }
  
    return new Date(nowMs + remainingPts * recoverySecPerPt * 1000).toISOString();
  }
  
  function nteResolveDelayMs(delayRange, random) {
    const rawMin = Number(delayRange?.[0] ?? NTE_DEFAULT_DELAY_RANGE[0]);
    const rawMax = Number(delayRange?.[1] ?? NTE_DEFAULT_DELAY_RANGE[1]);
    const min = Number.isFinite(rawMin) ? Math.max(0, rawMin) : 0;
    const max = Number.isFinite(rawMax) ? Math.max(min, rawMax) : min;
    if (max <= min) return Math.round(min);
    const rawR = Number(random());
    const r = Number.isFinite(rawR) ? Math.max(0, Math.min(1, rawR)) : 0.5;
    return Math.round(min + r * (max - min));
  }
  
  function nteNormalizeRoles(payload) {
    const data = payload?.data;
    const list = Array.isArray(data?.roles)
      ? data.roles
      : Array.isArray(data?.list)
        ? data.list
        : Array.isArray(data)
          ? data
          : [];
    const roles = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const uid = String(item.uid ?? item.roleId ?? item.gameUid ?? '').trim();
      if (!uid) continue;
      roles.push({
        gameId: 'nte',
        uid,
        roleId: uid,
        nickname: String(item.nickname ?? item.nickName ?? item.roleName ?? ''),
        serverId: String(item.serverId ?? 'official'),
        level: Number(item.level ?? item.roleLevel ?? 0),
      });
    }
    return roles;
  }
  
  function nteNormalizeDailyNote(accountId, data, nowMs) {
    if (!data || typeof data !== 'object') return null;
    const staminaObj = data.stamina && typeof data.stamina === 'object' ? data.stamina : data;
    const parsedCurrent = nteParseOptionalNumber(
      staminaObj.current ?? staminaObj.cur ?? data.energy ?? data.vitality,
    );
    if (parsedCurrent === null) return null;
  
    const rule = DEFAULT_STAMINA_RULES.nte;
    const current = Math.max(0, parsedCurrent);
    const parsedMax = nteParseOptionalNumber(staminaObj.max ?? staminaObj.total);
    const max = parsedMax !== null && parsedMax > 0 ? parsedMax : rule.max;
    const recoveryTs =
      staminaObj.completeRecoveryTime ??
      staminaObj.fullAt ??
      staminaObj.refreshTimeStamp ??
      data.completeRecoveryTime;
  
    const note = {
      accountId,
      gameId: 'nte',
      uid: String(data.uid ?? data.roleId ?? 'nte'),
      nickname: String(data.nickname ?? data.name ?? ''),
      stamina: {
        label: String(staminaObj.label || rule.label),
        current,
        max,
        recoverySecPerPt: rule.recoverySecPerPt,
        fullAtIso: nteBuildFullAtIso(nowMs, recoveryTs, current, max, rule.recoverySecPerPt),
      },
      dailies: {
        label: String(data.dailies?.label || '日常任务'),
        current: Math.max(0, nteParseOptionalNumber(data.dailies?.current) ?? 0),
        max: Math.max(0, nteParseOptionalNumber(data.dailies?.max ?? data.dailies?.total) ?? 0),
        claimed: Boolean(data.dailies?.claimed),
      },
      extras: Array.isArray(data.extras)
        ? data.extras
            .filter((item) => item && typeof item === 'object' && item.label)
            .map((item) => ({
              label: String(item.label),
              valueText: String(item.valueText ?? ''),
              status: String(item.status || 'ok'),
            }))
        : [],
      fetchedAt: new Date(nowMs).toISOString(),
      source: 'api',
    };
  
    if (data.weeklyBosses && typeof data.weeklyBosses === 'object') {
      const wMax = nteParseOptionalNumber(data.weeklyBosses.max ?? data.weeklyBosses.total);
      const wRem = nteParseOptionalNumber(data.weeklyBosses.remaining);
      if (wMax !== null && wMax > 0 && wRem !== null) {
        note.weeklyBosses = {
          label: String(data.weeklyBosses.label || '周常挑战'),
          remaining: Math.max(0, wRem),
          max: wMax,
        };
      }
    }
  
    return note;
  }
  
  function createNteAdapter(opts = {}) {
    const clock = typeof opts.clock === 'function' ? opts.clock : () => Date.now();
    const random = typeof opts.random === 'function' ? opts.random : Math.random;
    const defaultSleep =
      typeof opts.sleep === 'function'
        ? opts.sleep
        : (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const delayRange = Array.isArray(opts.delayRange)
      ? opts.delayRange
      : NTE_DEFAULT_DELAY_RANGE;
    const rawMaxReq = Number(opts.maxRequestsPerRun);
    const maxRequestsPerRun =
      Number.isFinite(rawMaxReq) && rawMaxReq >= 1
        ? Math.min(NTE_MAX_REQUESTS_CEILING, Math.floor(rawMaxReq))
        : NTE_DEFAULT_MAX_REQUESTS;
    const endpoints = {
      ...NTE_ENDPOINTS,
      ...(opts.endpoints && typeof opts.endpoints === 'object' ? opts.endpoints : {}),
    };
  
    async function requestWithVault(
      bridge,
      account,
      vaultObj,
      { url, method = 'GET', bodyObj = null, _retriedRefresh = false },
    ) {
      const { headers, secrets } = nteBuildAuthHeaders(vaultObj, url, { clock, random });
      const isGet = method.toUpperCase() === 'GET';
      const body =
        isGet || bodyObj === null
          ? undefined
          : typeof bodyObj === 'string'
            ? bodyObj
            : JSON.stringify(bodyObj);
      if (body !== undefined && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json; charset=UTF-8';
      }
      const req = {
        url,
        method,
        headers,
        accountId: account.accountId,
      };
      if (body !== undefined) {
        req.body = body;
      }
      try {
        const res = await bridge.http.request(req);
        const payload = nteParseJson(res);
        const { refreshToken } = nteExtractTokenFields(vaultObj);
        if (
          !_retriedRefresh &&
          refreshToken &&
          url !== endpoints.refreshToken &&
          nteIsAuthExpired(res, payload)
        ) {
          const refreshRes = await bridge.http.request({
            url: endpoints.refreshToken,
            method: 'POST',
            headers: {
              Accept: 'application/json, text/plain, */*',
              'Content-Type': 'application/json; charset=UTF-8',
              ds: createTajiduoDsHeader({ timestampSec: Math.floor(clock() / 1000), random }),
            },
            body: JSON.stringify({ refreshToken }),
            accountId: account.accountId,
          });
          const refreshPayload = nteParseJson(refreshRes);
          const freshTok = String(
            refreshPayload?.data?.token ?? refreshPayload?.data?.accessToken ?? '',
          ).trim();
          if (nteIsSuccessCode(refreshPayload) && freshTok) {
            const freshRef = String(refreshPayload?.data?.refreshToken ?? refreshToken).trim();
            const updatedVault = {
              ...vaultObj,
              token: freshTok,
              refreshToken: freshRef,
              ...(vaultObj.capturedTokens && typeof vaultObj.capturedTokens === 'object'
                ? { capturedTokens: { ...vaultObj.capturedTokens, token: freshTok, refreshToken: freshRef } }
                : {}),
            };
            delete updatedVault.authorization;
            if (typeof bridge?.vault?.set === 'function') {
              bridge.vault.set(NTE_ADAPTER_ID, account.accountId, updatedVault);
            }
            return requestWithVault(bridge, account, updatedVault, {
              url,
              method,
              bodyObj,
              _retriedRefresh: true,
            });
          }
        }
        return { res, payload, networkError: null, secrets };
      } catch (err) {
        if (err?.name === 'HostNotAllowedError') {
          throw err;
        }
        return { res: null, payload: null, networkError: err, secrets };
      }
    }
  
    function missingAuthResult(extra = {}) {
      return {
        ...loginFailure('local'),
        adapterId: NTE_ADAPTER_ID,
        message: 'missing NTE credentials',
        ...extra,
      };
    }
  
    function degradedResult(message = 'NTE service degraded', extra = {}) {
      return {
        status: RUN_STATUS.DEGRADED_WEBVIEW,
        adapterId: NTE_ADAPTER_ID,
        portalUrl: NTE_PORTAL_URL,
        message,
        ...extra,
      };
    }
  
    async function loginByQrOrWebView(bridge, account) {
      const openAuth = bridge?.interactiveWebView?.openAuth;
      if (typeof openAuth !== 'function') {
        return degradedResult('interactiveWebView unavailable');
      }
  
      const result = await openAuth({
        adapterId: NTE_ADAPTER_ID,
        accountId: account.accountId,
        url: NTE_LOGIN_URL,
      });
  
      if (!result?.completed) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: NTE_ADAPTER_ID,
          completed: false,
          loginUrl: NTE_LOGIN_URL,
        };
      }
  
      const existingObj = nteReadVaultRecord(bridge, account.accountId) ?? {};
      const toSave = {};
      if (typeof result.token === 'string' && result.token.trim()) toSave.token = result.token.trim();
      if (typeof result.tjdToken === 'string' && result.tjdToken.trim()) {
        toSave.tjdToken = result.tjdToken.trim();
      }
      if (typeof result.TJD_TOKEN === 'string' && result.TJD_TOKEN.trim()) {
        toSave.TJD_TOKEN = result.TJD_TOKEN.trim();
      }
      if (typeof result.refreshToken === 'string' && result.refreshToken.trim()) {
        toSave.refreshToken = result.refreshToken.trim();
      }
      if (typeof result.nte_token === 'string' && result.nte_token.trim()) {
        toSave.nte_token = result.nte_token.trim();
      }
      if (typeof result.authorization === 'string' && result.authorization.trim()) {
        toSave.authorization = result.authorization.trim();
      }
      if (nteSerializeCookieSource(result.cookies).length > 0) {
        toSave.cookies = result.cookies;
      }
      if (
        result.cookiesByHost &&
        typeof result.cookiesByHost === 'object' &&
        !Array.isArray(result.cookiesByHost)
      ) {
        const cleanedHostMap = {};
        for (const [host, val] of Object.entries(result.cookiesByHost)) {
          if (nteSerializeCookieSource(val).length > 0) {
            cleanedHostMap[host] = val;
          }
        }
        if (Object.keys(cleanedHostMap).length > 0) {
          toSave.cookiesByHost = cleanedHostMap;
        }
      }
      if (nteHasNonEmptyValue(result.localStorage)) {
        toSave.localStorage = result.localStorage;
      }
      if (nteHasNonEmptyValue(result.capturedTokens)) {
        toSave.capturedTokens = result.capturedTokens;
      }
  
      const merged = { ...existingObj, ...toSave };
      if (!nteHasUsableAuth(merged)) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: NTE_ADAPTER_ID,
          completed: false,
          loginUrl: NTE_LOGIN_URL,
        };
      }
  
      if (Object.keys(toSave).length > 0 && typeof bridge?.vault?.set === 'function') {
        bridge.vault.set(NTE_ADAPTER_ID, account.accountId, merged);
      }
  
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: NTE_ADAPTER_ID,
        completed: true,
      };
    }
  
    async function inspectAccount(bridge, account) {
      const vaultObj = nteReadVaultRecord(bridge, account.accountId);
      if (!nteHasUsableAuth(vaultObj)) {
        return missingAuthResult({ roles: [] });
      }
  
      const { res, payload, networkError, secrets } = await requestWithVault(
        bridge,
        account,
        vaultObj,
        { url: endpoints.roles, method: 'GET' },
      );
  
      if (networkError) {
        return degradedResult(nteRedactSecrets(networkError.message || 'NTE roles network error', secrets), { roles: [] });
      }
      const risk = nteDetectRisk(res, payload, NTE_PORTAL_URL, secrets);
      if (risk) return { ...risk, roles: [] };
      if (nteIsAuthExpired(res, payload)) {
        return {
          ...loginFailure('roles', res, payload),
          adapterId: NTE_ADAPTER_ID,
          roles: [],
          message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE session expired', secrets),
        };
      }
      if (nteIsServerOrDriftError(res, payload, null)) {
        return degradedResult('NTE roles endpoint unavailable', { roles: [] });
      }
      if (!nteIsSuccessCode(payload)) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: NTE_ADAPTER_ID,
          roles: [],
          code: nteParseOptionalNumber(payload?.code),
          message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE roles failed', secrets),
        };
      }
  
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: NTE_ADAPTER_ID,
        roles: nteNormalizeRoles(payload),
      };
    }
  
    async function runGameCheckins(bridge, account) {
      const vaultObj = nteReadVaultRecord(bridge, account.accountId);
      if (!nteHasUsableAuth(vaultObj)) {
        return missingAuthResult();
      }
  
      const { res, payload, networkError, secrets } = await requestWithVault(
        bridge,
        account,
        vaultObj,
        {
          url: endpoints.sign,
          method: 'POST',
          bodyObj: { gameId: 'nte' },
        },
      );
  
      if (networkError) {
        return degradedResult(nteRedactSecrets(networkError.message || 'NTE check-in network error', secrets));
      }
      const risk = nteDetectRisk(res, payload, NTE_PORTAL_URL, secrets);
      if (risk) return risk;
      if (nteIsAuthExpired(res, payload)) {
        return {
          ...loginFailure('game', res, payload),
          adapterId: NTE_ADAPTER_ID,
          message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE session expired', secrets),
        };
      }
      if (nteIsServerOrDriftError(res, payload, null)) {
        return degradedResult('NTE check-in service degraded', {
          httpStatus: Number.isFinite(Number(res?.status)) ? Number(res.status) : null,
        });
      }
      if (nteIsAlreadySigned(payload)) {
        return { status: RUN_STATUS.ALREADY_DONE, adapterId: NTE_ADAPTER_ID };
      }
      if (nteIsSuccessCode(payload)) {
        return { status: RUN_STATUS.SUCCESS, adapterId: NTE_ADAPTER_ID };
      }
      return {
        status: RUN_STATUS.FAILED,
        adapterId: NTE_ADAPTER_ID,
        code: nteParseOptionalNumber(payload?.code),
        message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE check-in failed', secrets),
      };
    }
  
    async function runForumTasks(bridge, account, ctx = {}) {
      const vaultObj = nteReadVaultRecord(bridge, account.accountId);
      if (!nteHasUsableAuth(vaultObj)) {
        return missingAuthResult();
      }
  
      const sleepFn = typeof ctx?.sleep === 'function' ? ctx.sleep : defaultSleep;
      let requestsUsed = 1;
      const listRes = await requestWithVault(bridge, account, vaultObj, {
        url: endpoints.forumTasks,
        method: 'GET',
      });
  
      if (listRes.networkError) {
        return degradedResult(
          nteRedactSecrets(listRes.networkError.message || 'NTE forum network error', listRes.secrets),
          { requestsUsed, cappedByBudget: false, completed: { tasks: 0 }, results: [] },
        );
      }
      const listRisk = nteDetectRisk(listRes.res, listRes.payload, NTE_PORTAL_URL, listRes.secrets);
      if (listRisk) {
        return { ...listRisk, requestsUsed, cappedByBudget: false, completed: { tasks: 0 }, results: [] };
      }
      if (nteIsAuthExpired(listRes.res, listRes.payload)) {
        return {
          ...loginFailure('forum', listRes.res, listRes.payload),
          adapterId: NTE_ADAPTER_ID,
          requestsUsed,
          cappedByBudget: false,
          completed: { tasks: 0 },
          results: [],
          message: nteRedactSecrets(
            listRes.payload?.msg || listRes.payload?.message || 'NTE session expired',
            listRes.secrets,
          ),
        };
      }
      if (nteIsServerOrDriftError(listRes.res, listRes.payload, null)) {
        return degradedResult('NTE forum endpoint unavailable', {
          requestsUsed,
          cappedByBudget: false,
          completed: { tasks: 0 },
          results: [],
        });
      }
      if (!nteIsSuccessCode(listRes.payload)) {
        return {
          status: RUN_STATUS.FAILED,
          adapterId: NTE_ADAPTER_ID,
          requestsUsed,
          cappedByBudget: false,
          completed: { tasks: 0 },
          results: [],
          message: nteRedactSecrets(
            listRes.payload?.msg || listRes.payload?.message || 'NTE forum task lookup failed',
            listRes.secrets,
          ),
        };
      }
  
      const rawData = listRes.payload?.data;
      const hasTaskList =
        Array.isArray(rawData?.tasks) || Array.isArray(rawData?.list) || Array.isArray(rawData);
      if (!hasTaskList) {
        if (nteIsAlreadySigned(listRes.payload)) {
          return {
            status: RUN_STATUS.ALREADY_DONE,
            adapterId: NTE_ADAPTER_ID,
            requestsUsed,
            cappedByBudget: false,
            completed: { tasks: 1 },
            results: [{ taskId: 'forum-signin', status: RUN_STATUS.ALREADY_DONE }],
          };
        }
        requestsUsed += 1;
        const postRes = await requestWithVault(bridge, account, vaultObj, {
          url: endpoints.forumSign,
          method: 'POST',
          bodyObj: {},
        });
        if (postRes.networkError) {
          return degradedResult(
            nteRedactSecrets(postRes.networkError.message || 'NTE forum sign network error', postRes.secrets),
            { requestsUsed, cappedByBudget: false, completed: { tasks: 0 }, results: [] },
          );
        }
        const postRisk = nteDetectRisk(postRes.res, postRes.payload, NTE_PORTAL_URL, postRes.secrets);
        if (postRisk) {
          return { ...postRisk, requestsUsed, cappedByBudget: false, completed: { tasks: 0 }, results: [] };
        }
        if (nteIsAlreadySigned(postRes.payload)) {
          return {
            status: RUN_STATUS.ALREADY_DONE,
            adapterId: NTE_ADAPTER_ID,
            requestsUsed,
            cappedByBudget: false,
            completed: { tasks: 1 },
            results: [{ taskId: 'forum-signin', status: RUN_STATUS.ALREADY_DONE }],
          };
        }
        if (nteIsSuccessCode(postRes.payload)) {
          return {
            status: RUN_STATUS.SUCCESS,
            adapterId: NTE_ADAPTER_ID,
            requestsUsed,
            cappedByBudget: false,
            completed: { tasks: 1 },
            results: [{ taskId: 'forum-signin', status: RUN_STATUS.SUCCESS }],
          };
        }
        return {
          status: RUN_STATUS.FAILED,
          adapterId: NTE_ADAPTER_ID,
          requestsUsed,
          cappedByBudget: false,
          completed: { tasks: 0 },
          results: [],
          message: nteRedactSecrets(
            postRes.payload?.msg || postRes.payload?.message || 'NTE forum sign failed',
            postRes.secrets,
          ),
        };
      }
  
      const tasks = Array.isArray(rawData?.tasks)
        ? rawData.tasks
        : Array.isArray(rawData?.list)
          ? rawData.list
          : rawData;
  
      const completed = { tasks: 0 };
      const results = [];
      let hasDegraded = false;
      let hasFailed = false;
      let hasSuccess = false;
      let hasAlreadyDone = false;
      let cappedByBudget = false;
      let didAction = false;
  
      for (const task of tasks) {
        if (!task || typeof task !== 'object') continue;
        if (task.completed === true || task.done === true || task.status === 'done') {
          hasAlreadyDone = true;
          results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.ALREADY_DONE });
          continue;
        }
        if (requestsUsed >= maxRequestsPerRun) {
          cappedByBudget = true;
          break;
        }
        if (didAction) {
          await sleepFn(nteResolveDelayMs(delayRange, random));
        }
        didAction = true;
        requestsUsed += 1;
  
        const taskRes = await requestWithVault(bridge, account, vaultObj, {
          url: endpoints.forumTaskSign,
          method: 'POST',
          bodyObj: { taskId: task.id, gameId: 'nte' },
        });
  
        if (taskRes.networkError) {
          hasDegraded = true;
          results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.DEGRADED_WEBVIEW });
          continue;
        }
        const risk = nteDetectRisk(taskRes.res, taskRes.payload, NTE_PORTAL_URL, taskRes.secrets);
        if (risk) {
          return { ...risk, requestsUsed, cappedByBudget, completed, results };
        }
        if (nteIsAuthExpired(taskRes.res, taskRes.payload)) {
          return {
            ...loginFailure('forum', taskRes.res, taskRes.payload),
            adapterId: NTE_ADAPTER_ID,
            requestsUsed,
            cappedByBudget,
            completed,
            results,
            message: nteRedactSecrets(
              taskRes.payload?.msg || taskRes.payload?.message || 'NTE session expired',
              taskRes.secrets,
            ),
          };
        }
        if (nteIsServerOrDriftError(taskRes.res, taskRes.payload, null)) {
          hasDegraded = true;
          results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.DEGRADED_WEBVIEW });
          continue;
        }
        if (nteIsAlreadySigned(taskRes.payload)) {
          completed.tasks += 1;
          hasAlreadyDone = true;
          results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.ALREADY_DONE });
        } else if (nteIsSuccessCode(taskRes.payload)) {
          completed.tasks += 1;
          hasSuccess = true;
          results.push({ taskId: String(task.id ?? ''), status: RUN_STATUS.SUCCESS });
        } else {
          hasFailed = true;
          results.push({
            taskId: String(task.id ?? ''),
            status: RUN_STATUS.FAILED,
            code: nteParseOptionalNumber(taskRes.payload?.code),
          });
        }
      }
  
      const totalCompleted = completed.tasks;
      const finalStatus =
        cappedByBudget && totalCompleted === 0 && !hasDegraded
          ? RUN_STATUS.FAILED
          : hasFailed
            ? RUN_STATUS.FAILED
            : hasDegraded
              ? RUN_STATUS.DEGRADED_WEBVIEW
              : hasSuccess
                ? RUN_STATUS.SUCCESS
                : hasAlreadyDone || tasks.length === 0
                  ? RUN_STATUS.ALREADY_DONE
                  : RUN_STATUS.FAILED;
  
      return {
        status: finalStatus,
        adapterId: NTE_ADAPTER_ID,
        requestsUsed,
        cappedByBudget,
        completed,
        results,
        ...(hasDegraded ? { portalUrl: NTE_PORTAL_URL } : {}),
      };
    }
  
    async function fetchDailyNotes(bridge, account) {
      const vaultObj = nteReadVaultRecord(bridge, account.accountId);
      if (!nteHasUsableAuth(vaultObj)) {
        return missingAuthResult({ notes: [] });
      }
  
      const { res, payload, networkError, secrets } = await requestWithVault(
        bridge,
        account,
        vaultObj,
        { url: endpoints.dailyNote, method: 'GET' },
      );
  
      if (networkError) {
        return degradedResult(
          nteRedactSecrets(networkError.message || 'NTE daily-note network error', secrets),
          { notes: [] },
        );
      }
      const risk = nteDetectRisk(res, payload, NTE_PORTAL_URL, secrets);
      if (risk) return { ...risk, notes: [] };
      if (nteIsAuthExpired(res, payload)) {
        return {
          status: RUN_STATUS.NEEDS_LOGIN,
          adapterId: NTE_ADAPTER_ID,
          notes: [],
          message: nteRedactSecrets(payload?.msg || payload?.message || 'NTE session expired', secrets),
        };
      }
      if (nteIsServerOrDriftError(res, payload, null) || !nteIsSuccessCode(payload)) {
        return degradedResult('NTE daily-note unavailable', { notes: [] });
      }
  
      const note = nteNormalizeDailyNote(account.accountId, payload?.data, clock());
      if (!note) {
        return degradedResult('NTE daily-note schema drift', { notes: [] });
      }
  
      return {
        status: RUN_STATUS.SUCCESS,
        adapterId: NTE_ADAPTER_ID,
        notes: [note],
      };
    }
  
    return Object.freeze({
      id: NTE_ADAPTER_ID,
      region: 'cn',
      nameZh: '塔吉多',
      supportedGames: Object.freeze(['nte']),
      mode: ADAPTER_MODES.API_WITH_WEBVIEW_FALLBACK,
      allowedHosts: NTE_ALLOWED_HOSTS,
      loginUrl: NTE_LOGIN_URL,
      checkinPortalUrl: NTE_PORTAL_URL,
      endpoints: Object.freeze(endpoints),
      loginByQrOrWebView,
      inspectAccount,
      runGameCheckins,
      runForumTasks,
      fetchDailyNotes,
    });
  }

  // --- src/adapters/registry.mjs ---
  // The factories also use their login URLs internally. Keep one source of
  // defaults for direct calls, the registry and both packaged clients.
  const DEFAULT_ADAPTERS = Object.freeze([
    createMiyousheAdapter(),
    createKurobbsAdapter(),
    createSklandAdapter(),
    createNteAdapter(),
  ]);
  
  function createFallbackMethods(meta) {
    const degrade = (extra = {}) => ({
      status: RUN_STATUS.DEGRADED_WEBVIEW,
      adapterId: meta.id,
      portalUrl: meta.checkinPortalUrl,
      ...extra,
    });
  
    return {
      async inspectAccount() {
        return degrade();
      },
      async runGameCheckins() {
        return degrade();
      },
      async runForumTasks() {
        return degrade();
      },
      async fetchDailyNotes() {
        return degrade({ notes: [] });
      },
    };
  }
  
  function buildAdapter(meta, override = null) {
    const defaults = createFallbackMethods(meta);
    const allowedHosts = Object.freeze(
      Array.isArray(override?.allowedHosts)
        ? [...override.allowedHosts]
        : [...meta.allowedHosts],
    );
    const supportedGames = Object.freeze(
      Array.isArray(override?.supportedGames)
        ? [...override.supportedGames]
        : [...meta.supportedGames],
    );
  
    const built = {
      ...meta,
      ...(override ?? {}),
      allowedHosts,
      supportedGames,
      inspectAccount:
        override?.inspectAccount ?? meta.inspectAccount ?? defaults.inspectAccount,
      runGameCheckins:
        override?.runGameCheckins ?? meta.runGameCheckins ?? defaults.runGameCheckins,
      runForumTasks:
        override?.runForumTasks ?? meta.runForumTasks ?? defaults.runForumTasks,
      fetchDailyNotes:
        override?.fetchDailyNotes ?? meta.fetchDailyNotes ?? defaults.fetchDailyNotes,
    };
    return Object.freeze(built);
  }
  
  function createAdapterRegistry(overrides = {}) {
    const map = new Map();
    for (const spec of DEFAULT_ADAPTERS) {
      const override =
        overrides instanceof Map
          ? overrides.get(spec.id)
          : Array.isArray(overrides)
            ? overrides.find((item) => item?.id === spec.id)
            : overrides?.[spec.id];
      map.set(spec.id, buildAdapter(spec, override ?? null));
    }
  
    // Register any additional custom adapters provided in overrides.
    if (overrides instanceof Map) {
      for (const [id, custom] of overrides.entries()) {
        if (!map.has(id) && custom) {
          map.set(id, buildAdapter({ id, allowedHosts: [], supportedGames: [] }, custom));
        }
      }
    } else if (Array.isArray(overrides)) {
      for (const custom of overrides) {
        if (custom?.id && !map.has(custom.id)) {
          map.set(
            custom.id,
            buildAdapter({ id: custom.id, allowedHosts: [], supportedGames: [] }, custom),
          );
        }
      }
    } else if (overrides && typeof overrides === 'object') {
      for (const [id, custom] of Object.entries(overrides)) {
        if (!map.has(id) && custom) {
          map.set(id, buildAdapter({ id, allowedHosts: [], supportedGames: [] }, custom));
        }
      }
    }
  
    return {
      get(adapterId) {
        return map.get(adapterId) ?? null;
      },
      has(adapterId) {
        return map.has(adapterId);
      },
      list() {
        return [...map.values()];
      },
      register(adapter) {
        if (!adapter?.id || typeof adapter.id !== 'string') {
          throw new TypeError('Adapter must have a non-empty string id');
        }
        const existing = map.get(adapter.id);
        const base = existing ?? { id: adapter.id, allowedHosts: [], supportedGames: [] };
        const built = buildAdapter(base, adapter);
        map.set(adapter.id, built);
        return built;
      },
    };
  }
  
  const ADAPTER_REGISTRY = createAdapterRegistry();

  // --- src/account-store.mjs ---
  const ALLOWED_UPDATE_FIELDS = new Set([
    'alias',
    'channel',
    'enabledGames',
    'enableForumTasks',
    'enableDailyNote',
    'lastStatus',
    'lastForumStatus',
    'authHint',
    'loginState',
    'roles',
    'humanVerifyUrl',
    'lastRunAt',
  ]);
  
  const DEFAULT_ADAPTER_GAMES = new Map(
    DEFAULT_ADAPTERS.map((adapter) => [adapter.id, [...adapter.supportedGames]]),
  );
  
  let fallbackSeq = 0;
  
  function defaultIdGenerator(clock) {
    const cryptoObj = globalThis.crypto;
    if (typeof cryptoObj?.randomUUID === 'function') {
      return cryptoObj.randomUUID();
    }
    fallbackSeq += 1;
    return `acct-${clock().toString(36)}-${fallbackSeq.toString(36)}`;
  }
  
  function deepClone(value) {
    if (value === null || typeof value !== 'object') {
      return value;
    }
    if (value instanceof Date) {
      return new Date(value.getTime());
    }
    if (Array.isArray(value)) {
      return value.map(deepClone);
    }
    const copy = {};
    for (const [k, v] of Object.entries(value)) {
      copy[k] = deepClone(v);
    }
    return copy;
  }
  
  function makeNoteKey(note) {
    return `${note.accountId}|${note.gameId}|${note.uid ?? 'default'}`;
  }
  
  function createAccountStore(
    initialState = null,
    { idGenerator, clock = () => Date.now() } = {},
  ) {
    const nextId =
      typeof idGenerator === 'function' ? idGenerator : () => defaultIdGenerator(clock);
  
    const accounts = new Map();
    const dedupLedger = new Map();
    const dailyNotes = new Map();
  
    if (initialState && typeof initialState === 'object') {
      if (Array.isArray(initialState.accounts)) {
        for (const raw of initialState.accounts) {
          if (!raw || typeof raw !== 'object') continue;
          const accountId = raw.accountId ?? nextId();
          const cloned = deepClone(raw);
          cloned.accountId = accountId;
          cloned.vaultKey = cloned.vaultKey ?? `vault://${cloned.adapterId}/${accountId}`;
          accounts.set(accountId, cloned);
        }
      }
  
      if (initialState.dedupLedger && typeof initialState.dedupLedger === 'object') {
        for (const [key, record] of Object.entries(initialState.dedupLedger)) {
          dedupLedger.set(key, deepClone(record));
        }
        // 1.1.0 combined both statuses. Only recover success from a recorded
        // game result. ALREADY_DONE without roles was ambiguous in that version.
        for (const profile of accounts.values()) {
          if ('lastForumStatus' in profile) continue;
          profile.lastForumStatus = null;
          if (!profile.lastRunAt || !Number.isFinite(Date.parse(profile.lastRunAt))) continue;
          const key = makeDedupKey(formatLocalDate(profile.lastRunAt), profile.adapterId,
            profile.accountId, 'game:checkins');
          const previous = dedupLedger.get(key)?.status;
          if (previous === RUN_STATUS.ALREADY_DONE && !profile.roles?.length &&
              ['miyoushe', 'kurobbs'].includes(profile.adapterId)) {
            dedupLedger.delete(key);
            if (profile.lastStatus !== RUN_STATUS.NEEDS_HUMAN_VERIFICATION) profile.lastStatus = null;
          } else if (profile.lastStatus === RUN_STATUS.NEEDS_LOGIN && profile.enableForumTasks &&
              (previous === RUN_STATUS.SUCCESS || previous === RUN_STATUS.ALREADY_DONE)) {
            profile.lastStatus = previous;
            profile.lastForumStatus = RUN_STATUS.NEEDS_LOGIN;
          }
        }
      }
  
      if (Array.isArray(initialState.dailyNotes)) {
        for (const note of initialState.dailyNotes) {
          if (!note || typeof note !== 'object' || !note.accountId || !note.gameId) continue;
          dailyNotes.set(makeNoteKey(note), deepClone(note));
        }
      }
    }
  
    function addAccount({
      adapterId,
      alias,
      channel = 'official',
      enabledGames,
      enableForumTasks = true,
      enableDailyNote = true,
    }) {
      if (!adapterId || typeof adapterId !== 'string') {
        throw new TypeError('adapterId must be a non-empty string');
      }
      if (!alias || typeof alias !== 'string') {
        throw new TypeError('alias must be a non-empty string');
      }
      if (!CHANNELS.includes(channel)) {
        throw new TypeError(`Invalid channel "${channel}". Expected one of: ${CHANNELS.join(', ')}`);
      }
  
      const accountId = nextId();
      const resolvedGames = Array.isArray(enabledGames)
        ? [...enabledGames]
        : [...(DEFAULT_ADAPTER_GAMES.get(adapterId) ?? [])];
  
      const profile = {
        accountId,
        adapterId,
        alias,
        channel,
        enabledGames: resolvedGames,
        enableForumTasks: Boolean(enableForumTasks),
        enableDailyNote: Boolean(enableDailyNote),
        vaultKey: `vault://${adapterId}/${accountId}`,
        roles: [],
        lastStatus: null,
        lastForumStatus: null,
        authHint: null,
        humanVerifyUrl: null,
        lastRunAt: null,
        createdAt: new Date(clock()).toISOString(),
      };
  
      accounts.set(accountId, profile);
      return deepClone(profile);
    }
  
    function updateAccount(accountId, patch) {
      const existing = accounts.get(accountId);
      if (!existing) {
        throw new Error(`Account not found: ${accountId}`);
      }
      if (!patch || typeof patch !== 'object') {
        return deepClone(existing);
      }
  
      for (const [key, value] of Object.entries(patch)) {
        if (!ALLOWED_UPDATE_FIELDS.has(key)) {
          continue;
        }
        if (key === 'channel' && !CHANNELS.includes(value)) {
          throw new TypeError(`Invalid channel "${value}". Expected one of: ${CHANNELS.join(', ')}`);
        }
        existing[key] = deepClone(value);
      }
      return deepClone(existing);
    }
  
    function removeAccount(accountId) {
      if (!accounts.has(accountId)) {
        return false;
      }
      accounts.delete(accountId);
      clearAccountProgress(accountId);
      return true;
    }
  
    function clearAccountProgress(accountId) {
      for (const [key, entry] of dedupLedger.entries()) {
        const keyAccountId = key.split('|')[2];
        if (entry?.accountId === accountId || keyAccountId === accountId) {
          dedupLedger.delete(key);
        }
      }
  
      for (const [key, note] of dailyNotes.entries()) {
        if (note?.accountId === accountId) {
          dailyNotes.delete(key);
        }
      }
    }
  
    function getAccount(accountId) {
      const existing = accounts.get(accountId);
      return existing ? deepClone(existing) : null;
    }
  
    function listAccounts(adapterId) {
      const items = [];
      for (const account of accounts.values()) {
        if (adapterId === undefined || account.adapterId === adapterId) {
          items.push(deepClone(account));
        }
      }
      return items;
    }
  
    function makeDedupKey(localDate, adapterId, accountId, scope) {
      return `${localDate}|${adapterId}|${accountId}|${scope}`;
    }
  
    function hasCompleted(key) {
      return dedupLedger.has(key);
    }
  
    function markCompleted(key, record = {}) {
      const [localDateFromKey, adapterIdFromKey, accountIdFromKey, scopeFromKey] =
        String(key).split('|');
      const stored = {
        ...deepClone(record),
        key,
        localDate: record?.localDate ?? localDateFromKey,
        adapterId: record?.adapterId ?? adapterIdFromKey,
        accountId: record?.accountId ?? accountIdFromKey,
        scope: record?.scope ?? scopeFromKey,
        recordedAt: record?.recordedAt ?? new Date(clock()).toISOString(),
      };
      dedupLedger.set(key, stored);
      return deepClone(stored);
    }
  
    function getDailyLog(localDate) {
      const log = {};
      for (const [key, record] of dedupLedger.entries()) {
        if (record?.localDate === localDate || key.startsWith(`${localDate}|`)) {
          log[key] = deepClone(record);
        }
      }
      return log;
    }
  
    function saveDailyNote(note) {
      if (!note?.accountId || !note?.gameId) {
        throw new TypeError('Daily note must include accountId and gameId');
      }
      const cloned = deepClone(note);
      dailyNotes.set(makeNoteKey(cloned), cloned);
      return deepClone(cloned);
    }

    function removeDailyNote({ accountId, gameId, uid } = {}) {
      if (!accountId || !gameId) return false;
      if (uid !== undefined && uid !== null && uid !== '') {
        const exactKey = makeNoteKey({ accountId, gameId, uid });
        if (dailyNotes.delete(exactKey)) return true;
      }
      let removed = false;
      for (const [key, note] of dailyNotes.entries()) {
        if (
          note?.accountId === accountId &&
          note?.gameId === gameId &&
          (uid === undefined || uid === null || uid === '' || String(note.uid ?? 'default') === String(uid))
        ) {
          dailyNotes.delete(key);
          removed = true;
        }
      }
      return removed;
    }

    function listDailyNotes(accountId) {
      const notes = [];
      for (const note of dailyNotes.values()) {
        if (accountId === undefined || note.accountId === accountId) {
          notes.push(deepClone(note));
        }
      }
      return notes;
    }
  
    function exportState() {
      const cutoffMs = clock() - 35 * 86400000;
      const dedupObj = {};
      for (const [key, record] of dedupLedger.entries()) {
        const dateCandidate = record?.recordedAt || record?.completedAt || record?.localDate || String(key).split('|')[0];
        const recMs = dateCandidate ? Date.parse(dateCandidate) : NaN;
        if (Number.isFinite(recMs) && recMs < cutoffMs) {
          dedupLedger.delete(key);
          continue;
        }
        dedupObj[key] = deepClone(record);
      }
      return {
        version: 1,
        accounts: listAccounts(),
        dedupLedger: dedupObj,
        dailyNotes: listDailyNotes(),
      };
    }
  
    function exportSanitizedBackup() {
      return sanitizeBackupPayload(exportState());
    }
  
    return {
      addAccount,
      updateAccount,
      removeAccount,
      clearAccountProgress,
      getAccount,
      listAccounts,
      makeDedupKey,
      hasCompleted,
      markCompleted,
      getDailyLog,
      saveDailyNote,
      removeDailyNote,
      listDailyNotes,
      exportState,
      exportSanitizedBackup,
    };
  }

  // --- src/orchestrator.mjs ---
  const GAME_DEDUP_SCOPE = 'game:checkins';
  const FORUM_DEDUP_SCOPE = 'forum:tasks';
  
  function wrapBridgeForAdapter(bridge, adapter) {
    const source = bridge && typeof bridge === 'object' ? bridge : {};
    if (typeof source.http?.request !== 'function') {
      return source;
    }
  
    return {
      ...source,
      http: {
        ...source.http,
        request(req, ...rest) {
          if (typeof req === 'string' || req instanceof URL) {
            const safeUrl = assertAllowedHost(adapter, String(req));
            return source.http.request(safeUrl, ...rest);
          }
          const safeUrl = assertAllowedHost(adapter, req?.url);
          return source.http.request(
            { ...req, adapterId: req?.adapterId ?? adapter.id, url: safeUrl },
            ...rest,
          );
        },
      },
    };
  }
  
  function toDegradedResult(adapter, err) {
    return {
      status: RUN_STATUS.DEGRADED_WEBVIEW,
      portalUrl: adapter?.checkinPortalUrl ?? null,
      error: err?.message ?? String(err),
      errorCode: err?.code ?? null,
    };
  }
  
  function extractNotesArray(result) {
    if (Array.isArray(result)) {
      return result;
    }
    if (Array.isArray(result?.notes)) {
      return result.notes;
    }
    return [];
  }
  
  function isComplete(status) {
    return status === RUN_STATUS.SUCCESS || status === RUN_STATUS.ALREADY_DONE;
  }
  
  function createCommunityOrchestrator({
    bridge,
    registry = createAdapterRegistry(),
    store = createAccountStore(),
    clock = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    nearCapRatio = 0.9,
  } = {}) {
    function saveNotes(accountId, rawNotes) {
      const saved = [];
      for (const note of rawNotes) {
        if (!note || typeof note !== 'object' || !note.gameId) {
          continue;
        }
        saved.push(
          store.saveDailyNote({
            ...note,
            accountId: note.accountId ?? accountId,
          }),
        );
      }
      return saved;
    }
  
    function haltForHumanVerify(account, localDate, verifyUrl, gameCheckin, forumTasks) {
      const resolvedUrl = verifyUrl ?? null;
      store.updateAccount(account.accountId, {
        lastStatus: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        lastForumStatus: forumTasks?.status ?? null,
        authHint: null,
        humanVerifyUrl: resolvedUrl,
        lastRunAt: new Date(clock()).toISOString(),
      });
      return {
        accountId: account.accountId,
        adapterId: account.adapterId,
        channel: account.channel,
        localDate,
        status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
        humanVerifyUrl: resolvedUrl,
        gameCheckin,
        forumTasks,
        notes: [],
      };
    }
  
    // Validate through a read-only lookup. A check is not an attendance action.
    async function confirmLogin(accountId, { fresh = true } = {}) {
      const account = store.getAccount(accountId);
      const adapter = registry.get(account?.adapterId);
      if (!account || !adapter) return { completed: false, message: '账号已移除' };
      const name = adapter.nameZh;
      if (!fresh && account.lastStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
        return { completed: false, message: `${name}需要安全验证，请点「手动验证」` };
      }
      const target = {
        kurobbs: '鸣潮', skland: '明日方舟或终末地', miyoushe: '原神、星穹铁道或绝区零', nte: '异环',
      }[adapter.id] ?? '游戏';
      let result;
      try {
        result = await adapter.inspectAccount(wrapBridgeForAdapter(bridge, adapter), { ...account, roles: [] });
      } catch {
        // Keep the encrypted login available for a later retry.
      }
      if (!store.getAccount(accountId)) return { completed: false, message: '账号已移除' };
      const verified = result?.status === RUN_STATUS.SUCCESS && Array.isArray(result.roles);
      const roleIds = roles => (roles ?? []).map(r =>
        [r.gameId, r.serverId ?? r.region, r.roleId ?? r.uid].join('/')).sort().join('|');
      // Older accounts might not have stored any roles. A first read-only
      // lookup must not erase a real check-in made before the upgrade.
      const firstLookup = !fresh && !account.roles?.length && account.loginState !== 'unbound';
      const changed = verified && !firstLookup && roleIds(account.roles) !== roleIds(result.roles);
      if (changed || (fresh && !verified)) store.clearAccountProgress(accountId);
      const reset = (fresh && !verified) || changed || !isComplete(account.lastStatus);
      const patch = {
        ...(verified ? { roles: result.roles } : fresh ? { roles: [] } : {}),
        ...(reset ? { lastStatus: null, humanVerifyUrl: null } : {}),
        ...(fresh || changed ? { lastForumStatus: null } : {}),
        loginState: verified ? (result.roles.length ? 'verified' : 'unbound') : 'pending',
        authHint: null,
      };
      if (result?.status === RUN_STATUS.NEEDS_LOGIN) {
        const authHint = result.authHint ?? '游戏授权未通过';
        store.updateAccount(accountId, { ...patch, lastStatus: result.status, authHint });
        return { completed: false, message: `${name} · ${authHint}` };
      }
      if (result?.status === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
        store.updateAccount(accountId, { ...patch, lastStatus: result.status, lastForumStatus: null,
          lastRunAt: new Date(clock()).toISOString(), humanVerifyUrl: result.humanVerifyUrl ?? adapter.loginUrl });
        return { completed: false, message: `${name}需要安全验证，请点「手动验证」` };
      }
      store.updateAccount(accountId, patch);
      if (!verified) {
        return { completed: false, message: `${name}暂时无法读取角色，请稍后点「检查登录」` };
      }
      const roles = result.roles;
      const label = roles.length === 1 ? roles[0].roleName || roles[0].nickname || '1 个角色' : `${roles.length} 个角色`;
      return {
        completed: true,
        message: roles.length
          ? `${name}已登录 · ${adapter.id === 'kurobbs' ? '鸣潮 ' : ''}${label}`
          : `${name}已登录，未找到绑定的${target}角色`,
      };
    }
  
    async function runAccount(
      accountId,
      { includeForumTasks = true, refreshNotes = true } = {},
    ) {
      const account = store.getAccount(accountId);
      if (!account) {
        throw new Error(`Account not found: ${accountId}`);
      }
  
      const localDate = formatLocalDate(clock());
      const lastRunLocalDate = account.lastRunAt ? formatLocalDate(account.lastRunAt) : null;
      if (
        account.lastStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION &&
        lastRunLocalDate === localDate
      ) {
        const forumPaused = account.lastForumStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION;
        const paused = {
          status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
          humanVerifyUrl: account.humanVerifyUrl ?? null,
          skipped: true,
        };
        return {
          accountId,
          adapterId: account.adapterId,
          channel: account.channel,
          localDate,
          status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
          humanVerifyUrl: account.humanVerifyUrl ?? null,
          gameCheckin: forumPaused ? { status: RUN_STATUS.ALREADY_DONE, skipped: true } : paused,
          forumTasks: forumPaused ? paused : null,
          notes: [],
        };
      }
  
      const adapter = registry.get(account.adapterId);
      if (!adapter) {
        const error = `Adapter not registered: ${account.adapterId}`;
        store.updateAccount(accountId, {
          lastStatus: RUN_STATUS.DEGRADED_WEBVIEW,
          lastRunAt: new Date(clock()).toISOString(),
        });
        return {
          accountId,
          adapterId: account.adapterId,
          channel: account.channel,
          localDate,
          status: RUN_STATUS.DEGRADED_WEBVIEW,
          portalUrl: null,
          gameCheckin: { status: RUN_STATUS.DEGRADED_WEBVIEW, error },
          forumTasks: null,
          notes: [],
        };
      }
  
      const guardedBridge = wrapBridgeForAdapter(bridge, adapter);
      const gameDedupKey = store.makeDedupKey(
        localDate,
        account.adapterId,
        account.accountId,
        GAME_DEDUP_SCOPE,
      );
      const forumDedupKey = store.makeDedupKey(
        localDate,
        account.adapterId,
        account.accountId,
        FORUM_DEDUP_SCOPE,
      );
  
      let gameCheckin;
      if (store.hasCompleted(gameDedupKey)) {
        gameCheckin = { status: RUN_STATUS.ALREADY_DONE, skipped: true };
      } else {
        try {
          gameCheckin = await adapter.runGameCheckins(guardedBridge, account, {
            sleep,
            localDate,
          });
        } catch (err) {
          gameCheckin = toDegradedResult(adapter, err);
          store.updateAccount(accountId, {
            lastStatus: RUN_STATUS.DEGRADED_WEBVIEW,
            authHint: null,
            lastForumStatus: null,
            lastRunAt: new Date(clock()).toISOString(),
          });
          return {
            accountId,
            adapterId: account.adapterId,
            channel: account.channel,
            localDate,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: adapter.checkinPortalUrl,
            gameCheckin,
            forumTasks: null,
            notes: [],
          };
        }
  
        if (gameCheckin?.status === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
          return haltForHumanVerify(
            account,
            localDate,
            gameCheckin.humanVerifyUrl ?? adapter.loginUrl,
            gameCheckin,
            null,
          );
        }
  
        if (
          gameCheckin?.status === RUN_STATUS.SUCCESS ||
          gameCheckin?.status === RUN_STATUS.ALREADY_DONE
        ) {
          store.markCompleted(gameDedupKey, {
            accountId,
            adapterId: account.adapterId,
            channel: account.channel,
            localDate,
            scope: GAME_DEDUP_SCOPE,
            status: gameCheckin.status,
          });
        }
      }
  
      let forumTasks = null;
      const stopAfterLoginError = gameCheckin?.status === RUN_STATUS.NEEDS_LOGIN ||
        gameCheckin?.reason === 'NO_BOUND_ROLE' ||
        (adapter.id === 'skland' && gameCheckin?.status === RUN_STATUS.DEGRADED_WEBVIEW && !gameCheckin.partialSuccess);
      if (isComplete(gameCheckin?.status) && includeForumTasks && account.enableForumTasks) {
        if (store.hasCompleted(forumDedupKey)) {
          forumTasks = { status: RUN_STATUS.ALREADY_DONE, skipped: true };
        } else {
          try {
            forumTasks = await adapter.runForumTasks(guardedBridge, account, {
              sleep,
              localDate,
            });
          } catch (err) {
            forumTasks = toDegradedResult(adapter, err);
          }
  
          if (forumTasks?.status === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
            return haltForHumanVerify(
              account,
              localDate,
              forumTasks.humanVerifyUrl ?? adapter.loginUrl,
              gameCheckin,
              forumTasks,
            );
          }
  
          if (
            forumTasks?.status === RUN_STATUS.SUCCESS ||
            forumTasks?.status === RUN_STATUS.ALREADY_DONE
          ) {
            store.markCompleted(forumDedupKey, {
              accountId,
              adapterId: account.adapterId,
              channel: account.channel,
              localDate,
              scope: FORUM_DEDUP_SCOPE,
              status: forumTasks.status,
            });
          }
        }
      }
  
      let notes = [];
      let notesError = null;
      if (!stopAfterLoginError && refreshNotes && account.enableDailyNote) {
        try {
          const fetched = await adapter.fetchDailyNotes(guardedBridge, account, {
            localDate,
          });
          notes = saveNotes(accountId, extractNotesArray(fetched));
        } catch (err) {
          notesError = err?.message ?? String(err);
        }
      }
  
      // Forum authorization is independent of game attendance.
      const status = gameCheckin?.status ?? RUN_STATUS.FAILED;
      store.updateAccount(accountId, {
        lastStatus: status,
        lastForumStatus: forumTasks?.status ?? null,
        authHint: gameCheckin?.authHint ?? forumTasks?.authHint ?? null,
        ...(status === RUN_STATUS.NEEDS_LOGIN ? { loginState: 'pending' } : {}),
        ...(gameCheckin?.reason === 'NO_BOUND_ROLE' ? { loginState: 'unbound', roles: [] } : {}),
        ...(!gameCheckin?.skipped && isComplete(status) ? { loginState: 'verified' } : {}),
        humanVerifyUrl: null,
        lastRunAt: new Date(clock()).toISOString(),
      });
  
      const result = {
        accountId,
        adapterId: account.adapterId,
        channel: account.channel,
        localDate,
        status,
        gameCheckin,
        forumTasks,
        notes,
      };
      if (status === RUN_STATUS.DEGRADED_WEBVIEW) {
        result.portalUrl = adapter.checkinPortalUrl;
      }
      if (notesError !== null) {
        result.notesError = notesError;
      }
      return result;
    }
  
    async function runAll(opts = {}) {
      const localDate = formatLocalDate(clock());
      const accounts = store.listAccounts();
      const accountResults = [];
  
      for (const account of accounts) {
        try {
          accountResults.push(await runAccount(account.accountId, opts));
        } catch (err) {
          const adapter = registry.get(account.adapterId);
          accountResults.push({
            accountId: account.accountId,
            adapterId: account.adapterId,
            channel: account.channel,
            localDate,
            status: RUN_STATUS.DEGRADED_WEBVIEW,
            portalUrl: adapter?.checkinPortalUrl ?? null,
            error: err?.message ?? String(err),
            gameCheckin: toDegradedResult(adapter, err),
            forumTasks: null,
            notes: [],
          });
        }
      }
  
      let succeeded = 0;
      let alreadyDone = 0;
      let needsHumanVerify = 0;
      let degraded = 0;
      let failed = 0;
      let needsLogin = 0;
  
      for (const res of accountResults) {
        switch (res.status) {
          case RUN_STATUS.SUCCESS:
            succeeded += 1;
            break;
          case RUN_STATUS.ALREADY_DONE:
            alreadyDone += 1;
            break;
          case RUN_STATUS.NEEDS_HUMAN_VERIFICATION:
            needsHumanVerify += 1;
            break;
          case RUN_STATUS.DEGRADED_WEBVIEW:
            degraded += 1;
            break;
          case RUN_STATUS.NEEDS_LOGIN:
            needsLogin += 1;
            break;
          default:
            failed += 1;
            break;
        }
      }
  
      const totalAccounts = accountResults.length;
      const shouldCelebrate =
        totalAccounts > 0 &&
        needsHumanVerify === 0 &&
        degraded === 0 &&
        failed === 0 &&
        needsLogin === 0 &&
        accountResults.every(r => !r.forumTasks || isComplete(r.forumTasks.status)) &&
        succeeded + alreadyDone === totalAccounts;
  
      return {
        localDate,
        accountResults,
        summary: {
          totalAccounts,
          succeeded,
          alreadyDone,
          needsLogin,
          needsHumanVerify,
          degraded,
          failed,
        },
        shouldCelebrate,
      };
    }
  
    async function resumeAfterHumanVerify(accountId, opts = {}) {
      const account = store.getAccount(accountId);
      if (!account) {
        throw new Error(`Account not found: ${accountId}`);
      }
  
      const openVerify = bridge?.interactiveWebView?.openHumanVerify;
      if (typeof openVerify !== 'function') {
        return {
          completed: false,
          status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
          humanVerifyUrl: account.humanVerifyUrl ?? null,
          accountResult: null,
        };
      }
  
      const verifyResult = await openVerify({
        accountId: account.accountId,
        adapterId: account.adapterId,
        url: account.humanVerifyUrl ?? null,
      });
  
      if (verifyResult?.completed !== true) {
        return {
          completed: false,
          status: RUN_STATUS.NEEDS_HUMAN_VERIFICATION,
          humanVerifyUrl: account.humanVerifyUrl ?? null,
          accountResult: null,
        };
      }
  
      store.updateAccount(accountId, {
        lastStatus: null,
        humanVerifyUrl: null,
      });
      const accountResult = await runAccount(accountId, opts);
      return {
        completed: true,
        status: accountResult.status,
        accountResult,
      };
    }
  
    async function refreshDailyNotes(accountId) {
      const targets =
        accountId !== undefined
          ? [store.getAccount(accountId)].map((acc) => {
              if (!acc) throw new Error(`Account not found: ${accountId}`);
              return acc;
            })
          : store.listAccounts().filter((acc) => acc.enableDailyNote);
  
      const localDate = formatLocalDate(clock());
      const projected = [];
  
      for (const account of targets) {
        const adapter = registry.get(account.adapterId);
        if (adapter) {
          try {
            const guardedBridge = wrapBridgeForAdapter(bridge, adapter);
            const fetched = await adapter.fetchDailyNotes(guardedBridge, account, {
              localDate,
            });
            saveNotes(account.accountId, extractNotesArray(fetched));
          } catch {
            // Keep existing cached notes untouched when refresh fails.
          }
        }
  
        const nowMs = clock();
        for (const note of store.listDailyNotes(account.accountId)) {
          projected.push(projectDailyNote(note, nowMs, { nearCapRatio }));
        }
      }
  
      return projected;
    }
  
    function getPetNotificationState(nowMs = clock()) {
      const localDate = formatLocalDate(nowMs);
      const accounts = store.listAccounts();
  
      let uncheckedCount = 0;
      let pendingForum = false;
      let needsHumanVerifyCount = 0;
  
      for (const account of accounts) {
        if (account.lastStatus === RUN_STATUS.NEEDS_HUMAN_VERIFICATION) {
          needsHumanVerifyCount += 1;
        }
        const gameDone = store.hasCompleted(
          store.makeDedupKey(localDate, account.adapterId, account.accountId, GAME_DEDUP_SCOPE),
        );
        const forumDone =
          !account.enableForumTasks ||
          store.hasCompleted(
            store.makeDedupKey(localDate, account.adapterId, account.accountId, FORUM_DEDUP_SCOPE),
          );
        if (!gameDone) uncheckedCount += 1;
        if (!forumDone) pendingForum = true;
      }
  
      const nearCapGames = store
        .listDailyNotes()
        .map((note) => projectDailyNote(note, nowMs, { nearCapRatio }))
        .filter((note) => note.isNearCap);
  
      const shouldCelebrate =
        accounts.length > 0 && uncheckedCount === 0 && !pendingForum && needsHumanVerifyCount === 0;
  
      return {
        uncheckedCount,
        needsHumanVerifyCount,
        nearCapGames,
        shouldCelebrate,
      };
    }
  
    return {
      confirmLogin,
      runAccount,
      runAll,
      resumeAfterHumanVerify,
      refreshDailyNotes,
      getPetNotificationState,
    };
  }

  const api = Object.freeze({ ADAPTER_MODES, CHANNELS, RUN_STATUS, formatLocalDate, md5Hex, sha256Hex, hmacSha256Hex, HostNotAllowedError, assertAllowedHost, sanitizeBackupPayload, DEFAULT_ADAPTERS, ADAPTER_REGISTRY, createAdapterRegistry, MIYOUSHE_SALTS, createMiyousheDsHeader, createMiyousheDs2Header, createMiyousheAdapter, createKurobbsAdapter, createSklandSignHeaders, createSklandAdapter, createNteAdapter, createAccountStore, DEFAULT_STAMINA_RULES, createManualDailyNote, projectDailyNote, createCommunityOrchestrator });
  root.OmniCommunityCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
