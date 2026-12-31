import { onBeforeUnmount, ref, watchPostEffect, type Ref } from 'vue';
import { copy } from '../lib/clipboard';
import { t } from '../i18n';

export function useCopy(ms = 1600) {
  const copied = ref(false);
  const failed = ref(false);
  let timer = 0;
  async function run(text: string) {
    copied.value = await copy(text);
    failed.value = !copied.value;
    clearTimeout(timer);
    timer = window.setTimeout(() => { copied.value = failed.value = false; }, ms);
  }
  onBeforeUnmount(() => clearTimeout(timer));
  return { copied, failed, copy: run };
}

/** Markdown is pre-rendered. Localize its controls after each document change. */
export function useCodeCopy(root: Ref<HTMLElement | null>, content: () => string | undefined) {
  watchPostEffect((cleanup) => {
    const el = root.value;
    if (!el) return;
    content();
    const label = t('common.copy');
    const timers = new Map<HTMLButtonElement, number>();
    const reset = (btn: HTMLButtonElement) => {
      btn.classList.remove('copied', 'failed');
      btn.setAttribute('aria-label', label);
      timers.delete(btn);
    };
    el.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach(reset);
    el.querySelectorAll('pre').forEach(pre => { pre.tabIndex = 0; });
    async function onClick(e: MouseEvent) {
      const btn = (e.target as Element).closest<HTMLButtonElement>('[data-copy]');
      const code = btn?.parentElement?.querySelector<HTMLElement>('pre code, pre');
      if (!btn || !code) return;
      const ok = await copy(code.innerText.replace(/\n$/, ''));
      if (!el?.contains(btn)) return;
      clearTimeout(timers.get(btn));
      btn.classList.toggle('copied', ok);
      btn.classList.toggle('failed', !ok);
      btn.setAttribute('aria-label', t(ok ? 'common.copied' : 'common.copyFailed'));
      timers.set(btn, window.setTimeout(() => reset(btn), 1600));
    }
    el.addEventListener('click', onClick);
    cleanup(() => {
      el.removeEventListener('click', onClick);
      timers.forEach(timer => clearTimeout(timer));
    });
  });
}
