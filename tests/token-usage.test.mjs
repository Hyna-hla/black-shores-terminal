import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import scanner from '../apps/desktop/src/token-usage.cjs';
import { withHeadlessPage } from '../tools/lib/chrome-cdp.mjs';
import { fileURLToPath } from 'node:url';

const now = +new Date(2026, 11, 31, 17);
const at = (days = 0, hour = 12) => +new Date(2026, 11, 31 - days, hour);
const day = '2026-12-31';
const statePath = '.codex/state_5.sqlite';
const proxyPath = '.cockpit_tools/codex_local_access_logs.sqlite';
const openPath = '.local/share/opencode/opencode.db';
const agPath = range => '.cockpit_tools/antigravity_token_usage/account-overview-v1-' + range + '.json';
const source = (r, id) => r.sources.find(s => s.id === id);
const harness = (r, id, range = 'today') => r.ranges[range].harnesses.find(h => h.id === id);
const canary = 'DO_NOT_COLLECT_7291';
const privateValues = { email: canary + '@example.test', api_key_secret: 'sk-' + canary, account_id: canary,
  oauth_token: canary, contents: [{ text: canary }], path: 'C:/Users/' + canary };

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shore-token-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'private-' + canary), directory = path.join(root, 'storage');
  const file = rel => path.join(home, rel);
  const cache = path.join(directory, 'token-usage-cache.json');
  const create = () => scanner.createTokenUsage({ home, directory: () => directory, clock: () => now });
  function prepare(rel) {
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    return file(rel);
  }
  function write(rel, data) {
    fs.writeFileSync(prepare(rel), typeof data === 'string' ? data : JSON.stringify(data));
  }
  function jsonl(rel, rows) { write(rel, rows.map(row => JSON.stringify(row)).join('\n') + '\n'); }
  function database(rel, schema, live = false) {
    const db = new DatabaseSync(prepare(rel));
    if (live) db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0');
    db.exec(schema);
    return db;
  }
  function privacy(report) {
    const text = JSON.stringify(report) + fs.readFileSync(cache, 'utf8');
    for (const word of [canary, 'example.test', 'api_key', 'account_id', 'oauth_token', 'email', 'private-body', home, directory]) {
      assert.equal(text.includes(word), false, 'unexpected private data: ' + word);
    }
  }
  function snapshot(rel) {
    const folder = path.dirname(file(rel));
    return fs.readdirSync(folder, { recursive: true }).sort().map(name => {
      const entry = path.join(folder, name);
      const stat = fs.statSync(entry);
      return [name, stat.mtimeMs, stat.isFile() ? fs.readFileSync(entry) : null];
    });
  }
  return { home, directory, cache, file, write, jsonl, database, snapshot, create, privacy, scan: create().scan };
}
const meta = id => ({ type: 'session_meta', payload: { id, ...privateValues } });
const context = model => ({ type: 'turn_context', payload: { model, instructions: canary } });
function event(time, input, output, last = false) {
  const usage = { input_tokens: input, output_tokens: output, cached_input_tokens: Math.floor(input / 2),
    reasoning_output_tokens: Math.floor(output / 2), cache_write_input_tokens: Math.floor(input / 10), total_tokens: input + output };
  return { type: 'event_msg', timestamp: new Date(time).toISOString(), payload: { type: 'token_count', info: {
    [last ? 'last_token_usage' : 'total_token_usage']: usage
  } } };
}
const threads = 'CREATE TABLE threads (id TEXT PRIMARY KEY, source, model, tokens_used, created_at_ms, updated_at_ms, email, api_key_unused)';
const proxy = 'CREATE TABLE request_logs (timestamp, model_id, requested_model, input_tokens, output_tokens, total_tokens, cached_tokens, reasoning_tokens, estimated_cost_usd, client_instance_id, request_id, email, api_key_value, account_id)';
const opencode = 'CREATE TABLE session_v2 (id TEXT PRIMARY KEY, model, cost REAL, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write, time_created, time_updated, email)';

test('Codex: per-session deltas cross midnight, repeated snapshots and JSONL/state overlaps count once', async t => {
  const f = fixture(t);
  const rows = [meta(canary + '-live'), context('gpt-5.4'), event(at(1, 23), 100, 20), event(at(1, 23), 100, 20),
    context('gpt-5.5'), event(at(), 140, 30), event(at(0, 13), 140, 30)];
  f.jsonl('.codex/sessions/a/one.jsonl', rows);
  f.jsonl('.codex/sessions/b/copy.jsonl', rows);
  f.jsonl('.codex/sessions/b/other.jsonl', [meta('another'), event(at(), 6, 4, true), event(at(), 6, 4, true),
    event(at(0, 13), 9, 6)]);
  f.jsonl('.codex/sessions/missing.jsonl', [meta(canary + '-missing'), { type: 'event_msg', payload: { type: 'user_message', message: canary } }]);
  const db = f.database(statePath, threads);
  const insert = db.prepare('INSERT INTO threads VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const [id, n] of [['live', 170], ['missing', 50], ['state-only', 7]]) {
    insert.run(canary + '-' + id, 'cli', 'gpt-index', n, at(10), at(), canary, canary);
  }
  db.close();
  const before = f.snapshot(statePath);
  const r = await f.scan(), h = harness(r, 'codex');
  assert.equal(h.total, 50 + 15 + 50 + 7);
  assert.deepEqual([h.sessions, h.fallbackSessions, h.input, h.output, h.cacheRead, h.reasoning, h.cacheWrite], [4, 2, 49, 16, 24, 8, 4]);
  assert.equal(r.ranges['7d'].total.total, h.total + 120);
  assert.deepEqual(r.ranges.today.hourly.filter(d => d.total), [{ hour: '12:00', total: 60 }, { hour: '13:00', total: 5 }]);
  assert.deepEqual(r.ranges['7d'].daily.slice(-2), [{ day: '2026-12-30', total: 120 }, { day, total: h.total }]);
  assert.equal(r.ranges.today.models.find(m => m.name === 'gpt-5.5').total, 50);
  assert.equal(source(r, 'codex-state').status, 'connected');
  assert.deepEqual(f.snapshot(statePath), before);
  f.privacy(r);
});

function overview(totalTokens, date = day) {
  return { ...privateValues, day: date, offset_seconds: -new Date(now).getTimezoneOffset() * 60,
    kpi: { ...privateValues, exact: { inputTokens: 50, outputTokens: 20, thinkingTokens: 8, cacheReadTokens: 16, cacheWriteTokens: 6,
      totalTokens, ...privateValues }, estimated: { inputTokens: 12, outputTokens: 3, totalTokens: 15, estimatedTurnCount: 2 },
      totalConversations: 8, desktopConversations: 3, cliConversations: 2, swarmConversations: 2, subagentConversations: 1,
      totalTurns: 20, exactCoveragePercent: 90.5, activeDays: 4, estimatedCostUsd: 1.23, cacheSavingsUsd: 0.4 } };
}

test('Antigravity: retain numeric KPI, use one window, disclose estimates, never invent a daily histogram', async t => {
  const f = fixture(t);
  for (const [range, n] of Object.entries({ today: 100, '7d': 700, '30d': 3000, all: 8000 })) f.write(agPath(range), overview(n));
  const r = await f.scan();
  const v = r.ranges['7d'], ag = v.antigravity;
  assert.equal(source(r, 'antigravity').status, 'connected');
  assert.equal(harness(r, 'antigravity').coverage, 'mixed');
  assert.deepEqual([v.total.total, v.total.input, v.total.output, v.total.cacheRead, v.total.cacheWrite, v.total.reasoning], [715, 62, 23, 16, 6, 8]);
  assert.deepEqual([ag.day, ag.offset_seconds, ag.exact.totalTokens, ag.estimated.estimatedTurnCount, ag.totalConversations,
    ag.desktopConversations, ag.cliConversations, ag.swarmConversations, ag.subagentConversations, ag.totalTurns,
    ag.exactCoveragePercent, ag.activeDays, v.total.costUsd, v.total.savingsUsd],
  [day, -new Date(now).getTimezoneOffset() * 60, 700, 2, 8, 3, 2, 2, 1, 20, 90.5, 4, 1.23, 0.4]);
  assert.equal(v.undated, 715);
  assert.equal(v.daily.reduce((n, d) => n + d.total, 0), 0);
  assert.equal(r.ranges.today.daily[0].total, 115);
  assert.equal(r.ranges.all.total.total, 8015);
  f.privacy(r);
  f.write(agPath('today'), overview(9987, '2026-12-20'));
  const stale = await f.scan();
  assert.equal(stale.ranges.today.total.total, 0);
  assert.equal(harness(stale, 'antigravity').coverage, 'stale');
  assert.equal(stale.ranges.today.antigravity.day, '2026-12-20');
});

test('Cockpit Codex proxy is a separate read-only ledger, deduplicated by request without identifiers or credentials', async t => {
  const f = fixture(t);
  f.jsonl('.codex/sessions/a.jsonl', [event(at(), 100, 20)]);
  const db = f.database(proxyPath, proxy);
  const insert = db.prepare('INSERT INTO request_logs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  for (const request of ['one', 'one', 'two']) insert.run(at() / 1000, 'gpt-5', 'default', 100, 20, 120, 60, 10, 0.17,
    canary, canary + request, privateValues.email, privateValues.api_key_secret, canary);
  db.close();
  const before = f.snapshot(proxyPath);
  const r = await f.scan(), p = r.ranges.today.proxy;
  assert.deepEqual([p.requests, p.total, p.input, p.output, p.cacheRead, p.reasoning, p.costUsd], [2, 240, 200, 40, 120, 20, 0.34]);
  assert.equal(r.ranges.today.total.total, 120);
  assert.equal(r.ranges.today.total.costUsd, null);
  assert.equal(r.ranges.today.models.length, 0);
  assert.deepEqual(f.snapshot(proxyPath), before);
  assert.equal(source(r, 'codex-proxy').status, 'connected');
  f.privacy(r);
});

test('Claude Code: final assistant usage wins across both project roots, message and request aliases', async t => {
  const f = fixture(t);
  const msg = (id, requestId, output) => ({ type: 'assistant', sessionId: canary, timestamp: at(), requestId,
    message: { id, role: 'assistant', content: [{ text: canary }], model: 'claude-sonnet-4', usage: {
      input_tokens: 10, output_tokens: output, cache_read_input_tokens: 8, cache_creation_input_tokens: 5 } } });
  f.jsonl('.claude/projects/a/session.jsonl', [msg('m1', 'a', 1), msg('m1', 'b', 7), { ...msg('x', 'x', 999), type: 'user' }]);
  f.jsonl('.config/claude/projects/b/inner/stream.jsonl', [msg('m1', 'b', 7), msg(null, 'b', 7), msg('m2', 'c', 8)]);
  const r = await f.scan(), h = harness(r, 'claude');
  assert.deepEqual([h.total, h.sessions, h.input, h.output, h.cacheRead, h.cacheWrite], [61, 1, 20, 15, 16, 10]);
  assert.equal(r.ranges.today.models[0].name, 'claude-sonnet-4');
  f.privacy(r);
});

test('OpenCode session_v2: count each token component once, bill by last activity, never write the database', async t => {
  const f = fixture(t);
  const db = f.database(openPath, opencode);
  const insert = db.prepare('INSERT INTO session_v2 VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  insert.run('s', 'vendor/model-1', 2.5, 50, 20, 5, 11, 9, at(50), at(), canary);
  insert.run('t', '{"modelID":"model-2"}', 0.11, 2, 3, 4, 5, 6, at(7), at(7), canary);
  db.close();
  const before = f.snapshot(openPath);
  const r = await f.scan(), h = harness(r, 'opencode');
  assert.deepEqual([h.total, h.sessions, h.reasoning, h.cacheRead, h.cacheWrite, h.costUsd], [95, 1, 5, 11, 9, 2.5]);
  assert.equal(r.ranges['7d'].total.total, 95);
  assert.equal(r.ranges['30d'].total.total, 115);
  assert.deepEqual(r.ranges.all.models.map(m => m.name), ['vendor/model-1', 'model-2']);
  assert.deepEqual(f.snapshot(openPath), before);
  f.privacy(r);
});

test('Live and checkpointed WAL: read committed values, skip overflow data and leave every source byte intact', async t => {
  const f = fixture(t);
  const db = f.database(statePath, 'CREATE TABLE threads (id TEXT PRIMARY KEY, source TEXT, private_body TEXT, "model" TEXT, tokens_used INTEGER, created_at_ms INTEGER, updated_at_ms INTEGER, email TEXT)', true);
  try {
    const insert = db.prepare('INSERT INTO threads VALUES (?,?,?,?,?,?,?,?)');
    db.exec('BEGIN');
    for (let i = 0; i < 160; i++) insert.run(canary + i, 'cli', i === 0 ? canary.repeat(2000) : canary, 'gpt-5', 12, at(), at(), canary);
    db.exec('COMMIT');
    let before = f.snapshot(statePath);
    const r = await f.scan();
    assert.equal(harness(r, 'codex').total, 160 * 12);
    assert.deepEqual(f.snapshot(statePath), before);
    f.privacy(r);
    db.exec('UPDATE threads SET tokens_used=120');
    before = f.snapshot(statePath);
    const updated = await f.scan();
    assert.equal(harness(updated, 'codex').total, 160 * 120);
    assert.equal(updated.cache.parsed, 1);
    assert.deepEqual(f.snapshot(statePath), before);
  } finally { db.close(); }
  const before = f.snapshot(statePath);
  assert.equal(harness(await f.scan(), 'codex').total, 160 * 120);
  assert.deepEqual(f.snapshot(statePath), before);
});

test('Gemini CLI only projects chat token objects, skips long escaped bodies and rejects invalid model labels', async t => {
  const f = fixture(t);
  const message = { id: 'm1', model: 'gemini-2.5-pro', timestamp: new Date(at()).toISOString(),
    content: ('"\\\n' + canary).repeat(45000), tokens: { input: 10, output: 3, cached: 5, thoughts: 6, total: 19 } };
  f.write('.gemini/tmp/one/nested/chats/session-1.json', { ...privateValues, sessionId: canary,
    messages: [message, { ...message, id: 'm2', model: privateValues.email, content: canary, tokens: { input: 1, output: 2, thoughts: 1 } },
      { content: { ...message, model: 'not-a-model' } }] });
  f.write('.gemini/tmp/one/chats/auth.json', { messages: [message] });
  f.write('.gemini/tmp/one/wrong.json', { messages: [message] });
  f.write('.gemini/tmp/one/chats/vault.key', canary);
  f.write('.gemini/sessions/cli.json', { timestamp: at(40), model: 'gemini-flash', tokens: { total: 10 } });
  const r = await f.scan(), h = harness(r, 'gemini');
  assert.deepEqual([h.total, h.input, h.output, h.cacheRead, h.reasoning, h.sessions], [23, 11, 5, 5, 7, 1]);
  assert.equal(r.ranges.today.models.length, 1);
  assert.equal(r.ranges.all.total.total, 33);
  assert.equal(source(r, 'gemini').files, 2);
  f.privacy(r);
});

test('Cache survives restart, hits by mtime + size, invalidates independent files, evicts deleted logs and repairs bad JSON', async t => {
  const f = fixture(t), file = '.codex/sessions/changes.jsonl';
  f.jsonl(file, [event(at(), 10, 10)]);
  f.write(agPath('today'), overview(10));
  const first = f.scan();
  assert.equal(f.scan(), first);
  assert.deepEqual((await first).cache, { hits: 0, parsed: 2, saved: true });
  const cached = await f.create().scan();
  assert.deepEqual(cached.cache, { hits: 2, parsed: 0, saved: true });
  assert.equal(cached.ranges.today.total.total, 45);
  const previous = fs.statSync(f.file(file));
  f.jsonl(file, [event(at(), 12, 14)]);
  fs.utimesSync(f.file(file), previous.atime, previous.mtimeMs / 1000 + 5);
  assert.equal(fs.statSync(f.file(file)).size, previous.size);
  const changed = await f.scan();
  assert.equal(changed.ranges.today.total.total, 51);
  assert.deepEqual(changed.cache, { hits: 1, parsed: 1, saved: true });
  fs.appendFileSync(f.file(file), JSON.stringify(event(at(0, 14), 22, 16)));
  assert.equal((await f.scan()).ranges.today.total.total, 63);
  fs.unlinkSync(f.file(file));
  assert.equal((await f.scan()).ranges.today.total.total, 25);
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(f.cache, 'utf8')).files).length, 1);
  fs.writeFileSync(f.cache, '{');
  const repaired = await f.scan();
  assert.equal(repaired.cache.parsed, 1);
  f.privacy(repaired);
});

test('Bad or absent inputs stay independent, probes and conversation-only databases never fabricate usage', async t => {
  const f = fixture(t);
  const empty = await f.scan();
  assert.ok(empty.sources.every(s => s.status === 'empty'));
  assert.equal(empty.ranges.all.total.total, 0);
  f.write(agPath('today'), '{broken');
  f.write('.gemini/antigravity/conversations/' + canary + '.db', 'not a token source');
  f.write(openPath, 'not SQLite');
  f.write('.claude/projects/log/broken.jsonl', '{ "broken": \n');
  f.write('.cursor/logs/session.log', canary);
  f.write('.codex/sessions/mixed.jsonl', '{"type":"event_msg","payload":\n' +
    JSON.stringify({ type: 'response_item', payload: { content: [event(at(), 999, 999)], body: canary.repeat(60000) } }) +
    '\n' + JSON.stringify(event(at(), 1, 2)) + '\n{');
  const r = await f.scan();
  assert.equal(r.ranges.today.total.total, 3);
  for (const id of ['antigravity', 'opencode', 'claude', 'cursor']) assert.equal(source(r, id).status, 'unavailable', id);
  for (const id of ['windsurf', 'trae', 'codebuddy', 'kiro', 'codex-state', 'gemini']) assert.equal(source(r, id).status, 'empty', id);
  assert.equal(source(r, 'codex').status, 'connected');
  assert.ok(source(r, 'codex').failed);
  assert.match(source(r, 'antigravity').note, /1 个会话库/);
  f.privacy(r);
});

test('Missing metadata matches the thread filename, empty cumulative objects fall back to last usage, and Gemini arrays stay scoped to a session', async t => {
  const f = fixture(t);
  const snapshot = event(at(), 100, 20, true);
  snapshot.payload.info.total_token_usage = {};
  f.jsonl('.codex/sessions/plain-session.jsonl', [snapshot, snapshot]);
  const db = f.database(statePath, threads);
  db.prepare('INSERT INTO threads VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('plain-session', 'desktop', 'gpt-index', 120, at(), at(), canary, canary);
  db.close();
  for (const file of ['a', 'b']) {
    f.write('.gemini/tmp/p/chats/' + file + '.json', [
      { id: '1', timestamp: at(), model: 'gemini-pro', tokens: { total: 4 }, text: canary },
      { id: '1', timestamp: at(), model: 'gemini-pro', tokens: { total: 7 }, text: canary }
    ]);
  }
  const r = await f.scan();
  assert.equal(harness(r, 'codex').total, 120);
  assert.equal(harness(r, 'codex').fallbackSessions, 0);
  assert.equal(harness(r, 'gemini').total, 14);
  assert.equal(r.ranges.today.hourly[12].total, 134);
  f.privacy(r);
});

test('An unexpected cache field or invalid numeric KPI causes selective reparsing, never a passthrough', async t => {
  const f = fixture(t);
  f.write(agPath('today'), overview(150));
  f.jsonl('.codex/sessions/recent.jsonl', [event(at(), 15, 5)]);
  f.jsonl('.codex/sessions/older.jsonl', [event(at(1), 20, 7)]);
  await f.scan();
  const saved = JSON.parse(fs.readFileSync(f.cache, 'utf8'));
  for (const { data } of Object.values(saved.files)) {
    if (data.exact) data.exact.totalTokens = canary;
    if (data.rows?.[0]?.at === at()) data.rows[0].email = privateValues.email;
  }
  fs.writeFileSync(f.cache, JSON.stringify(saved));
  const r = await f.scan();
  assert.deepEqual(r.cache, { hits: 1, parsed: 2, saved: true });
  assert.equal(r.ranges.today.total.total, 185);
  f.privacy(r);
});

test('Claude streaming: a late message/request link reconciles separate prompt and output chunks', async t => {
  const f = fixture(t);
  const chunk = (id, requestId, usage) => ({ type: 'assistant', timestamp: at(), requestId,
    message: { id, role: 'assistant', model: 'claude-sonnet', usage, content: canary } });
  f.jsonl('.claude/projects/p/session.jsonl', [
    chunk('message', null, { input_tokens: 100, cache_read_input_tokens: 25 }),
    chunk(null, 'request', { output_tokens: 6 }),
    chunk('message', 'request', { output_tokens: 40 })
  ]);
  const r = await f.scan();
  assert.equal(harness(r, 'claude').total, 165);
  f.privacy(r);
});

test('Paired ratios, calendar comparison and bucket leaders exclude proxies, absent fields and undated data', async t => {
  const f = fixture(t);
  const first = event(at(1), 800, 200);
  const second = event(at(), 1050, 300);
  f.jsonl('.codex/sessions/count.jsonl', [context('gpt-5.4'), first, context('gpt-5.5'), second]);
  f.jsonl('.claude/projects/test/assistant.jsonl', [{ type: 'assistant', timestamp: at(), message: {
    role: 'assistant', model: 'claude-sonnet-4', usage: { input_tokens: 120, output_tokens: 30 } } }]);
  const r = await f.scan(), today = r.ranges.today, week = r.ranges['7d'];
  assert.deepEqual(today.metrics, { cacheHitRate: .5, reasoningShare: .5 });
  assert.equal(r.todayVsWeek, 500 * 7 / 1500 - 1);
  assert.deepEqual(week.breakdown[day], {
    input: 370, output: 130, cacheRead: 125, cacheWrite: 25, reasoning: 50, topModel: 'gpt-5.5', topHarness: 'Codex'
  });
  assert.deepEqual(today.breakdown['12:00'], week.breakdown[day]);
  assert.equal(harness(r, 'codex', '7d').topModel, 'gpt-5.4');
  assert.equal(harness(r, 'claude').reasoning, null);
  assert.equal(harness(r, 'claude').cacheRead, null);
  assert.equal(week.breakdown['2026-12-29'], undefined);
  f.write(agPath('7d'), overview(200));
  const mixed = await f.scan();
  assert.equal(mixed.todayVsWeek, null);
  assert.deepEqual(mixed.ranges['7d'].breakdown, week.breakdown);
  assert.equal(mixed.ranges['7d'].undated, 215);
  f.privacy(mixed);
});

test('Measured zero, missing counters, invalid denominators and reasoning billed separately stay distinct after a cache hit', async t => {
  const f = fixture(t), name = '.codex/sessions/one.jsonl';
  const empty = await f.scan();
  assert.equal(empty.todayVsWeek, null);
  assert.deepEqual(empty.ranges.today.metrics, { cacheHitRate: null, reasoningShare: null });
  const only = event(at(), 100, 20);
  only.payload.info.total_token_usage = { total_tokens: 120 };
  f.jsonl(name, [only]);
  const unknown = await f.scan();
  assert.equal(unknown.ranges.today.total.input, null);
  assert.equal(unknown.ranges.today.total.reasoning, null);
  assert.deepEqual(unknown.ranges.today.metrics, empty.ranges.today.metrics);
  assert.deepEqual((await f.create().scan()).ranges.today, unknown.ranges.today);
  const zero = event(at(), 10, 5);
  Object.assign(zero.payload.info.total_token_usage, { cached_input_tokens: 0, reasoning_output_tokens: 0 });
  f.jsonl(name, [zero]);
  assert.deepEqual((await f.scan()).ranges.today.metrics, { cacheHitRate: 0, reasoningShare: 0 });
  const bad = event(at(), 0, 9);
  Object.assign(bad.payload.info.total_token_usage, { cached_input_tokens: 10, reasoning_output_tokens: 1000 });
  f.jsonl(name, [bad]);
  assert.deepEqual((await f.scan()).ranges.today.metrics, empty.ranges.today.metrics);
  f.jsonl(name, [event(at(6), 60, 10)]);
  assert.equal((await f.scan()).todayVsWeek, -1);
  f.write('.gemini/sessions/cli.json', { tokens: { input: 0, output: 2, thoughts: 6 }, timestamp: at() });
  const gemini = await f.scan();
  assert.deepEqual(gemini.ranges.today.metrics, { cacheHitRate: null, reasoningShare: .75 });
  f.privacy(gemini);
});

test('Block cursor skips oversized bodies, split escapes and malformed tails without following credential files or changing sources', async t => {
  const f = fixture(t), name = '.codex/sessions/projection.jsonl';
  const prefix = '{"type":"event_msg","body":"';
  f.write(name, prefix + 'x'.repeat(256 * 1024 - prefix.length - 1) + '\\"' + canary);
  const block = Buffer.alloc(256 * 1024, 97);
  for (let i = 0; i < 160; i++) fs.appendFileSync(f.file(name), block);
  fs.appendFileSync(f.file(name), '",' + JSON.stringify(event(at(), 300, 30)).slice(1) + '\r\n{"type":');
  for (const file of ['api-key', 'cookie', 'credentials', 'oauth', 'access-token']) {
    f.jsonl('.codex/sessions/' + file + '.jsonl', [event(at(), 8000, 90)]);
  }
  const before = fs.statSync(f.file(name));
  const r = await f.scan();
  assert.equal(r.ranges.today.total.total, 330);
  assert.equal(source(r, 'codex').files, 1);
  assert.equal(source(r, 'codex').problem, 'invalid');
  assert.equal(fs.statSync(f.file(name)).mtimeMs, before.mtimeMs);
  assert.ok(fs.statSync(f.cache).size < 3000);
  fs.appendFileSync(f.file(name), '"turn_context","payload":{"model":"gpt-5.5"}}\n' + JSON.stringify(event(at(0, 13), 330, 39)));
  const appended = await f.scan();
  assert.equal(source(appended, 'codex').failed, 0);
  assert.equal(appended.ranges.today.total.total, 369);
  assert.equal(appended.ranges.today.breakdown['13:00'].topModel, 'gpt-5.5');
  f.privacy(appended);
});

test('Gemini preserves messages precedence and late session metadata without caching path or credential-like model fields', async t => {
  const f = fixture(t);
  const msg = (model, total) => ({ timestamp: at(), model, tokens: { total } });
  f.write('.gemini/sessions/one.json', {
    records: [msg('wrong-source', 1000)], messages: [msg(null, 100)], sessionId: 'late', model: 'gemini-pro'
  });
  f.write('.gemini/sessions/two.json', {
    messages: [msg('cookie-' + canary, 4), msg('vendor/' + canary + '.jsonl', 6), msg('access_token_' + canary, 7)],
    records: [msg('wrong-source', 1100)]
  });
  const r = await f.scan();
  assert.equal(r.ranges.today.total.total, 117);
  assert.deepEqual(r.ranges.today.models.map(m => m.name), ['gemini-pro']);
  f.privacy(r);
});

test('Redirected terminal storage cannot create a cache inside Harness roots or through a junction', async t => {
  const f = fixture(t), name = '.codex/sessions/alpha.jsonl';
  f.jsonl(name, [context('gpt-5'), event(at(), 8, 2)]);
  const before = f.snapshot(name);
  const link = path.join(path.dirname(f.directory), 'alias');
  fs.symlinkSync(f.file('.codex/sessions'), link, 'junction');
  for (const directory of [f.file('.codex/sessions/cache'), path.join(link, 'cache')]) {
    const r = await scanner.createTokenUsage({ home: f.home, directory, clock: () => now }).scan();
    assert.equal(r.ranges.today.total.total, 10);
    assert.equal(r.cache.saved, false);
    assert.deepEqual(f.snapshot(name), before);
  }
});

const src = fileURLToPath(new URL('../apps/desktop/src/', import.meta.url));
const edge = [process.env['PROGRAMFILES(X86)'], process.env.PROGRAMFILES, process.env.LOCALAPPDATA]
  .filter(Boolean).map(dir => path.join(dir, 'Microsoft/Edge/Application/msedge.exe')).find(file => fs.existsSync(file));

// Construct the browser snapshot with the production scanner operating solely
// on disposable fixtures. No desktop APIs, live profiles or screenshot inputs.
async function sampleReport(t) {
  const f = fixture(t), empty = await f.scan();
  const db = f.database(openPath, opencode);
  const insert = db.prepare('INSERT INTO session_v2 VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  const claude = [], gemini = [];
  for (const [i, n] of [183, 308, 245, 420, 277, 354, 368].entries()) {
    const time = at(6 - i, 14);
    f.jsonl('.codex/sessions/day-' + i + '.jsonl', [context(i % 2 ? 'gpt-5.4' : 'gpt-5.5'),
      event(at(6 - i, 8), n * 1200, n * 145), event(time, n * 4700, n * 680)]);
    claude.push({ type: 'assistant', sessionId: 'test-' + i, timestamp: time, message: {
      role: 'assistant', model: 'claude-sonnet-4', usage: { input_tokens: n * 1900, output_tokens: n * 420,
        cache_read_input_tokens: n * 600, cache_creation_input_tokens: n * 180 } } });
    gemini.push({ id: String(i), timestamp: time, model: 'gemini-2.5-pro',
      tokens: { input: n * 900, output: n * 150, cached: n * 490, thoughts: n * 75 } });
    insert.run('sample-' + i, 'vendor/model-1', 2.5, n * 440, n * 90, n * 54, n * 330, n * 21, time, time, null);
  }
  db.close();
  f.jsonl('.claude/projects/demo/chat.jsonl', claude);
  f.write('.gemini/tmp/demo/chats/test.json', { messages: gemini });
  for (const range of ['today', '7d', '30d', 'all']) {
    const amount = range === 'today' ? 32000 : 240000;
    const data = overview(amount);
    Object.assign(data.kpi.exact, { inputTokens: amount * .75, outputTokens: amount * .25, cacheReadTokens: amount * .5,
      cacheWriteTokens: amount * .1, thinkingTokens: amount * .05 });
    f.write(agPath(range), data);
  }
  const result = await f.scan();
  f.privacy(result);
  return { result, empty };
}

function previewPage() {
  const settings = fs.readFileSync(path.join(src, 'settings.html'), 'utf8');
  const sheets = [...settings.matchAll(/<link rel="stylesheet" href="\.\/([^"]+)"/g)].map(m => m[0] + '>');
  return `<!doctype html><html lang="zh-CN" data-theme="qinglan" data-tone="soft" data-motion="off">
    <meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{font:13px "Microsoft YaHei UI",sans-serif}</style>` +
    sheets.join('') + `<style>
    body{display:grid;place-items:center;min-height:100vh;background:var(--tide-chrome);color:var(--tide-ink)}
    .fixture{display:grid;gap:32px;width:min(890px,calc(100vw - 64px));--cn:"Microsoft YaHei UI",sans-serif}
    .fixture #tab-accounts .ac-title{margin:0}
    .fixture #tab-haven .hv-apps{max-width:425px;padding:21px;margin:auto;--hv-pad:20px}
    </style><body><main class="fixture">
      <section id="tab-accounts" class="active"><div class="ac-title"><h2>AI 账号中心</h2><span id="ac-summary">5 个平台</span>
        <button class="ac-btn ac-plain" data-token-usage aria-haspopup="dialog">Token 统计</button>
        <button class="ac-btn ac-plain">重新检测</button><button class="ac-btn ac-dark">添加账号</button>
      </div></section>
      <section id="tab-haven"><section class="hv-card hv-apps">
        <header><h3>今日应用时长</h3><button class="hv-link">查看全部</button></header>
        <div id="hvAppTotal">3 小时 12 分钟</div>
        <div class="hv-tokens"><span>今日 Token</span><strong id="hvTokenTotal">读取中…</strong>
        <button class="hv-link" data-token-usage aria-haspopup="dialog">查看详情<svg class="hv-ico" viewBox="0 0 24 24"><path d="m10 6 6 6-6 6"/></svg></button></div>
      </section></section>
    </main></body></html>`;
}

async function checkChartGlide({ evaluate, send, paint }, selector) {
  const box = await evaluate(`q('${selector}').getBoundingClientRect().toJSON()`);
  const move = fraction => send('Input.dispatchMouseEvent', {
    type: 'mouseMoved', x: box.left + 1 + fraction * (box.width - 2), y: box.top + box.height / 2
  });
  const layouts = async () => (await send('Performance.getMetrics')).metrics.find(m => m.name === 'LayoutCount').value;
  await move(0); // pointerenter may measure; subsequent pointermoves must not.
  await paint();
  await evaluate(`window.sweep={reads:0,rect:Element.prototype.getBoundingClientRect,glides:new Set(),
      transition(e){ if(e.propertyName==='translate') sweep.glides.add(e.target.className) }};
    Element.prototype.getBoundingClientRect=function(){ sweep.reads++; return sweep.rect.call(this) };
    q('${selector}').addEventListener('transitionrun',sweep.transition)`);
  const before = await layouts();
  try {
    for (let i = 1; i <= 18; i++) await move(i / 18);
    await paint();
    assert.equal(await evaluate('sweep.reads'), 0, selector + ' read geometry during pointermove');
    assert.equal(await layouts(), before, selector + ' caused layout during the sweep');
    assert.deepEqual(await evaluate('[...sweep.glides].sort()'), ['tu-guide', 'tu-point']);
  } finally {
    await evaluate(`Element.prototype.getBoundingClientRect=sweep.rect;
      q('${selector}').removeEventListener('transitionrun',sweep.transition); delete window.sweep`);
  }
  assert.ok(await evaluate(`(()=>{const el=q('${selector}');
    return el.getAttribute('aria-valuenow')===el.getAttribute('aria-valuemax') &&
      el.getAttribute('aria-describedby')==='tuTip' && !q('.tu-tip').style.left && !q('.tu-tip').style.top;
  })()`));
  assert.deepEqual(await evaluate(`[...q('${selector}').querySelectorAll('.tu-point,.tu-guide')].map(el=>{
    const css=getComputedStyle(el);
    return [css.transitionProperty,css.transitionDuration,css.opacity,el.style.left,el.style.top];
  })`), Array(2).fill(['translate, opacity', '0.09s, 0.08s', '1', '', '']));
  assert.ok(await evaluate(`(()=>{const guide=q('${selector} .tu-guide');
    return guide.getBoundingClientRect().width===1 && guide.getBoundingClientRect().height===${box.height} &&
      ['::before','::after'].every(p=>getComputedStyle(guide,p).content==='none');
  })()`), 'only the vertical guide should remain');
}

test('Headless Edge: inspect both charts, responsive themes, entries, sorting, private exports and recovery', { timeout: 60000 }, async t => {
  const { result, empty } = await sampleReport(t);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'shore-token-export-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 }));
  const shots = process.env.TOKEN_USAGE_SHOTS_DIR;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  if (process.platform === 'win32') assert.ok(edge, 'Microsoft Edge is required for the Windows UI check');
  await withHeadlessPage(async ({ navigate, evaluate, setViewport, send, screenshot, logs }) => {
    const paint = () => evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const tooltip = async () => (await send('Accessibility.getFullAXTree')).nodes
      .find(n => !n.ignored && n.role.value === 'tooltip')?.name.value;
    const gradient = async ink => {
      assert.deepEqual(await evaluate(`(()=>{
        const area=q('.tu-area'), gradient=q('.tu-curve defs linearGradient');
        return [getComputedStyle(area).fill, gradient.id, gradient.x1.baseVal.value, gradient.x2.baseVal.value,
          gradient.y1.baseVal.value, gradient.y2.baseVal.value, getComputedStyle(q('.tu-stroke')).stroke,
          ...[...gradient.children].map(stop=>[stop.offset.baseVal,getComputedStyle(stop).stopColor,getComputedStyle(stop).stopOpacity])];
      })()`), ['url("#tuAreaGradient")', 'tuAreaGradient', 0, 0, 0, 1, ink, [0, ink, '0.1'], [1, ink, '0']]);
    };
    const calm = async duration => {
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('.tu-point,.tu-guide,.tu-tip')].map(el=>{
        const css=getComputedStyle(el); return [css.transitionProperty,css.transitionDuration];
      })`), Array(5).fill(['opacity', duration]));
    };
    const key = async name => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name });
    };
    const shot = async (name, width, height) => {
      await paint();
      await evaluate(`Promise.allSettled(q('#tokenUsageDialog').getAnimations({subtree:true})
        .filter(a=>a instanceof CSSTransition).map(a=>a.finished)).then(()=>true)`);
      const overflow = await evaluate(`[...document.querySelectorAll('#tokenUsageDialog, .tu-scroll, .tu-head, .tu-kpi, .tu-kpi>div, .tu-plot, .tu-harness, .tu-models, .tu-tip, .tu-actions, .ac-title, .hv-tokens')]
        .filter(el=>el.clientWidth && el.scrollWidth > el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth])`);
      assert.deepEqual(overflow, [], name + ' horizontal overflow ' + JSON.stringify(overflow));
      assert.ok(await evaluate(`[...document.querySelectorAll('.tu-kpi strong')].every(el =>
        !el.clientHeight || el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight)+1)`), name + ' wrapped KPI');
      assert.ok(await evaluate(`[...document.querySelectorAll('dialog[open], .tu-tip[aria-hidden=false]')].every(el=>{
        const r=el.getBoundingClientRect(); return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
      })`), name + ' clipped panel or tooltip');
      assert.ok(await evaluate(`[...document.querySelectorAll('.tu-inspecting .tu-point')].every(el=>{
        const p=el.getBoundingClientRect(), tip=q('.tu-tip').getBoundingClientRect();
        const body=q('.tu-scroll').getBoundingClientRect(), panel=q('dialog').getBoundingClientRect();
        const guide=el.parentElement.querySelector('.tu-guide').getBoundingClientRect();
        return Math.abs(p.x+p.width/2-guide.x-guide.width/2)<.1 &&
          tip.left>=panel.left+11 && tip.right<=panel.right-11 && tip.top>=body.top+3 && tip.bottom<=body.bottom-3 &&
          (p.right<=tip.left || p.left>=tip.right || p.bottom<=tip.top || p.top>=tip.bottom);
      })`), name + ' misaligned guide or clipped/overlapping tooltip');
      assert.ok(await evaluate(`[...document.querySelectorAll('.tu-tip[aria-hidden=false] .tu-track')].every(track=>{
        const frame=track.parentElement.getBoundingClientRect();
        const active=track.querySelector('.tu-value:not([aria-hidden])').getBoundingClientRect();
        return Math.abs(frame.top-active.top)<.1 && Math.abs(frame.bottom-active.bottom)<.1;
      })`), name + ' visible value differs from the accessible value');
      const png = await screenshot();
      assert.equal(png.readUInt32BE(16), width);
      assert.equal(png.readUInt32BE(20), height);
      assert.ok(png.length > 8000, name + ' was blank');
      if (shots) fs.writeFileSync(path.join(shots, name + '.png'), png);
    };
    // The existing CDP helper serves only the local renderer directory. Build
    // the host in memory so no HTML fixture or private profile is written.
    await navigate('/local-day.js');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await evaluate('document.open();document.write(' + JSON.stringify(previewPage()) + ');document.close()');
    await evaluate('document.readyState === "complete" || new Promise(done=>addEventListener("load",()=>done(true),{once:true}))');
    await evaluate(`window.demo=${JSON.stringify(result)};window.emptyReport=${JSON.stringify(empty)};
      window.calls=0; Date.now=()=>demo.scannedAt; window.settingsAPI={tokenUsage:async()=>{window.calls++;return demo}};
      window.q=s=>document.querySelector(s); window.root=document.documentElement;
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{window.copied=s}}});`);
    for (const name of ['local-day.js', 'token-usage.js']) await evaluate(fs.readFileSync(path.join(src, name), 'utf8'));
    await paint();
    assert.equal(await evaluate('calls'), 1);
    assert.match(await evaluate(`q('.tu-badge').textContent`), /^今日 [\d.]+M$/);
    assert.equal(await evaluate(`q('.tu-badge').textContent`), '今日 ' + await evaluate(`q('#hvTokenTotal').textContent`));
    await shot('entries', 1440, 900);
    await click('#tab-accounts [data-token-usage]');
    assert.equal(await evaluate(`q('[data-window][aria-pressed=true]').dataset.window`), '7d');
    assert.equal(await evaluate(`getComputedStyle(q('dialog')).backgroundColor`), 'rgb(28, 29, 30)');
    assert.equal(await evaluate(`getComputedStyle(q('dialog')).animationName`), 'none');
    assert.equal(await evaluate(`q('.tu-delta b').textContent`), '+' + Number((result.todayVsWeek * 100).toFixed(1)) + '%');
    await shot('dark', 1440, 900);
    await gradient('rgb(244, 244, 243)');
    await evaluate('root.dataset.motion="full"');
    await send('Performance.enable');
    for (const selector of ['.tu-chart', '.tu-stack']) {
      await checkChartGlide({ evaluate, send, paint }, selector);
      await shot(selector === '.tu-chart' ? 'trend-right' : 'distribution-right', 1440, 900);
    }
    await send('Performance.disable');
    const pos = await evaluate(`(()=>{const r=q('.tu-chart').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+20}})()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...pos });
    const info = await tooltip();
    assert.doesNotMatch(info, /2026-12-2[5679]|2026-12-3[01]/, 'inactive dates leaked to the reader');
    const bucket = result.ranges['7d'].breakdown['2026-12-28'];
    for (const text of ['2026-12-28', '输入', '缓存读取', '缓存写入', '输出', '推理', '主要模型', 'Harness', 'Codex', 'gpt-5.4',
      result.ranges['7d'].daily[3].total.toLocaleString('en-US'), ...['input','output','cacheRead','cacheWrite','reasoning'].map(k => bucket[k].toLocaleString('en-US'))]) {
      assert.ok(info.includes(text), text + ' missing from ' + info);
    }
    await shot('trend-tip', 1440, 900);
    // The panel is already at max width. Only its viewport position changes.
    await setViewport(1760, 900);
    await paint();
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x + 160, y: pos.y });
    assert.equal(await evaluate(`q('.tu-chart').getAttribute('aria-valuenow')`), '3');
    await setViewport(1440, 900);
    await paint();
    await evaluate(`q('.tu-chart').focus()`);
    await key('Home');
    assert.match(await evaluate(`q('.tu-chart').getAttribute('aria-valuetext')`), /2026-12-25/);
    await shot('trend-left', 1440, 900);
    await key('ArrowRight');
    assert.match(await tooltip(), /2026-12-26/);
    await key('End');
    assert.match(await tooltip(), /2026-12-31/);
    await evaluate('root.dataset.motion="off"');
    await calm('0.08s');
    await key('Escape');
    assert.ok(await evaluate(`q('.tu-tip').getAttribute('aria-hidden')==='true' &&
      !q('.tu-chart').hasAttribute('aria-describedby') && q('dialog').open`));
    assert.equal(await tooltip(), undefined);
    await evaluate('root.dataset.motion="reduced"');
    await evaluate(`q('.tu-stack').focus()`);
    await key('Home');
    await key('ArrowRight');
    await calm('0.12s');
    assert.match(await tooltip(), /Claude Code/);
    await shot('distribution-tip', 1440, 900);
    await evaluate(`q('.tu-stack').blur();root.dataset.theme="paper"`);
    assert.equal(await evaluate(`getComputedStyle(q('dialog')).backgroundColor`), 'rgb(251, 250, 246)');
    await gradient('rgb(37, 37, 35)');
    await shot('paper', 1440, 900);
    await evaluate(`q('.tu-scroll').scrollTop=q('.tu-scroll').scrollHeight`);
    await shot('paper-tables', 1440, 900);
    await evaluate(`q('.tu-scroll').scrollTop=0;root.dataset.theme="qinglan";root.dataset.tone="low";root.dataset.motion="full"`);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await gradient('rgb(230, 232, 234)');
    await calm('0.12s');
    assert.equal(await evaluate(`getComputedStyle(q('.tu-refresh')).transitionDuration`), '0s');
    await setViewport(1024, 768);
    await shot('low-1024', 1024, 768);
    await setViewport(850, 760);
    await shot('narrow-850', 850, 760);
    await evaluate(`q('.tu-chart').focus()`);
    await key('Home');
    await key('End');
    await calm('0.12s');
    assert.ok(await evaluate(`(()=>{
      const p=q('.tu-chart .tu-point').getBoundingClientRect(), end=q('.tu-end').getBoundingClientRect();
      return Math.abs(p.x+p.width/2-end.x-end.width/2)<.1 && Math.abs(p.y+p.height/2-end.y-end.height/2)<.1;
    })()`), 'reduced motion should reach the resized endpoint immediately');
    await shot('narrow-tip', 850, 760);
    await evaluate(`q('.tu-chart').blur()`);
    for (const [table, key] of [['.tu-models', 'models'], ['.tu-harness', 'harnesses']]) {
      const selector = table + ' [data-sort=total] button';
      await click(selector);
      const order = () => evaluate(`[...q('${table}').tBodies[0].rows].map(r=>r.cells[${key === 'models' ? 1 : 2}].title)`);
      const descending = result.ranges['7d'][key].map(row => row.total.toLocaleString('en-US'));
      assert.deepEqual(await order(), [...descending].reverse());
      assert.equal(await evaluate(`q('${table} [aria-sort]').getAttribute('aria-sort')`), 'ascending');
      await click(selector);
      assert.deepEqual(await order(), descending);
    }
    await click('.tu-harness [data-sort=name] button');
    assert.equal(await evaluate(`q('.tu-harness tbody th').textContent`), 'Antigravity');
    await evaluate(`demo.ranges['7d'].total.path='C:/Users/PRIVATE';
      demo.ranges['7d'].models.push(...['=PRIVATE()', 'sk-PRIVATE', 'C:/PRIVATE', 'user@PRIVATE', 'cookie-PRIVATE', 'PRIVATE\\nformula']
        .map(name=>({name,total:123})));
      demo.ranges['7d'].models[0].arbitrary='PRIVATE';
      demo.ranges['7d'].proxy.token='PRIVATE'; demo.sources[0].note='PRIVATE';`);
    await click('[data-export=copy]');
    const copied = await evaluate('copied');
    assert.doesNotMatch(copied, /PRIVATE|oauth|session|scannedAt|costUsd|sources|proxy|cache\.json|directory/i);
    const json = JSON.parse(copied);
    assert.deepEqual(Object.keys(json), ['total', 'harnesses', 'models']);
    assert.equal(json.total.total, result.ranges['7d'].total.total);
    assert.equal(json.models.length, result.ranges['7d'].models.length);
    assert.equal(json.harnesses.codex.total, harness(result, 'codex', '7d').total);
    assert.match(await evaluate(`q('.tu-feedback').textContent`), /已复制/);
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: temp });
    for (const format of ['json', 'csv']) {
      await click('[data-export=' + format + ']');
      const file = path.join(temp, 'token-usage-7d.' + format);
      for (let i = 0; i < 100 && !fs.existsSync(file); i++) await new Promise(done => setTimeout(done, 30));
      const exported = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(exported, /PRIVATE|oauth|scannedAt|costUsd|sources|proxy|cache\.json|directory/i);
      if (format === 'json') assert.equal(exported, copied);
      else {
        const lines = exported.trimEnd().split('\r\n');
        assert.equal(lines[0], 'group,name,total,input,output,cacheRead,cacheWrite,reasoning');
        assert.equal(lines[1].split(',')[2], String(json.total.total));
        assert.ok(lines.some(line => line.startsWith('model,claude-sonnet-4,')));
        assert.ok(lines.every(line => line.split(',').length === 8));
      }
    }
    await evaluate(`navigator.clipboard.writeText=async()=>{throw Error('denied')}`);
    await click('[data-export=copy]');
    assert.match(await evaluate(`q('.tu-feedback').textContent`), /复制失败/);
    await click('.tu-close');
    await click('#tab-haven [data-token-usage]');
    assert.equal(await evaluate(`q('[data-window][aria-pressed=true]').dataset.window`), 'today');
    await evaluate(`q('.tu-chart').focus()`);
    await key('End');
    assert.match(await evaluate(`q('.tu-chart').getAttribute('aria-valuetext')`), /2026-12-31 17:00/);
    await evaluate(`settingsAPI.tokenUsage=async()=>{calls++;throw Error('PRIVATE')};
      q('.tu-refresh').click();q('.tu-refresh').click()`);
    await paint();
    await click('.tu-refresh');
    assert.equal(await evaluate('calls'), 2);
    assert.match(await evaluate(`q('.tu-error').innerText`), /保留上次结果/);
    assert.ok(await evaluate(`!q('.tu-body').hidden && !q('.tu-refresh').disabled && !q('.tu-error').innerText.includes('PRIVATE')`));
    await evaluate(`settingsAPI.tokenUsage=async()=>emptyReport;q('dialog').close();q('#tab-haven [data-token-usage]').click()`);
    await paint();
    assert.match(await evaluate(`q('.tu-nodata').innerText`), /暂无可用/);
    assert.equal(await evaluate(`q('.tu-kpi strong').innerText`), '—');
    assert.ok(await evaluate(`q('[data-export=csv]').disabled && q('.tu-error').hidden`));
    await shot('empty', 850, 760);
    await evaluate(`emptyReport.sources[0].failed=1;emptyReport.sources[0].problem='permission';
      emptyReport.sources[0].status='unavailable';emptyReport.scannedAt-=61000;
      q('dialog').close();q('#tab-accounts [data-token-usage]').click()`);
    await paint();
    assert.match(await evaluate(`q('.tu-notice').innerText`), /读取权限/);
    assert.deepEqual(logs.filter(line => /^\[(exception|console\.error)/.test(line)), []);
  }, { rootDir: src, width: 1440, height: 900, executablePath: edge });
});
