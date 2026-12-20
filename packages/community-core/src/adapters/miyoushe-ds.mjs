import { md5Hex } from '../crypto-pure.mjs';

export const MIYOUSHE_APP_VERSION = '2.71.1';

// Public MiYouShe CN v2.71.1 / classic 4X & 6X DS salts (UIGF-org/mihoyo-api-collect).
// Callers may override via options.salts / options.salt if MiYouShe rotates salts.
export const MIYOUSHE_SALTS = Object.freeze({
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

export function createMiyousheDsHeader({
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

export function createMiyousheDs2Header({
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
