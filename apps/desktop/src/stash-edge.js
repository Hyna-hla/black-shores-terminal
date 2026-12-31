'use strict';
const api = window.edgeStash, $ = id => document.getElementById(id);
// Standalone windows share the control center's appearance preferences only.
function syncAppearance() {
  try {
    const root = document.documentElement;
    root.dataset.theme = localStorage.getItem('omni-ui-theme') === 'paper' ? 'paper' : 'qinglan';
    const tone = localStorage.getItem('omni-ui-qinglan-tone');
    root.dataset.tone = ['low', 'bright'].includes(tone) ? tone : 'soft';
    const motion = localStorage.getItem('omni-ui-motion');
    root.dataset.motion = ['off', 'reduced'].includes(motion) ? motion : 'full';
  } catch { /* The default palette also works without storage. */ }
}
syncAppearance();
window.addEventListener('storage', e => {
  if (!e.key || ['omni-ui-theme', 'omni-ui-qinglan-tone', 'omni-ui-motion'].includes(e.key)) syncAppearance();
});
let timer, expanded = false, busy = false, expanding = false, keyboard = false;

function fold() {
  clearTimeout(timer);
  if (!busy && expanded) api.call('collapse');
}
function later(delay = 1400) {
  clearTimeout(timer);
  if (keyboard) return;
  timer = setTimeout(fold, delay);
}
function expand() {
  clearTimeout(timer);
  if (expanded || expanding) return;
  expanding = true;
  api.call('expand').finally(() => { expanding = false; });
}
function status(state = 'ready', detail = '文件、图片或文字') {
  $('drop').dataset.state = state;
  $('prompt').textContent = {
    ready:'拖到这里，松开暂存', hot:'松开即可暂存', busy:'正在暂存…',
    success:'已暂存', error:'暂存未完成'
  }[state];
  $('status').textContent = detail;
  $('status').title = detail;
}
function error(message) {
  expand();
  status('error', message);
  later(4500);
}
api.expanded(on => {
  expanded = on;
  $('tab').hidden = on;
  $('tab').setAttribute('aria-expanded', String(on));
  document.querySelector('main').hidden = !on;
  if (on) {
    if (keyboard) $('fold').focus({preventScroll:true});
    later(6500);
  }
  else {
    clearTimeout(timer);
    document.body.classList.remove('hot');
    status();
    if (keyboard) $('tab').focus({preventScroll:true});
    keyboard = false;
  }
});
async function submit(op, data) {
  if (busy) return;
  busy = true;
  expand();
  $('paste').disabled = $('fold').disabled = true;
  $('drop').setAttribute('aria-busy', 'true');
  status('busy', '正在保存本地副本');
  try {
    const result = await api.call(op, data);
    if (result.error) error(result.error);
    else {
      status('success', '收纳箱中共 ' + result.count + ' 项');
      later(3400);
    }
  } catch { error('请检查内容后重试'); }
  finally {
    busy = false;
    $('paste').disabled = $('fold').disabled = false;
    $('drop').removeAttribute('aria-busy');
  }
}
$('tab').onclick = e => {
  keyboard = e.detail === 0;
  expand();
};
$('fold').onclick = fold;
$('open').onclick = () => api.call('open');
$('paste').onclick = () => submit('paste');
function highlight(e) {
  e.preventDefault();
  if (busy) { e.dataTransfer.dropEffect = 'none'; return; }
  e.dataTransfer.dropEffect = 'copy';
  if (!document.body.classList.contains('hot')) {
    expand();
    document.body.classList.add('hot');
    status('hot', '保存副本，原文件留在原处');
  }
  later(3500);
}
document.addEventListener('dragenter', highlight);
document.addEventListener('dragover', highlight);
document.addEventListener('dragleave', e => {
  if (e.relatedTarget || !document.body.classList.contains('hot')) return;
  document.body.classList.remove('hot');
  status();
  later();
});
document.addEventListener('drop', e => {
  e.preventDefault();
  document.body.classList.remove('hot');
  if (busy) return;
  const files = [...e.dataTransfer.files], paths = api.paths(files).filter(Boolean);
  const text = e.dataTransfer.getData('text/plain');
  if (paths.length && paths.length === files.length) return submit('add-files', {paths});
  if (files.length > 1) return error('请拖入多个本地文件或单张网页图片。');
  const image = files.find(f => f.type.startsWith('image/'));
  if (image) {
    if (image.size > 32 * 1024 * 1024) return error('图片不能超过 32 MB');
    const reader = new FileReader();
    reader.onerror = () => error('图片读取失败，请重新拖入');
    reader.onload = () => submit('add-image', {data:reader.result, name:image.name});
    reader.readAsDataURL(image);
    return;
  }
  if (text) return submit('add-text', {text});
  error('暂不支持这种内容，请拖入普通文件。');
});
document.addEventListener('paste', e => { e.preventDefault(); submit('paste'); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !e.isComposing) fold();
  else if (expanded && e.key === 'Tab') { keyboard = true; clearTimeout(timer); }
});
document.addEventListener('pointerdown', () => { keyboard = false; if (expanded) later(6500); });
window.addEventListener('blur', () => { keyboard = false; if (expanded) later(); });
document.addEventListener('pointermove', () => { if (expanded) later(6500); });
document.addEventListener('pointerleave', () => { if (expanded) later(); });
