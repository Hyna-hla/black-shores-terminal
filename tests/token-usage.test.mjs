import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import scanner from '../apps/desktop/src/token-usage.cjs';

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
