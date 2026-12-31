'use strict';

// Only the settings playground needs these models. The transparent desktop
// companion lives in a separate renderer and has an independent entry point.
(() => {
  const canvas = document.getElementById('catPreview');
  const hint = document.getElementById('catHint');
  const base = document.currentScript.src;
  const scripts = [
    'resources', 'motion-sheets', 'model-ink', 'cat', 'coats', 'maodie', 'yarn', 'yaya-tracks', 'yaya-cloth',
    'yaya-model', 'yaya-art', 'yaya', 'lucille-clips', 'lucille', 'lucille-model',
    'paper', 'phoebe-light', 'phoebe-games', 'phoebe', 'pals-render', 'pals-props', 'pals', 'scene', 'lesson', 'preview'
  ];
  let latest, loading, index = 0;
  function script(file) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL(file + '.js', base).href;
      s.onload = resolve;
      s.onerror = () => { s.remove(); reject(new Error(file)); };
      document.head.append(s);
    });
  }
  function load() {
    if (loading) return loading;
    hint.textContent = '正在准备预览…';
    canvas.setAttribute('aria-busy', 'true');
    loading = (async () => {
      for (; index < scripts.length; index++) await script(scripts[index]);
      if (latest) window.updateCatPreview(latest);
      observer.disconnect();
      canvas.removeEventListener('pointerenter', load);
      return true;
    })().catch(() => {
      hint.textContent = '预览载入失败，移入重试';
      loading = null;
      return false;
    }).finally(() => canvas.removeAttribute('aria-busy'));
    return loading;
  }
  window.updateCatPreview = value => { latest = value; };
  window.previewCompanion = async (coat, action) => {
    if (await load() && latest?.catCoat === coat) window.previewCompanion(coat, action);
  };
  const observer = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) load();
  }, {root: canvas.closest('.scroll'), rootMargin: '160px 0px'});
  observer.observe(canvas);
  canvas.addEventListener('pointerenter', load);
})();
