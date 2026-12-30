import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAdapterRegistry } from '@omni-bot-pet/community-core';
import { createCalendar, FILE } from '../apps/desktop/src/community-calendar.cjs';
import { createCommunityIpcController } from '../apps/desktop/src/community-ipc.cjs';

const daily = { mode:'daily', time:'09:00', notify:true };
const time = (h, m, day = 29) => new Date(2026, 11, day, h, m).getTime();

function fixture(t, ids = ['a']) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shore-calendar-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const calls = [], messages = [], rewards = [];
  let now = time(8,59);
  const community = {
    exportState: () => ({ dedupLedger:{} }),
    snapshot: () => ({ accounts:ids.map(accountId => ({accountId})) }),
    busy: () => false,
    async handle(action, payload) {
      calls.push([action, payload?.accountId]);
      const rows = ids.map(accountId => ({accountId, status:'SUCCESS'}));
      return {ok:true, result:action === 'runAll' ? {accountResults:rows} : rows.find(row => row.accountId === payload.accountId)};
    },
  };
  const opts = { root, community, clock:() => now, notify:text => messages.push(text), reward:count => rewards.push(count) };
  return {opts, community, root, calls, messages, rewards, set:ms => { now = ms; }};
}

test('daily check-in follows local wall time, catches up after sleep, and runs once across restarts', async t => {
  const f = fixture(t);
  const calendar = createCalendar(f.opts);
  assert.equal(calendar.summary().config.mode, 'manual');
  assert.throws(() => calendar.configure({...daily, time:'24:01'}));
  assert.throws(() => calendar.configure({...daily, notify:'yes'}));
  calendar.configure(daily);
  assert.equal(await calendar.tick(), false);
  f.set(time(14,33));
  const batch = calendar.tick();
  assert.equal(await calendar.tick(), false);
  assert.equal(await batch, true);
  assert.equal(await createCalendar(f.opts).tick(), false);
  assert.deepEqual(f.rewards,[1]);
  assert.deepEqual(f.calls,[['runAll', undefined]]);
  f.set(time(8,59,30));
  assert.equal(await calendar.tick(), false);
  f.set(time(9,0,30));
  assert.equal(await calendar.tick(), true);
  assert.equal(calendar.summary().checkedStreak,2);
  assert.equal(f.messages.length,2);
});

test('retry only transient failures after five then twenty minutes, and retain the budget after reopening', async t => {
  const f = fixture(t, ['ok','bad','human','login','unbound']);
  const rows = ['SUCCESS','FAILED','NEEDS_HUMAN_VERIFICATION','NEEDS_LOGIN','FAILED'].map((status,i) => ({
    accountId:['ok','bad','human','login','unbound'][i],status,
    gameCheckin:i === 4 ? {status,reason:'NO_BOUND_ROLE'} : {status},
    token:'DO_NOT_SAVE', humanVerifyUrl:'https://example.invalid/secret'
  }));
  f.community.handle = async (action,payload) => {
    f.calls.push(payload?.accountId || action);
    return {ok:true,result:action === 'runAll' ? {accountResults:rows} : rows[1]};
  };
  f.set(time(9,0));
  const initial = createCalendar(f.opts);
  initial.configure(daily);
  await initial.tick();
  assert.equal(initial.summary().retryAt,time(9,5));
  assert.match(f.messages[0], /待验证/);
  assert.doesNotMatch(fs.readFileSync(path.join(f.root, FILE), 'utf8'), /DO_NOT_SAVE|example.invalid/);
  f.set(time(9,4));
  const calendar = createCalendar(f.opts);
  assert.equal(await calendar.tick(),false);
  f.set(time(9,5));
  await calendar.tick();
  assert.equal(calendar.summary().retryAt,time(9,25));
  f.set(time(9,25));
  await calendar.tick();
  f.set(time(16,0));
  assert.equal(await createCalendar(f.opts).tick(),false);
  assert.deepEqual(f.calls,['runAll','bad','bad']);
  assert.deepEqual(f.rewards,[1]);
  assert.deepEqual(calendar.summary().days['2026-12-29'],{checked:1,human:1,login:1,unbound:1,failed:1});
});

test('real orchestrator pauses at human verification, then manual resume updates the same date without another claim', async t => {
  const f = fixture(t);
  let checks = 0, prompts = 0;
  const registry = createAdapterRegistry({ kurobbs:{
    async runGameCheckins() {
      checks++;
      return checks === 1 ? {status:'NEEDS_HUMAN_VERIFICATION', humanVerifyUrl:'https://www.kurobbs.com/'} : {status:'SUCCESS'};
    }
  }});
  const community = createCommunityIpcController({
    registry, clock:f.opts.clock, userDataDir:f.root, safeStorage:null,
    openWindow:async () => { prompts++; return {completed:true}; },
    fetchImpl:() => { throw Error('No real network'); },
  });
  const {account} = await community.handle('add-account', {adapterId:'kurobbs',enableForumTasks:false,enableDailyNote:false});
  const calendar = createCalendar({...f.opts,community,startup:true});
  assert.equal(calendar.summary().config.mode,'startup');
  await calendar.tick();
  assert.equal(calendar.summary().retryAt,0);
  assert.equal(calendar.summary().days['2026-12-29'].human,1);
  assert.equal(prompts,0);
  const resume = community.handle('resume-after-human-verify',{accountId:account.accountId});
  assert.equal(community.busy(),true);
  assert.equal((await community.handle('runAll')).ok,false);
  calendar.manual('resume-after-human-verify',await resume);
  assert.equal(community.busy(),false);
  assert.equal(calendar.summary().days['2026-12-29'].human,0);
  assert.equal(calendar.summary().days['2026-12-29'].checked,1);
  assert.equal(await calendar.tick(),false);
  assert.equal(checks,2);
  assert.equal(prompts,1);
});

test('calendar combines active dates with confirmed game results, excluding forum tasks and manual calibration', t => {
  const f = fixture(t);
  const row = {scope:'game:checkins',status:'ALREADY_DONE',localDate:'2026-12-28',accountId:'a'};
  f.community.exportState = () => ({dedupLedger:{
    a:row, b:{...row,scope:'forum:tasks',localDate:'2026-12-29'},
    c:{...row,localDate:'2026-12-27',status:'FAILED'}
  }});
  const c = createCalendar({...f.opts,getRetention:() => ({activeDates:['2026-12-27','2026-12-28','2026-12-29']})});
  c.manual('calibrate-note',{ok:true,result:{status:'SUCCESS',accountId:'a'}});
  assert.equal(c.summary().checkedStreak,1);
  assert.equal(c.summary().activeStreak,3);
  assert.equal(c.summary().days['2026-12-28'].active,true);
  assert.deepEqual(c.summary().days['2026-12-29'], {active:true});
  c.manual('run-account',{ok:true,result:{status:'SUCCESS',accountId:'a'}});
  assert.equal(c.summary().checkedStreak,2);
  c.manual('run-account',{ok:true,result:{status:'ALREADY_DONE',accountId:'a'}});
  assert.equal(c.summary().days['2026-12-29'].checked,1);
});

test('manual recovery cancels pending retries, and late failures never run past local midnight', async t => {
  const f = fixture(t);
  f.community.handle = async () => ({ok:true, result:{accountResults:[{accountId:'a',status:'DEGRADED_WEBVIEW'}]}});
  const c = createCalendar(f.opts);
  c.configure({...daily,notify:false});
  f.set(time(9,1));
  await c.tick();
  assert.ok(c.summary().retryAt > 0);
  c.manual('run-account',{ok:true,result:{accountId:'a',status:'SUCCESS'}});
  assert.equal(c.summary().retryAt,0);
  f.set(time(23,59,30));
  await c.tick();
  assert.equal(c.summary().retryAt,0);
  f.set(time(0,5,31));
  assert.equal(await c.tick(),false);
  assert.deepEqual(f.messages,[]);
});
