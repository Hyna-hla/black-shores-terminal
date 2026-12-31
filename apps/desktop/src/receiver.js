'use strict';

const $ = selector => document.querySelector(selector);
const main = $('main'), form = $('form'), code = $('#code'), connect = $('#connect');
const actor = $('#actor'), pet = $('#pet'), leave = $('#leave'), statusText = $('#status');
const digits = [...document.querySelectorAll('.digits span')];
const labels = {
  idle: '等待配对', pairing: '正在配对', loading: '正在连接', live: '已连接',
  retrying: '正在重连', returning: '正在送回', ended: '已断开',
};
// life-screen.cjs allows one minute for the initial load, then 18 s between heartbeats.
const LOAD_MS = 60000, HEARTBEAT_MS = 18000;
let phase = 'idle', token = '', current = '', petName = '', rev = 0;
let timer, deadline, request, cancelLoad, needsReady = false, live = false;

function show(next, message = '', error = false) {
  phase = next;
  main.dataset.state = next;
  form.setAttribute('aria-busy', String(next === 'pairing'));
  $('#connection').textContent = labels[next];
  const pairing = next === 'idle' || next === 'pairing';
  form.hidden = !pairing;
  code.readOnly = connect.disabled = next === 'pairing';
  connect.textContent = next === 'pairing' ? '正在配对…' : '接力';
  $('section').hidden = !current;
  $('#devices').toggleAttribute('hidden', Boolean(current));
  pet.disabled = next !== 'live';
  leave.disabled = next === 'returning';
  $('h1').textContent = petName || (pairing ? '接伙伴过来' : '正在接力');
  statusText.classList.toggle('error', error);
  statusText.textContent = message;
  $('#hint').textContent = live ? '离开此页，伙伴会回到电脑' : '请让两台设备连接同一局域网';
}

function paintCode() {
  const start = code.selectionStart, end = code.selectionEnd;
  digits.forEach((cell, i) => {
    cell.textContent = code.value[i] || '';
    cell.classList.toggle('current', start === end ? i === Math.min(start, 5) : i >= start && i < end);
  });
}

function invalid(message) {
  show('idle', message, true);
  code.setAttribute('aria-invalid', 'true');
}

function edit() {
  const clean = code.value.normalize('NFKC').replace(/[^0-9]/g, '').slice(0, 6);
  if (code.value !== clean) code.value = clean;
  code.removeAttribute('aria-invalid');
  statusText.textContent = '';
  statusText.classList.remove('error');
  paintCode();
}

code.addEventListener('input', edit);
code.addEventListener('focus', paintCode);
document.addEventListener('selectionchange', () => {
  if (document.activeElement === code) paintCode();
});
code.addEventListener('click', event => {
  if (!event.detail || code.readOnly) return;
  // The whole row is one native input, including autofill and keyboard selection.
  const box = code.getBoundingClientRect();
  const i = Math.max(0, Math.min(code.value.length, 5, Math.floor(6 * (event.clientX - box.left) / box.width)));
  code.setSelectionRange(i, i + 1);
  paintCode();
});
code.addEventListener('paste', event => {
  if (!event.clipboardData || code.readOnly) return;
  event.preventDefault();
  const text = event.clipboardData.getData('text').normalize('NFKC').replace(/[\s-]/g, '');
  if (!/^[0-9]{6}$/.test(text)) {
    code.value = '';
    paintCode();
    return invalid('请粘贴完整的 6 位数字配对码。');
  }
  code.value = text;
  edit();
});
code.addEventListener('blur', () => {
  if (phase === 'idle' && code.value && code.value.length < 6) invalid('还差 ' + (6 - code.value.length) + ' 位数字。');
});

async function call(route, extra = {}) {
  const controller = request = new AbortController();
  const limit = route === 'pack' ? 9500 : 4500;
  const timeout = setTimeout(() => controller.abort(),
    token && route !== 'return' ? Math.min(limit, Math.max(0, deadline - Date.now())) : limit);
  try {
    const response = await fetch('/' + route, {
      method: 'POST', headers: { 'X-Screen': token, ...extra }, signal: controller.signal,
      keepalive: route === 'return',
    });
    if (!response.ok) throw Object.assign(Error(route), { status: response.status });
    return await response.json();
  } finally {
    clearTimeout(timeout);
    if (request === controller) request = null;
  }
}

function cancelPending() {
  clearTimeout(timer);
  timer = undefined;
  request?.abort();
  cancelLoad?.();
}

function end(returned = false) {
  token = '';
  cancelPending();
  actor.setSuspended?.(true);
  actor.removeAttribute('rig');
  if (current) BotAvatar.undefine(current);
  current = '';
  petName = returned ? '伙伴已回到电脑' : '接力已结束';
  live = false;
  show('ended', '再次接力时，请在电脑「生活联动」中生成新地址。');
}

async function loadActor(state) {
  const pack = await call('pack', { 'X-Actor': state.id });
  if (!token) return;
  const old = current;
  BotAvatar.define(state.id, pack);
  current = state.id;
  needsReady = true;
  show('loading', '正在接伙伴过来…');
  await new Promise((resolve, reject) => {
    const events = new AbortController();
    const finish = error => {
      clearTimeout(timeout);
      events.abort();
      cancelLoad = null;
      if (error) reject(error);
      else resolve();
    };
    cancelLoad = () => finish(Error('avatar'));
    const timeout = setTimeout(cancelLoad, 12500);
    for (const event of ['load', 'avatar-fallback']) {
      actor.addEventListener(event, () => finish(), { signal: events.signal });
    }
    actor.setAttribute('rig', current);
    if (old) BotAvatar.undefine(old);
  });
}

function schedule(delay) {
  clearTimeout(timer);
  timer = setTimeout(poll, Math.min(delay, Math.max(0, deadline - Date.now())));
}

async function poll() {
  timer = undefined;
  if (!token) return;
  if (Date.now() >= deadline) return end();
  try {
    const state = await call('state');
    if (!token) return;
    if (live) deadline = Date.now() + HEARTBEAT_MS;
    petName = state.name;
    if (current !== state.id) await loadActor(state);
    if (!token) return;
    if (needsReady) {
      // A dropped /ready response must be retried even when the rig is already loaded.
      await call('ready');
      if (!token) return;
      needsReady = false;
      live = true;
      deadline = Date.now() + HEARTBEAT_MS;
      actor.play('greet');
    }
    if (phase !== 'live') show('live', '轻点伙伴，打个招呼吧。');
    if (state.rev !== rev) {
      rev = state.rev;
      actor.play(state.clip);
    }
    schedule(2300);
  } catch (error) {
    if (!token) return;
    // A changed character can invalidate /pack between polls. Re-read /state.
    if (error.message === 'avatar' || (error.status === 403 && error.message !== 'pack') || Date.now() >= deadline) {
      return end();
    }
    show('retrying', '连接中断，正在尝试重新连接…');
    schedule(1200);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (phase !== 'idle') return;
  if (!/^[0-9]{6}$/.test(code.value)) {
    invalid('请输入完整的 6 位数字配对码。');
    code.focus();
    return;
  }
  show('pairing');
  try {
    const result = await call('pair', { 'X-Code': code.value });
    if (phase !== 'pairing') return;
    if (!result.token) throw Error('pair');
    token = result.token;
    deadline = Date.now() + LOAD_MS;
    code.value = '';
    edit();
    show('loading', '配对成功，正在接伙伴过来…');
    poll();
  } catch (error) {
    if (phase !== 'pairing') return;
    if (error.status === 403) {
      invalid('配对码不正确或已过期，请在电脑上确认。');
      code.focus();
      code.select();
    } else {
      show('idle', '暂时连不上电脑，请检查局域网连接后重试。', true);
    }
  }
});

pet.onclick = actor.onclick = () => {
  if (phase !== 'live') return;
  actor.play('happy');
  statusText.textContent = '我在呢。';
};

async function sendBack() {
  if (!token || phase === 'returning') return;
  cancelPending();
  show('returning', '正在送回电脑…');
  const returned = call('return');
  token = '';
  try { await returned; end(true); } catch { end(); }
}
leave.addEventListener('click', sendBack);
addEventListener('pagehide', () => {
  if (token) sendBack();
  else if (phase === 'pairing') end();
});
function reconnect() {
  if (!document.hidden && token && timer !== undefined) {
    clearTimeout(timer);
    poll();
  }
}
addEventListener('online', reconnect);
document.addEventListener('visibilitychange', reconnect);
