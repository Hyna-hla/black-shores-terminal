'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const api = window.clipPinAPI, viewport = $('viewport'), result = $('result'), text = $('text');
  const percent = value => Math.round(value * 100) + '%';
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
  const opacityValue = document.createElement('span');
  $('opacity').append(opacityValue);
  for (const id of ['copy', 'ocr', 'translate']) $(id).setAttribute('aria-label', $(id).textContent.trim());
  // The native window reserves a fixed drag strip. Only the actions fade away.
  const header = document.querySelector('header');
  header.classList.add('intro');
  setTimeout(() => header.classList.remove('intro'), 1600);
  let scale = 1, opacity = 1, busy = false, hideTimer, copiedTimer, origin, drag;
  function hint(message, kind = '') {
    clearTimeout(hideTimer);
    $('hint').textContent = message;
    $('hint').dataset.kind = kind;
    $('hint').hidden = !message;
    if (message && kind !== 'busy') hideTimer = setTimeout(() => { $('hint').hidden = true; }, 2200);
  }
  async function run(op, data) {
    try {
      const r = await api.action(op, data);
      if (r?.error) hint(r.error, 'error');
      else return r;
    } catch { hint('钉图操作未完成', 'error'); }
  }
  function canPan() {
    viewport.classList.toggle('pan', viewport.scrollWidth > viewport.clientWidth || viewport.scrollHeight > viewport.clientHeight);
  }
  api.onState(state => {
    if (state.image) $('picture').src = state.image;
    $('picture').width = state.width;
    $('picture').height = state.height;
    if (!state.image && !busy && result.hidden) {
      if (state.opacity !== opacity) hint('透明度 ' + percent(state.opacity));
      else if (percent(state.scale) !== $('zoom').textContent) hint('缩放 ' + percent(state.scale));
    }
    scale = state.scale;
    opacity = state.opacity;
    $('zoom').textContent = percent(scale);
    $('zoom').setAttribute('aria-label', '缩放 ' + percent(scale));
    opacityValue.textContent = percent(opacity);
    $('opacity').title = '透明度 ' + percent(opacity) + ' · 点击切换';
    $('opacity').setAttribute('aria-label', $('opacity').title);
    canPan();
  });
  // Only images that exceed the work area need a second way to reach their edges.
  window.addEventListener('resize', canPan);
  viewport.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !viewport.classList.contains('pan')) return;
    drag = {id:e.pointerId, x:e.clientX + viewport.scrollLeft, y:e.clientY + viewport.scrollTop};
    viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove', e => {
    if (drag?.id === e.pointerId) viewport.scrollTo(drag.x - e.clientX, drag.y - e.clientY);
  });
  viewport.addEventListener('lostpointercapture', () => { drag = null; });
  window.addEventListener('wheel', event => {
    if (!result.hidden || !event.deltaY) return;
    event.preventDefault();
    const next = Math.max(.15, Math.min(5, scale * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));
    if (next === scale) return;
    scale = next;
    run('update-pin', {scale});
  }, {passive:false});
  $('opacity').onclick = () => run('update-pin', {opacity:opacity <= .36 ? 1 : Math.max(.35, opacity - .2)});
  $('remove').onclick = () => run('delete-pin');
  $('copy').onclick = async () => { if (await run('copy')) hint('图片已复制', 'success'); };
  function resetCopy() {
    clearTimeout(copiedTimer);
    $('copyText').classList.remove('copied');
    $('copyText').textContent = '复制文字';
  }
  function updateText() {
    resetCopy();
    $('count').textContent = text.value.length + ' 字';
    $('copyText').disabled = $('send').disabled = !text.value.trim();
  }
  text.addEventListener('input', updateText);
  $('copyText').onclick = async () => {
    const value = text.value;
    if (await run('copy-text', {text:value}) && !result.hidden && text.value === value) {
      clearTimeout(copiedTimer);
      $('copyText').textContent = '已复制';
      $('copyText').classList.add('copied');
      copiedTimer = setTimeout(resetCopy, 1800);
    }
  };
  $('back').onclick = () => {
    if (result.hidden) return;
    result.hidden = true;
    text.value = '';
    $('count').textContent = '';
    $('ocr').setAttribute('aria-expanded', 'false');
    hint('');
    resetCopy();
    origin?.focus({preventScroll:true});
  };
  $('send').onclick = async () => {
    const value = text.value.trim();
    if (!value) return hint('没有可翻译的文字', 'error');
    if (confirm('将把当前文本发送给 Google 翻译，并在默认浏览器中打开。继续吗？'))
      await run('translate-confirm', {text:value, confirm:true});
  };
  async function extract(translate) {
    if (busy) return;
    if (result.hidden) {
      origin = translate ? $('translate') : $('ocr');
      busy = true;
      $('ocr').setAttribute('aria-busy', 'true');
      $('ocr').disabled = $('translate').disabled = true;
      hint('正在本机识别…', 'busy');
      const r = await run('ocr');
      busy = false;
      $('ocr').removeAttribute('aria-busy');
      $('ocr').disabled = $('translate').disabled = false;
      if (!r?.text?.trim()) {
        origin.focus({preventScroll:true});
        if (r) hint('没有识别到文字', 'error');
        return;
      }
      hint('');
      text.value = r.text;
      updateText();
      result.hidden = false;
      $('ocr').setAttribute('aria-expanded', 'true');
      text.setSelectionRange(0, 0);
      text.scrollTop = 0;
    }
    text.focus({preventScroll:true});
    if (translate) $('send').click();
  }
  $('ocr').onclick = () => extract(false);
  $('translate').onclick = () => extract(true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing) $('back').click();
  });
})();
