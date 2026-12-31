'use strict';

// All paths are selected here in the main process. The renderer can request a
// snapshot, never a path, SQL statement, account or individual session.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { keyDay } = require('./local-day.js');

const ranges = ['today', '7d', '30d', 'all'];
const filename = 'token-usage-cache.json';
// Budget projected records, not source bytes. A single skipped message can be
// gigabytes long. Keep the disposable app cache and deduplication sets bounded.
const CACHE_VERSION = 2, MAX_CACHE_BYTES = 32 * 1024 * 1024;
const MAX_ROWS = 250000, MAX_FILES = 30000;
const limit = new Error('projection limit');
function retain(rows, row) {
  if (rows.length >= MAX_ROWS) throw limit;
  rows.push(row);
}
const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 32);
const observed = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const count = n => observed(n) ?? 0;
const combined = (a, b) => a == null && b == null ? null : observed(count(a) + count(b));
const money = n => Number.isFinite(n) && n >= 0 ? n : null;
const dateKey = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && keyDay(new Date(s + 'T12:00')) === s;
function timestamp(value) {
  if (typeof value === 'string' && /^\d{10,16}$/.test(value)) value = Number(value);
  const at = typeof value === 'number' ? (value < 1e11 ? value * 1000 : value) : Date.parse(value);
  return at >= Date.UTC(2000, 0) && at < Date.UTC(2100, 0) ? at : 0;
}
function modelName(value) {
  // Model identifiers may include a provider prefix, but never a user path,
  // address, key, or free-form metadata.
  return typeof value === 'string' && value.length <= 96 &&
    /^(?:[a-z0-9][\w.-]{0,31}\/)?[a-z0-9][\w.:-]*$/i.test(value) &&
    !/(?:sk-|gh[pousr]_|github_pat_|AIza|eyJ|xox[baprs]-|AKIA|api[_-]?key|oauth|bearer|cookie|password|secret|token\b|token_|[a-z\d]{32}|\.\.|^(?:users?|home|private|tmp|var|etc|root|documents|desktop|appdata)\/|\.(?:jsonl?|db|sqlite|log|txt|pem|key)$)/i.test(value) ? value : '';
}

// A byte cursor projects JSON onto a fixed schema. Never decode a whole log
// line, an unknown value, or a content/tool subtree. Even a very long quoted
// value can be skipped across blocks without allocating a string for it.
const NUM = 1, STR = 2, TIME = 3;
const numbers = (...keys) => Object.fromEntries(keys.map(key => [key, NUM]));
function project(file, schema, onLine, types) {
  const fd = fs.openSync(file, 'r');
  const block = Buffer.allocUnsafe(256 * 1024);
  let bytes = block.subarray(0, 0), pos = 0, end = 0, bad = 0, remaining;
  const invalid = new Error('invalid record');
  const skip = new Error('unrelated record');
  function fill() {
    // A writer can keep appending while we scan. Stop at the original EOF.
    const n = remaining ? fs.readSync(fd, block, 0, Math.min(block.length, remaining), null) : 0;
    remaining -= n;
    bytes = block.subarray(0, n);
    pos = 0;
    boundary();
    return n;
  }
  function boundary() {
    const newline = onLine ? bytes.indexOf(10, pos) : -1;
    end = newline < 0 ? bytes.length : newline;
  }
  function peek() {
    if (pos === bytes.length && !fill()) return -1;
    return pos === end ? -1 : bytes[pos];
  }
  function space() {
    let c;
    while ((c = peek()) === 32 || c === 13 || c === 9 || c === 10) pos++;
    return c;
  }
  function quoted(keep) {
    pos++;
    let str = '', escaped = false;
    for (;;) {
      if (peek() < 0) throw invalid;
      const next = bytes.indexOf(34, pos);
      const stop = next < 0 || next >= end ? end : next;
      let i = stop;
      while (i > pos && bytes[i - 1] === 92) i--;
      escaped = Boolean(((stop - i) & 1) ^ (i === pos && escaped ? 1 : 0));
      // Projected metadata is ASCII. Escaped keys and free text are never needed.
      if (keep && (str.length + stop - pos > 192 || escaped)) keep = false;
      if (keep) str += bytes.toString('utf8', pos, stop);
      pos = stop;
      if (stop === end) continue;
      pos++;
      if (!escaped) return keep ? str : undefined;
      escaped = false;
    }
  }
  function value(shape, depth) {
    if (depth > 96) throw invalid;
    const c = space();
    if (c === 34) return quoted(shape === STR || shape === TIME);
    if (c === 123 || c === 91) {
      const array = c === 91, close = array ? 93 : 125;
      const collect = shape && typeof shape === 'object' && Array.isArray(shape) === array;
      const out = collect ? (array ? [] : Object.create(null)) : null;
      pos++;
      if (space() === close) { pos++; return out; }
      for (;;) {
        let key, child;
        if (array) child = collect && shape[0];
        else {
          if (space() !== 34) throw invalid;
          key = quoted(collect);
          if (space() !== 58) throw invalid;
          pos++;
          child = collect && Object.hasOwn(shape, key) && shape[key];
        }
        const part = value(child, depth + 1);
        if (child && part != null) {
          if (array) {
            // Retain only projected usage, never the raw message array.
            const row = shape[1](part);
            if (row) retain(out, row);
          }
          else out[key] = part;
          if (!depth && types && key === 'type' && !types.includes(part)) throw skip;
        }
        const sep = space();
        if (sep !== close && sep !== 44) throw invalid;
        pos++;
        if (sep === close) return out;
      }
    }
    if (c < 0) throw invalid;
    let literal = '';
    while (peek() > 32 && ![44, 93, 125].includes(bytes[pos])) {
      if (!shape) { pos++; continue; }
      if (literal.length >= 40) throw invalid;
      literal += String.fromCharCode(bytes[pos++]);
    }
    if (!shape) return;
    if (['null', 'false', 'true'].includes(literal)) return;
    if (!/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(literal)) throw invalid;
    if (shape === NUM || shape === TIME) return Number(literal);
  }
  try {
    remaining = fs.fstatSync(fd).size;
    if (fill() && bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) pos = 3;
    if (!onLine) {
      const result = value(typeof schema === 'function' ? schema(space()) : schema, 0);
      if (space() !== -1 || !result) throw invalid;
      return result;
    }
    while (bytes.length) {
      try {
        if (space() !== -1) {
          const record = value(schema, 0);
          if (!record || space() !== -1) throw invalid;
          onLine(record);
        }
      } catch (error) {
        if (error === invalid) bad++;
        else if (error !== skip) throw error;
      }
      while (end === bytes.length && fill()) { /* Discard the rest of an unrelated or broken line. */ }
      if (!bytes.length) break;
      pos = end + 1;
      boundary();
    }
    return bad;
  } finally { block.fill(0); fs.closeSync(fd); }
}

const codexFields = numbers('input_tokens', 'cached_input_tokens', 'cache_write_input_tokens',
  'output_tokens', 'reasoning_output_tokens', 'total_tokens');
const codexShape = {
  type: STR, timestamp: TIME, model: STR, payload: {
    type: STR, id: STR, model: STR, timestamp: TIME,
    info: { model: STR, total_token_usage: codexFields, last_token_usage: codexFields }
  }
};
const claudeShape = {
  type: STR, timestamp: TIME, requestId: STR, sessionId: STR,
  message: { role: STR, model: STR, id: STR, usage: numbers('input_tokens', 'output_tokens',
    'cache_read_input_tokens', 'cache_creation_input_tokens') }
};
const geminiShape = {
  timestamp: TIME, model: STR, id: STR, tokens: numbers('input', 'output', 'cached', 'thoughts', 'total')
};
const exactFields = numbers('inputTokens', 'outputTokens', 'thinkingTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens');
const estimatedFields = numbers('inputTokens', 'outputTokens', 'totalTokens', 'estimatedTurnCount');
const kpiFields = numbers('totalConversations', 'desktopConversations', 'cliConversations', 'swarmConversations',
  'subagentConversations', 'totalTurns', 'exactCoveragePercent', 'activeDays', 'estimatedCostUsd', 'cacheSavingsUsd');

function readOverview(file) {
  const { day, offset_seconds, kpi } = project(file, {
    day: STR, offset_seconds: NUM, kpi: { exact: exactFields, estimated: estimatedFields, ...kpiFields }
  });
  if (!dateKey(day) || !kpi || ![kpi.exact, kpi.estimated].some(m => observed(m?.totalTokens) != null)) throw Error();
  function projectCounts(keys, data) {
    return Object.fromEntries(Object.keys(keys).map(k => [k, observed(data?.[k])]));
  }
  return {
    day, offset_seconds: Number.isInteger(offset_seconds) && Math.abs(offset_seconds) <= 50400 ? offset_seconds : null,
    exact: projectCounts(exactFields, kpi.exact), estimated: projectCounts(estimatedFields, kpi.estimated),
    ...projectCounts(kpiFields, kpi), exactCoveragePercent: money(kpi.exactCoveragePercent),
    estimatedCostUsd: money(kpi.estimatedCostUsd), cacheSavingsUsd: money(kpi.cacheSavingsUsd)
  };
}

function usage(input, output, cacheRead, cacheWrite, reasoning, total) {
  return { input: observed(input), output: observed(output), cacheRead: observed(cacheRead),
    cacheWrite: observed(cacheWrite), reasoning: observed(reasoning), total: count(total) };
}
function codexUsage(u) {
  // Codex cached input and reasoning output are subsets of input and output.
  return usage(u.input_tokens, u.output_tokens, u.cached_input_tokens, u.cache_write_input_tokens,
    u.reasoning_output_tokens, u.total_tokens ?? count(u.input_tokens) + count(u.output_tokens));
}
function readCodex(file, fallback) {
  const uuid = path.basename(file).match(/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\.jsonl$/i);
  let session = uuid ? digest(uuid[1]) : fallback, model = '', previous = -1;
  const rows = [];
  const bad = project(file, codexShape, record => {
    const p = record.payload;
    if (!p) return;
    if (record.type === 'session_meta' && p.id) session = digest(p.id);
    if (record.type === 'turn_context' || record.type === 'session_meta') {
      model = modelName(p.model || record.model) || model;
      return;
    }
    if (record.type !== 'event_msg' || p.type !== 'token_count' || !p.info) return;
    const at = timestamp(record.timestamp ?? p.timestamp);
    const snapshot = p.info.total_token_usage && codexUsage(p.info.total_token_usage);
    const cumulative = !!snapshot?.total;
    const u = cumulative ? snapshot : p.info.last_token_usage && codexUsage(p.info.last_token_usage);
    if (!at || !u?.total || (cumulative && u.total === previous)) return;
    if (cumulative) previous = u.total;
    retain(rows, { at, model: modelName(p.info.model || p.model || record.model) || model, cumulative, ...u });
  }, ['session_meta', 'turn_context', 'event_msg']);
  const alias = session === fallback ? digest(path.basename(file, '.jsonl')) : '';
  return { session, alias, rows, bad };
}
function readClaude(file, fallback) {
  const rows = [];
  const bad = project(file, claudeShape, record => {
    const m = record.message, u = m?.usage, at = timestamp(record.timestamp);
    if (!at || !u || (record.type !== 'assistant' && m.role !== 'assistant') || (m.role && m.role !== 'assistant')) return;
    const total = count(u.input_tokens) + count(u.output_tokens) + count(u.cache_read_input_tokens) + count(u.cache_creation_input_tokens);
    if (!count(total)) return;
    retain(rows, {
      at, model: modelName(m.model), session: record.sessionId ? digest(record.sessionId) : fallback,
      message: m.id ? digest(m.id) : '', request: record.requestId ? digest(record.requestId) : '',
      ...usage(u.input_tokens, u.output_tokens, u.cache_read_input_tokens, u.cache_creation_input_tokens, null, total)
    });
  }, ['assistant']);
  return { rows, bad };
}
function readGemini(file, fallback) {
  function message(m) {
    const t = m.tokens, at = timestamp(m.timestamp);
    if (!at || !t) return;
    const total = count(t.total ?? count(t.input) + count(t.output) + count(t.thoughts));
    if (total) return { at, model: modelName(m.model), message: m.id ? digest(m.id) : '',
      ...usage(t.input, t.output, t.cached, null, t.thoughts, total) };
  }
  const stream = [geminiShape, message];
  const root = project(file, first => first === 91 ? stream :
    { ...geminiShape, sessionId: STR, messages: stream, records: stream });
  const rows = Array.isArray(root) ? root : root.messages || root.records || [message(root)].filter(Boolean);
  // Session metadata can follow the messages in a JSON object.
  const session = root.sessionId ? digest(root.sessionId) : fallback;
  for (const row of rows) {
    row.session = session;
    if (row.message) row.message = digest(session + row.message);
    if (!row.model) row.model = modelName(root.model);
  }
  return { rows };
}

// A read-only SQLite connection can still create -wal/-shm and write reader
// marks. immutable=1 is safe for checkpointed files, but ignores live WAL
// frames and is not available in Electron 35's Node 22.14. In those two cases
// use a read-only page cursor. It follows ordinary UTF-8 rowid tables only,
// skips unselected record payloads (including overflow text), and fails closed
// on a missing/unstable WAL index or unsupported layout. No database copies.
function readAt(fd, offset, size) {
  const bytes = Buffer.allocUnsafe(size);
  if (fs.readSync(fd, bytes, 0, size, offset) !== size) throw Error();
  return bytes;
}
function walPages(file, pageSize, handles) {
  const pages = new Map();
  if (!statFile(file + '-wal')?.size) return pages;
  if (!statFile(file + '-shm')) throw Error();
  const wal = fs.openSync(file + '-wal', 'r');
  handles.push(wal);
  const shm = fs.openSync(file + '-shm', 'r');
  handles.push(shm);
  const index = readAt(shm, 0, 96), header = readAt(wal, 0, 32);
  const frames = index.readUInt32LE(16);
  if (!index.subarray(0, 48).equals(index.subarray(48)) || index[12] !== 1 ||
      !index.subarray(32, 40).equals(header.subarray(16, 24)) || header.readUInt32BE(8) !== pageSize ||
      32 + frames * (24 + pageSize) > fs.fstatSync(wal).size) throw Error();
  for (let i = 0, at = 32; i < frames; i++, at += 24 + pageSize) {
    const frame = readAt(wal, at, 24);
    if (!frame.subarray(8, 16).equals(header.subarray(16, 24))) throw Error();
    pages.set(frame.readUInt32BE(0), at + 24);
    if (pages.size > MAX_ROWS) throw limit;
  }
  pages.wal = wal;
  pages.verify = () => {
    if (!header.equals(readAt(wal, 0, 32)) || !index.equals(readAt(shm, 0, 96))) throw Error();
  };
  return pages;
}

function projectWal(file, fd, header, table, fields, visit, handles) {
  const pageSize = header.readUInt16BE(16);
  const size = pageSize === 1 ? 65536 : pageSize;
  if (size < 512 || size > 65536 || (size & (size - 1)) || header[20]) throw Error();
  const pages = walPages(file, size, handles);
  function page(n) {
    return pages.has(n) ? readAt(pages.wal, pages.get(n), size) : readAt(fd, (n - 1) * size, size);
  }
  if (page(1).readUInt32BE(56) !== 1) throw Error();
  const seen = new Set();
  function walk(n, callback, level = 0) {
    if (!n || seen.has(n) || level > 32) throw Error();
    seen.add(n);
    if (seen.size > MAX_ROWS) throw limit;
    const b = page(n), start = n === 1 ? 100 : 0, kind = b[start], cells = b.readUInt16BE(start + 3);
    if (kind !== 5 && kind !== 13) throw Error();
    for (let i = 0; i < cells; i++) {
      let pos = b.readUInt16BE(start + (kind === 5 ? 12 : 8) + i * 2);
      if (kind === 5) { walk(b.readUInt32BE(pos), callback, level + 1); continue; }
      function variable() {
        let number = 0;
        for (let j = 0; j < 8; j++) {
          const x = b.readUInt8(pos++);
          number = number * 128 + (x & 127);
          if (x < 128) return number;
        }
        return number * 256 + b.readUInt8(pos++);
      }
      const length = variable(), rowId = variable(), base = pos;
      const min = Math.floor((size - 12) * 32 / 255) - 23;
      const split = min + (length - min) % (size - 4);
      const local = length <= size - 35 ? length : split <= size - 35 ? split : min;
      const headerEnd = base + variable();
      if (headerEnd > base + local || base + local > size) throw Error();
      const columns = [];
      let offset = headerEnd - base;
      while (pos < headerEnd) {
        const type = variable();
        const bytes = type < 12 ? [0, 1, 2, 3, 4, 6, 8, 8, 0, 0, 0, 0][type] : Math.floor((type - 12) / 2);
        columns.push({ type, offset, bytes });
        offset += bytes;
      }
      if (offset !== length) throw Error();
      callback((index, limit = 256) => {
        const col = columns[index];
        if (!col || col.type === 0 || col.bytes > limit) return null;
        const { type, bytes } = col;
        if (type === 8 || type === 9) return type - 8;
        if (type >= 10 && !(type & 1)) return null;
        let data = b.subarray(base + col.offset, base + Math.min(local, col.offset + bytes));
        if (data.length < bytes) {
          let next = b.readUInt32BE(base + local), start = local, hops = 0;
          while (data.length < bytes) {
            if (!next || ++hops > 65536) throw Error();
            const overflow = page(next);
            const from = Math.max(0, col.offset - start);
            if (from < size - 4) data = Buffer.concat([data, overflow.subarray(4 + from, 4 + from + bytes - data.length)]);
            start += size - 4;
            next = overflow.readUInt32BE(0);
          }
        }
        if (type === 7) return data.readDoubleBE();
        if (type === 6) return Number(data.readBigInt64BE());
        return type < 6 ? data.readIntBE(0, bytes) : data.toString('utf8');
      }, rowId);
    }
    if (kind === 5) walk(b.readUInt32BE(start + 8), callback, level + 1);
  }
  let root, columns;
  walk(1, get => {
    if (get(0) !== 'table' || get(1) !== table) return;
    root = get(3);
    const sql = get(4, 65536);
    if (!sql || /WITHOUT\s+ROWID|\bGENERATED\b/i.test(sql)) throw Error();
    // Remove quoted defaults and nested type/constraint arguments before
    // taking the first identifier of each column declaration.
    let body = sql.slice(sql.indexOf('(') + 1, sql.lastIndexOf(')')).replace(/'(?:[^']|'')*'/g, '');
    while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, '');
    columns = body.split(',').map(part => part.trim().match(/^["\x60\[]?(\w+)/)?.[1]?.toLowerCase());
  });
  if (!root || fields.some(key => !columns.includes(key))) throw Error();
  const indexes = fields.map(key => columns.indexOf(key));
  walk(root, (get, rowId) => {
    const row = {};
    fields.forEach((k, i) => { row[k] = get(indexes[i]) ?? (k === 'id' ? rowId : null); });
    visit(row);
  });
  pages.verify?.();
}

function select(file, table, fields, visit) {
  const { DatabaseSync } = require('node:sqlite');
  const fd = fs.openSync(file, 'r'), handles = [fd];
  let db;
  try {
    const header = readAt(fd, 0, 100);
    if (header.toString('ascii', 0, 16) !== 'SQLite format 3\0') throw Error();
    if (header[18] === 2 || header[19] === 2) {
      if (!statFile(file + '-wal')?.size) {
        try { db = new DatabaseSync(pathToFileURL(file).href + '?mode=ro&immutable=1', { readOnly: true }); }
        catch { /* Older runtimes do not enable SQLITE_OPEN_URI. */ }
      }
      if (!db) return projectWal(file, fd, header, table, fields, visit, handles);
    } else {
      db = new DatabaseSync(file, { readOnly: true });
    }
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY');
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table)) throw Error();
    // Only hard-coded table/column names. Do not select account or credential columns.
    const columns = fields.map(k => 'CASE WHEN octet_length(' + k + ') <= 256 THEN ' + k + ' END AS ' + k);
    for (const row of db.prepare('SELECT ' + columns.join(',') + ' FROM ' + table).iterate()) visit(row);
  } finally {
    db?.close();
    for (const handle of handles) fs.closeSync(handle);
  }
}

function readState(file) {
  const rows = [];
  select(file, 'threads', ['id', 'model', 'tokens_used', 'created_at_ms', 'updated_at_ms'], r => {
    const at = timestamp(r.updated_at_ms) || timestamp(r.created_at_ms);
    if (at && r.id && count(r.tokens_used)) retain(rows, { session: digest(String(r.id)), at,
      model: modelName(r.model), total: r.tokens_used, fallback: true });
  });
  return { rows };
}
function readProxy(file) {
  const seen = new Set(), rows = [];
  select(file, 'request_logs', ['timestamp', 'model_id', 'requested_model', 'input_tokens', 'output_tokens',
    'total_tokens', 'cached_tokens', 'reasoning_tokens', 'estimated_cost_usd', 'request_id'], r => {
    const at = timestamp(r.timestamp);
    const total = count(r.total_tokens ?? count(r.input_tokens) + count(r.output_tokens));
    if (!at || !total || (r.request_id && seen.has(r.request_id))) return;
    if (r.request_id) seen.add(r.request_id);
    retain(rows, { at, model: modelName(r.model_id) || modelName(r.requested_model),
      ...usage(r.input_tokens, r.output_tokens, r.cached_tokens, null, r.reasoning_tokens, total),
      costUsd: money(r.estimated_cost_usd) });
  });
  return { rows };
}
function readOpenCode(file) {
  const rows = [];
  select(file, 'session_v2', ['id', 'model', 'cost', 'tokens_input', 'tokens_output', 'tokens_reasoning',
    'tokens_cache_read', 'tokens_cache_write', 'time_created', 'time_updated'], r => {
    const at = timestamp(r.time_updated) || timestamp(r.time_created);
    const total = ['tokens_input', 'tokens_output', 'tokens_reasoning', 'tokens_cache_read', 'tokens_cache_write']
      .reduce((sum, k) => sum + count(r[k]), 0);
    if (!at || !count(total)) return;
    const model = modelName(r.model) || modelName(r.model?.match?.(/"modelI[dD]"\s*:\s*"([\w.:-]+)"/)?.[1]);
    retain(rows, { at, session: digest(String(r.id)), model, costUsd: money(r.cost),
      ...usage(r.tokens_input, r.tokens_output, r.tokens_cache_read, r.tokens_cache_write, r.tokens_reasoning, total) });
  });
  return { rows };
}

function statFile(file) {
  const st = fs.lstatSync(file, { throwIfNoEntry: false });
  if (st && !st.isFile()) throw Error();
  return st;
}
function fingerprint(file, st) {
  const result = { mtimeMs: st.mtimeMs, size: st.size };
  if (/\.(sqlite|db)$/.test(file)) {
    const wal = statFile(file + '-wal');
    if (wal) {
      result.walSize = wal.size;
      result.walMtimeMs = wal.mtimeMs;
      // On Windows WAL size and mtime can both stay unchanged during reuse.
      if (wal.size && statFile(file + '-shm')) {
        const fd = fs.openSync(file + '-shm', 'r');
        try { result.commit = readAt(fd, 8, 4).readUInt32LE(); }
        finally { fs.closeSync(fd); }
      }
    }
  }
  return result;
}

// The cache is disposable. An unexpected field, type or raw identifier
// invalidates the entry instead of being forwarded to the renderer or disk.
const tokenFields = ['total', 'input', 'output', 'reasoning', 'cacheRead', 'cacheWrite'];
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const safeCount = n => count(n) === n;
function usableCache(id, data) {
  if (!data || typeof data !== 'object') return false;
  if (id === 'antigravity') {
    const validGroup = (group, shape) => group && Object.keys(group).length === Object.keys(shape).length &&
      Object.keys(shape).every(k => group[k] === null || safeCount(group[k]));
    return dateKey(data.day) && (data.offset_seconds === null ||
      (Number.isInteger(data.offset_seconds) && Math.abs(data.offset_seconds) <= 50400)) &&
      validGroup(data.exact, exactFields) && validGroup(data.estimated, estimatedFields) &&
      Object.keys(data).length === Object.keys(kpiFields).length + 4 &&
      Object.keys(kpiFields).every(k => data[k] === null || money(data[k]) != null);
  }
  if (!Array.isArray(data.rows) || (id === 'codex' && !isDigest(data.session))) return false;
  if (!Object.keys(data).every(k => k === 'rows' || (k === 'bad' && safeCount(data.bad)) ||
      (k === 'session' && isDigest(data.session)) || (k === 'alias' && (!data.alias || isDigest(data.alias))))) return false;
  return data.rows.every(row => row && timestamp(row.at) === row.at && row.total > 0 &&
    Object.entries(row).every(([key, value]) => {
      if (key === 'at' || key === 'total') return safeCount(value);
      if (tokenFields.includes(key)) return value === null || safeCount(value);
      if (key === 'model') return value === modelName(value);
      if (key === 'costUsd') return value === null || money(value) != null;
      if (key === 'cumulative' || key === 'fallback') return typeof value === 'boolean';
      return ['session', 'message', 'request'].includes(key) && (value === '' || isDigest(value));
    }));
}

// The only writable location is the terminal's own storage. Never follow a
// redirected storage path back into a monitored root, even after migration.
function cacheLocation(directory, home, roots) {
  if (!directory) return;
  const target = path.resolve(directory);
  if (/^[\\/]{2}/.test(target)) return;
  const protectedRoots = ['.codex', '.cockpit_tools', '.claude', '.config/claude', '.gemini',
    '.local/share/opencode', '.cursor', '.windsurf', '.trae', '.codebuddy', '.kiro',
    ...['Cursor', 'Windsurf', 'Trae', 'CodeBuddy', 'Kiro'].map(name => 'AppData/Roaming/' + name)];
  for (const root of [...protectedRoots.map(p => path.join(home, p)), ...Object.values(roots)]) {
    if (!root) continue;
    const rel = path.relative(root, target);
    if (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep)) return;
  }
  for (let dir = target; ; dir = path.dirname(dir)) {
    const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) return;
    if (dir === path.dirname(dir)) break;
  }
  return path.join(target, filename);
}

function saveCache(file, files) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  let fd, created = false, size = 0;
  function write(text) {
    size += Buffer.byteLength(text);
    if (size > MAX_CACHE_BYTES) throw limit;
    fs.writeFileSync(fd, text);
  }
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fd = fs.openSync(tmp, 'wx', 0o600);
    created = true;
    write('{"version":' + CACHE_VERSION + ',"files":{');
    let comma = '';
    for (const [key, { stamp, data }] of Object.entries(files)) {
      const { rows, ...metadata } = data;
      write(comma + '"' + key + '":{"stamp":' + JSON.stringify(stamp) + ',"data":');
      if (!rows) write(JSON.stringify(metadata));
      else {
        const prefix = JSON.stringify(metadata).slice(0, -1);
        write(prefix + (prefix === '{' ? '' : ',') + '"rows":[');
        for (let i = 0; i < rows.length; i += 512) {
          write((i ? ',' : '') + JSON.stringify(rows.slice(i, i + 512)).slice(1, -1));
        }
        write(']}');
      }
      write('}');
      comma = ',';
    }
    write('}}');
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, file);
  } catch (err) {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
    if (created) try { fs.unlinkSync(tmp); } catch {}
    throw err;
  }
}

function collect({ home, directory, roots }) {
  const sources = [], cache = { hits: 0, parsed: 0, saved: true };
  const next = Object.create(null);
  let prior = {}, cachePath, rowCount = 0, fileCount = 0;
  try {
    cachePath = cacheLocation(directory, home, roots);
    const size = cachePath && statFile(cachePath)?.size;
    if (size && size <= MAX_CACHE_BYTES) {
      const fd = fs.openSync(cachePath, 'r');
      try {
        const saved = JSON.parse(readAt(fd, 0, size).toString('utf8'));
        if (saved.version === CACHE_VERSION && saved.files && typeof saved.files === 'object') prior = saved.files;
      } finally { fs.closeSync(fd); }
    }
  } catch { /* An invalid local cache can always be rebuilt. */ }
  if (!cachePath) cache.saved = false;

  function source(id, name) {
    const entry = { id, name, status: 'empty', files: 0, failed: 0, records: 0 };
    sources.push(entry);
    return entry;
  }
  function failed(src, error) {
    src.failed++;
    if (error === limit) src.problem = 'limit';
    else if (['EACCES', 'EPERM'].includes(error?.code)) src.problem = 'permission';
    else src.problem ??= 'invalid';
  }
  // Refuse links/junctions and UNC paths, including intermediate directories.
  const checked = new Set();
  function directoryExists(dir) {
    if (checked.has(dir)) return true;
    if (/^[\\/]{2}/.test(dir)) throw Error();
    const parent = path.dirname(dir);
    if (parent !== dir && !directoryExists(parent)) return false;
    const s = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (!s) return false;
    if (!s.isDirectory()) throw Error();
    checked.add(dir);
    return true;
  }
  function read(src, file, parse) {
    try {
      if (!directoryExists(path.dirname(file))) return;
      const st = statFile(file);
      if (!st) return;
      src.files++;
      if (++fileCount > MAX_FILES || rowCount >= MAX_ROWS) throw limit;
      const key = digest(src.id + '\0' + file), stamp = fingerprint(file, st);
      const old = prior[key];
      let data;
      if (old && Object.keys(stamp).length === Object.keys(old.stamp || {}).length &&
          Object.keys(stamp).every(k => stamp[k] === old.stamp[k]) &&
          usableCache(src.id, old.data)) {
        data = old.data;
        cache.hits++;
      } else {
        data = parse(file, key);
        cache.parsed++;
      }
      const records = data.rows?.length ?? 1;
      if (rowCount + records > MAX_ROWS) throw limit;
      rowCount += records;
      next[key] = { stamp, data };
      src.records += records;
      if (data.bad) failed(src);
      return data;
    } catch (error) { failed(src, error); }
  }
  function walk(src, dir, match, visit, recursive = true, depth = 0) {
    let handle;
    try {
      if (depth > 64) throw limit;
      if (!directoryExists(dir)) return;
      handle = fs.opendirSync(dir);
      for (let entry; (entry = handle.readSync());) {
        if (entry.isSymbolicLink() || /(?:^|[._-])(?:auth|oauth|credentials?|secrets?|(?:api[_-]?)?keys?|keychain|passwords?|cookies?|tokens?|vault|accounts?)(?:[._-]|$)/i.test(entry.name)) continue;
        const file = path.join(dir, entry.name);
        if (entry.isDirectory() && recursive) walk(src, file, match, visit, true, depth + 1);
        if (entry.isFile() && match(entry.name, dir)) visit(file);
      }
    } catch (error) { failed(src, error); }
    finally { try { handle?.closeSync(); } catch (error) { failed(src, error); } }
  }
  const root = (id, relative) => path.resolve(roots[id] || path.join(home, relative));
  const codex = root('codex', '.codex'), cockpit = root('cockpit', '.cockpit_tools');
  const jsonl = name => name.endsWith('.jsonl');
  const logs = source('codex', 'Codex · 会话日志'), sessions = [];
  walk(logs, path.join(codex, 'sessions'), jsonl, file => {
    const data = read(logs, file, readCodex);
    if (data?.rows.length) sessions.push(data);
  });
  const state = source('codex-state', 'Codex · 会话索引');
  const threads = read(state, path.join(codex, 'state_5.sqlite'), readState)?.rows || [];
  const proxy = source('codex-proxy', 'Codex · 本地代理账本');
  const ledger = read(proxy, path.join(cockpit, 'codex_local_access_logs.sqlite'), readProxy)?.rows || [];
  const ag = source('antigravity', 'Antigravity · Cockpit');
  const overviews = {};
  for (const range of ranges) {
    const file = path.join(cockpit, 'antigravity_token_usage', 'account-overview-v1-' + range + '.json');
    overviews[range] = read(ag, file, readOverview);
  }
  const gemini = root('gemini', '.gemini');
  if (!ag.records) {
    let found = 0;
    walk(ag, path.join(gemini, 'antigravity', 'conversations'), name => name.endsWith('.db'), () => found++, false);
    if (found) ag.note = '检测到 ' + found + ' 个会话库，缺少 Token 汇总';
  }
  const claude = source('claude', 'Claude Code'), claudeLogs = [];
  for (const dir of [root('claude', '.claude/projects'), root('claudeConfig', '.config/claude/projects')]) {
    walk(claude, dir, jsonl, file => {
      const log = read(claude, file, readClaude);
      if (log) claudeLogs.push(log.rows);
    });
  }
  const opencode = source('opencode', 'OpenCode');
  const openRows = read(opencode, path.join(root('opencode', '.local/share/opencode'), 'opencode.db'), readOpenCode)?.rows || [];
  const cli = source('gemini', 'Gemini CLI'), geminiLogs = [];
  const geminiLog = file => {
    const data = read(cli, file, readGemini);
    if (data) geminiLogs.push(data.rows);
  };
  walk(cli, path.join(gemini, 'tmp'), (name, dir) => path.basename(dir) === 'chats' && name.endsWith('.json'), geminiLog);
  walk(cli, path.join(gemini, 'sessions'), name => name.endsWith('.json'), geminiLog);

  for (const name of ['Cursor', 'Windsurf', 'Trae', 'CodeBuddy', 'Kiro']) {
    const id = name.toLowerCase(), probe = source(id, name);
    for (const dir of [root(id, '.' + id + '/logs'), path.join(home, 'AppData', 'Roaming', name, 'logs')]) {
      try {
        if (directoryExists(dir) && fs.readdirSync(dir, { withFileTypes: true }).some(e => e.isFile() || e.isDirectory())) {
          probe.note = '已检测到日志，暂无 Token 统计';
          break;
        }
      } catch (error) { failed(probe, error); }
    }
  }
  for (const s of sources) {
    s.status = s.records ? 'connected' : s.failed || s.note ? 'unavailable' : 'empty';
  }
  if (cachePath && (cache.parsed || Object.keys(prior).length !== Object.keys(next).length)) {
    try { saveCache(cachePath, next); }
    catch { cache.saved = false; }
  }
  return { sources, cache, overviews, ledger, rows: {
    codex: reconcileCodex(sessions, threads), claude: uniqueMessages(claudeLogs.flat(), true),
    opencode: openRows, gemini: uniqueMessages(geminiLogs.flat())
  } };
}

function reconcileCodex(sessions, threads) {
  const grouped = new Map(), rows = [];
  const fallback = new Map(threads.map(t => [t.session, t]));
  for (const log of sessions) {
    const { rows } = log;
    const session = log.alias && fallback.has(log.alias) ? log.alias : log.session;
    if (!grouped.has(session)) grouped.set(session, []);
    const target = grouped.get(session);
    for (const row of rows) target.push(row);
  }
  for (const [session, events] of grouped) {
    const model = fallback.get(session)?.model;
    fallback.delete(session); // Never add a lifetime thread snapshot on top of its log.
    const high = usage(0, 0, 0, 0, 0, 0), seen = new Set();
    events.sort((a, b) => a.at - b.at || Number(b.cumulative) - Number(a.cumulative));
    for (const event of events) {
      const row = { session, at: event.at, model: event.model || model || '' };
      if (event.cumulative && event.total <= high.total) continue;
      for (const key of tokenFields) {
        const current = observed(event[key]);
        // A newly available cumulative component has no trustworthy baseline
        // if the preceding snapshot omitted it. Resume at the next sample.
        row[key] = !event.cumulative ? current : current == null || high[key] == null || current < high[key]
          ? null : current - high[key];
      }
      const mark = row.at + '/' + row.total;
      if (!event.cumulative && seen.has(mark)) continue;
      seen.add(mark);
      for (const key of tokenFields) {
        high[key] = event.cumulative ? observed(event[key]) :
          high[key] == null || row[key] == null ? null : high[key] + row[key];
      }
      rows.push(row);
    }
  }
  return rows.concat([...fallback.values()]);
}

function uniqueMessages(rows, streaming = false) {
  // Two early chunks can have just one identifier each. A later chunk may
  // link them, so resolve aliases before choosing the final usage.
  const aliases = new Map(), result = new Map();
  function resolve(key) {
    while (aliases.has(key)) key = aliases.get(key);
    return key;
  }
  for (const row of rows) {
    if (!row.message || !row.request) continue;
    const message = resolve('m' + row.message), request = resolve('r' + row.request);
    if (message !== request) aliases.set(request, message);
  }
  for (const row of rows) {
    const key = resolve(row.message ? 'm' + row.message : row.request ? 'r' + row.request : row);
    const prior = result.get(key);
    if (streaming && prior) {
      const merged = { ...prior, model: row.model || prior.model, total: 0 };
      for (const field of ['input', 'output', 'cacheRead', 'cacheWrite']) {
        merged[field] = prior[field] == null && row[field] == null ? null : Math.max(count(prior[field]), count(row[field]));
        merged.total += count(merged[field]);
      }
      result.set(key, merged);
    } else if (!prior || row.total >= prior.total) result.set(key, row);
  }
  return [...result.values()];
}

function totals() {
  return { total: 0, input: null, output: null, cacheRead: null, cacheWrite: null,
    reasoning: null, costUsd: null, savingsUsd: null, pricedTokens: 0 };
}
const additiveFields = [...tokenFields, 'costUsd', 'savingsUsd'];
function add(target, row) {
  for (const key of additiveFields) {
    if (money(row[key]) != null) target[key] = (target[key] ?? 0) + row[key];
  }
  target.pricedTokens += row.pricedTokens ?? (row.costUsd != null ? row.total : 0);
}
const names = { codex: 'Codex', claude: 'Claude Code', opencode: 'OpenCode', gemini: 'Gemini CLI', antigravity: 'Antigravity' };
function increment(map, key, n) {
  if (key) map.set(key, (map.get(key) || 0) + n);
}
function leading(map) {
  let best = null, max = 0;
  for (const [name, n] of map) {
    if (n > max || (n === max && name < best)) { best = name; max = n; }
  }
  return best;
}

// Use pairs from the same observations. Missing reasoning in one provider
// must not silently dilute another provider's reported reasoning share.
function ratios() {
  let cached = 0, input = 0, reasoning = 0, output = 0;
  const divide = (part, whole) => safeCount(part) && safeCount(whole) && whole > 0 && part <= whole ? part / whole : null;
  return {
    observe(id, row) {
      if (row.cacheRead != null && row.input != null) {
        cached += row.cacheRead;
        input += row.input;
      }
      if (row.reasoning != null && row.output != null) {
        reasoning += row.reasoning;
        // Gemini and OpenCode bill thoughts separately. Codex includes them in output.
        output += row.output + (id === 'opencode' || id === 'gemini' ? row.reasoning : 0);
      }
    },
    result() { return { cacheHitRate: divide(cached, input), reasoningShare: divide(reasoning, output) }; }
  };
}
function view(data, range, now) {
  const end = keyDay(now), from = new Date(now);
  from.setDate(from.getDate() - ({ today: 0, '7d': 6, '30d': 29, all: 0 })[range]);
  let start = range === 'all' ? '' : keyDay(from);
  const includes = day => day >= start && day <= end;
  const total = totals(), days = new Map(), models = new Map(), harnesses = [], rates = ratios();
  const hourly = range === 'today' ? Array.from({ length: new Date(now).getHours() + 1 },
    (_, hour) => ({ hour: String(hour).padStart(2, '0') + ':00', total: 0 })) : null;
  const connected = id => data.sources.some(s => s.status === 'connected' && (s.id === id || (id === 'codex' && s.id === 'codex-state')));
  // Keep the public daily/hourly [{day|hour,total}] contract unchanged.
  // Only the two leaders, never individual events or IDs, cross IPC.
  const buckets = new Map();
  function observe(key, id, row) {
    if (!buckets.has(key)) buckets.set(key, { sum: totals(), byModel: new Map(), byHarness: new Map() });
    const b = buckets.get(key);
    add(b.sum, row);
    increment(b.byModel, row.model, row.total);
    increment(b.byHarness, names[id], row.total);
  }
  for (const [id, rows] of Object.entries(data.rows)) {
    const line = { id, name: names[id], ...totals(), sessions: 0, fallbackSessions: 0 };
    const sessions = new Set(), byModel = new Map();
    for (const row of rows) {
      const day = keyDay(row.at);
      if (!includes(day)) continue;
      add(line, row);
      rates.observe(id, row);
      increment(days, day, row.total);
      observe(day, id, row);
      if (hourly && id !== 'opencode' && !row.fallback && row.at <= now) {
        const slot = hourly[new Date(row.at).getHours()];
        if (slot) {
          slot.total += row.total;
          observe(slot.hour, id, row);
        }
      }
      sessions.add(row.session);
      if (row.fallback) line.fallbackSessions++;
      const model = modelName(row.model);
      if (model) {
        increment(byModel, model, row.total);
        if (!models.has(model)) models.set(model, { name: model, ...totals() });
        add(models.get(model), row);
      }
    }
    line.topModel = leading(byModel);
    line.sessions = sessions.size;
    line.coverage = line.total ? (line.fallbackSessions ? 'fallback' : 'exact') : connected(id) ? 'inactive' : 'empty';
    harnesses.push(line);
    add(total, line);
  }

  // Cockpit's four files are overlapping windows. Use at most one matching
  // window; never spread a multi-day aggregate over invented calendar dates.
  const snapshot = data.overviews[range];
  const ag = { id: 'antigravity', name: names.antigravity, ...totals(), sessions: 0,
    coverage: connected('antigravity') ? 'missing' : 'empty' };
  let undated = 0;
  if (snapshot) {
    const { day, exact, estimated } = snapshot;
    const sourceDay = snapshot.offset_seconds == null ? end : new Date(now + snapshot.offset_seconds * 1000).toISOString().slice(0, 10);
    if (range === 'all' || day === sourceDay) {
      const approximate = estimated.totalTokens;
      Object.assign(ag, usage(combined(exact.inputTokens, estimated.inputTokens), combined(exact.outputTokens, estimated.outputTokens),
        exact.cacheReadTokens, exact.cacheWriteTokens, exact.thinkingTokens, combined(exact.totalTokens, approximate)),
      { sessions: snapshot.totalConversations, costUsd: snapshot.estimatedCostUsd, savingsUsd: snapshot.cacheSavingsUsd,
        coverage: approximate ? (exact.totalTokens ? 'mixed' : 'estimated') : 'exact' });
      if (ag.costUsd != null) ag.pricedTokens = ag.total;
      rates.observe(ag.id, { input: exact.inputTokens, output: exact.outputTokens,
        cacheRead: exact.cacheReadTokens, reasoning: exact.thinkingTokens });
      if (range === 'today') {
        increment(days, end, ag.total);
        observe(end, ag.id, ag);
      }
      else undated = ag.total;
    } else ag.coverage = 'stale';
  }
  harnesses.push(ag);
  add(total, ag);
  const proxy = { ...totals(), requests: 0 };
  for (const row of data.ledger) {
    if (!includes(keyDay(row.at))) continue;
    add(proxy, row);
    proxy.requests++;
  }
  if (!start) start = [...days.keys()].sort()[0] || end;
  const daily = [];
  for (const d = new Date(start + 'T12:00'); keyDay(d) <= end; d.setDate(d.getDate() + 1)) {
    const day = keyDay(d);
    daily.push({ day, total: days.get(day) || 0 });
  }
  const breakdown = {};
  for (const [key, { sum, byModel, byHarness }] of buckets) {
    const { input, cacheRead, cacheWrite, output, reasoning } = sum;
    breakdown[key] = { input, cacheRead, cacheWrite, output, reasoning,
      topModel: leading(byModel), topHarness: leading(byHarness) };
  }
  const descending = (a, b) => b.total - a.total;
  return { total, daily, hourly, undated, breakdown, metrics: rates.result(), harnesses: harnesses.sort(descending), proxy,
    models: [...models.values()].sort(descending).slice(0, 10), antigravity: snapshot || null };
}

function scan(options) {
  const data = collect(options);
  const now = options.now ?? Date.now();
  const views = Object.fromEntries(ranges.map(range => [range, view(data, range, now)]));
  const today = views.today.total.total, week = views['7d'].total.total;
  const incomplete = [views.today, views['7d']].some(v => v.harnesses.some(h => ['stale', 'missing'].includes(h.coverage))) ||
    data.sources.some(s => s.failed && s.id !== 'codex-proxy');
  const todayVsWeek = !incomplete && safeCount(today) && safeCount(week) && week > 0 && today <= week
    ? today * 7 / week - 1 : null;
  return { scannedAt: now, cache: data.cache, sources: data.sources, ranges: views, todayVsWeek };
}

// Work on demand, outside the Electron event loop. The two entry points share
// one in-flight scan. A new storage root gets its own cache after migration.
function createTokenUsage({ directory, home = os.homedir(), roots = {}, clock } = {}) {
  let pending, activeRoot;
  return {
    scan() {
      const root = typeof directory === 'function' ? directory() : directory;
      if (pending && activeRoot === root) return pending;
      activeRoot = root;
      const job = new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: {
          tokenUsage: true, home, directory: root, roots, now: clock?.()
        } });
        worker.once('message', resolve);
        worker.once('error', reject);
        worker.once('exit', () => reject(Error('Token scan interrupted')));
      });
      pending = job.finally(() => { if (activeRoot === root) pending = null; });
      return pending;
    }
  };
}
if (!isMainThread && workerData?.tokenUsage) parentPort.postMessage(scan(workerData));
module.exports = { createTokenUsage };
