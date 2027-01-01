'use strict';
// Full-window views share an input scope. Only the visible top view may resume.
window.TideViews = (() => {
  const root = document.documentElement;
  const stack = [];
  const active = () => stack.at(-1);
  const hidden = () => document.hidden || root.hasAttribute('data-window-hidden');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => hidden() || reduceMotion.matches ||
    root.dataset.motion === 'off' || root.dataset.motion === 'reduced' ||
    window.ShoreKinetics?.isReduced?.() || window.ShoreKinetics?.isOff?.() || false;

  let foreground;
  function syncVisibility() {
    const top = active();
    const next = top?.visible() ? top : undefined;
    if (next === foreground) return;
    const previous = foreground;
    foreground = next;
    if (previous && !previous.signal.aborted) {
      // Settle its entry before covering it. Resuming must reveal a fully
      // painted surface even when the top dialog closes in the same frame.
      previous.el.setAttribute('data-suspended', 'true');
      previous.pause?.();
    }
    if (next) {
      next.el.setAttribute('data-suspended', 'false');
      next.resume?.();
    }
  }
  const visibility = new MutationObserver(syncVisibility);

  window.addEventListener('keydown', e => {
    const view = active();
    if (!view?.el.open) return;
    e.stopImmediatePropagation();
    if (e.isComposing || e.key === 'Process' || view.key?.(e)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) view.close();
    }
  }, true);

  function show(id, label) {
    if (stack.some(view => view.el.id === id)) return;
    const el = document.createElement('dialog');
    el.id = id;
    el.className = 'ts-view';
    el.setAttribute('aria-label', label);
    el.tabIndex = -1;
    if (hidden()) el.setAttribute('data-suspended', 'true');
    const nativeClose = el.close.bind(el);
    el.close = value => {
      if (el.open && !hidden() && el.getAttribute?.('data-suspended') !== 'true') {
        el.style?.setProperty?.('transition-property', 'opacity, overlay, display', 'important');
        el.style?.setProperty?.('transition-behavior', 'allow-discrete', 'important');
      }
      nativeClose(value);
    };
    const control = new AbortController();
    const { signal } = control;
    let returnTo = document.activeElement;
    while (returnTo?.shadowRoot?.activeElement) returnTo = returnTo.shadowRoot.activeElement;
    const view = {
      el, signal, returnTo,
      visible: () => active() === view && el.open && !hidden(),
      close() {
        if (el.open) el.close();
        clean();
      },
      listen(node, key, fn, opts) {
        node.addEventListener(key, fn, { ...opts, signal });
      },
    };

    function clean() {
      if (signal.aborted) return;
      const index = stack.indexOf(view);
      const above = stack[index + 1];
      // A suspended view can finish an async action after another has opened.
      // Preserve the return path without stealing focus from that newer view.
      if (above) above.returnTo = view.returnTo;
      stack.splice(index, 1);
      control.abort();
      el.inert = true;
      if (el.removeAttribute) el.removeAttribute('id');
      else el.id = '';
      if (!stack.length) {
        root.removeAttribute('data-ts-view');
        document.removeEventListener('visibilitychange', syncVisibility);
        visibility.disconnect();
      }
      if (!above) {
        const target = view.returnTo?.isConnected ? view.returnTo : active()?.el;
        target?.focus({ preventScroll: true });
      }
      syncVisibility();
      if (!el.isConnected || hidden() || el.getAttribute?.('data-suspended') === 'true' ||
          typeof el.getAnimations !== 'function') {
        el.remove();
        return;
      }
      const exits = el.getAnimations().filter(a => typeof CSSTransition === 'function' &&
        a instanceof CSSTransition && a.transitionProperty === 'opacity');
      if (!exits.length) {
        el.remove();
        return;
      }
      el.dataset.closing = 'true';
      let done = false;
      const drop = () => {
        if (done) return;
        done = true;
        clearTimeout(fallback);
        document.removeEventListener('visibilitychange', onHide);
        watch.disconnect();
        el.remove();
      };
      const onHide = () => { if (hidden()) drop(); };
      const watch = new MutationObserver(onHide);
      const fallback = setTimeout(drop, 250);
      document.addEventListener('visibilitychange', onHide);
      watch.observe(root, { attributes: true, attributeFilter: ['data-window-hidden'] });
      Promise.allSettled(exits.map(a => a.finished)).then(drop);
    }

    view.listen(el, 'close', clean, { once: true });
    view.listen(el, 'cancel', e => { e.preventDefault(); view.close(); });
    if (!stack.length) {
      root.setAttribute('data-ts-view', '');
      document.addEventListener('visibilitychange', syncVisibility);
      visibility.observe(root, { attributes: true, attributeFilter: ['data-window-hidden'] });
    }
    stack.push(view);
    document.body.append(el);
    el.showModal();
    syncVisibility();
    return view;
  }

  const roster = () => window.__BS_CONTROL__?.getSnapshot()?.characters || [];
  async function portrait(c) {
    const src = await window.__BS_CONTROL__.portrait(c);
    return /^data:image\/(?:png|webp|jpeg|svg\+xml);base64,/i.test(src) ? src : '';
  }
  async function assign(c) {
    if (!roster().some(item => item.id === c.id)) return false;
    try {
      return !!await window.__BS_CONTROL__.setCharacter(c.id, c.name);
    } catch {
      return false;
    }
  }
  return { show, reduced, roster, portrait, assign };
})();
