'use strict';

// The desktop mirrors preferences to the shadow host. Android and the
// standalone pet can also change the document preference directly.
const systemMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export function panelMotion(root) {
  const still = () => systemMotion?.matches ||
    [document.documentElement, root.host].some(el => ['off', 'reduced'].includes(el?.dataset.motion));
  function onChange(callback) {
    let old = still();
    function sync() {
      const next = still();
      if (old === next) return;
      old = next;
      callback(next);
    }
    systemMotion?.addEventListener('change', sync);
    const observer = new MutationObserver(sync);
    for (const el of [document.documentElement, root.host]) {
      if (el) observer.observe(el, { attributes: true, attributeFilter: ['data-motion'] });
    }
  }
  return { still, onChange };
}

// One local set of line icons and graduated scales for both renderer windows.
export function createInstruments(root) {
  // The pet renderer already follows the shared theme and motion keys. Mirror
  // the independent Qinglan tone as well, without writing any preferences.
  if (root === document && window.petAPI && root.getElementById('quick')) {
    const key = 'omni-ui-qinglan-tone';
    function syncTone() {
      try {
        const tone = localStorage.getItem(key);
        if (['low', 'soft', 'bright'].includes(tone)) root.documentElement.dataset.tone = tone;
        else delete root.documentElement.dataset.tone;
      } catch { /* Keep the host palette when storage is unavailable. */ }
    }
    syncTone();
    window.addEventListener('storage', e => { if (!e.key || e.key === key) syncTone(); });
  }

  const paths = {
    home:'M2 12h3l7-9 7 9h3M6 10v10h12V10M12 10v6m-3-3h6',
    calendar: 'M3 5h18v16H3z M3 10h18M7 3v4M17 3v4M8 15l3 3 5-5',
    books: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6Q2 4 4 4ZM6 20l1-4h10l1 4M8 8a2.5 2.5 0 1 0 .1 0M16 8a2.5 2.5 0 1 1-.1 0M8 8h8M8 13h8',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    folder: 'M2 5h7l2 3h10v11H2zM2 19l3-8h17l-2 8',
    garden: 'M3 21h18M12 21v-9M12 16Q3 16 3 7q9 0 9 9Zm0-4Q12 3 21 3q0 9-9 9Z',
    water: 'M12 2Q5 11 5 15a7 7 0 1 0 14 0Q19 11 12 2Z M9 15q0 3 3 3',
    basket: 'M2 9h20l-3 11H5L2 9ZM6 9l4-6m8 6-4-6M9 13v3m6-3v3',
    trial: 'M6 6V5q0-3 6-3t6 3v1M5 6h14l2 5v8l-2 2H5l-2-2v-8z M3 12l9 3 9-3M12 12v6M7 9h10',
    map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
    orbit: 'M20 5C16-1-3 12 3 18S25 11 20 5ZM8 4q5-5 10 10t-8 4M11 12h2',
    layers: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
    save: 'M3 14v6h18v-6M12 2v13M7 10l5 5 5-5',
    camera: 'M2 6h5l2-3h6l2 3h5v14H2zM17 13a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    reset: 'M4 4v6h6M4 10a8 8 0 1 1 1 8',
    settings: 'M3 9l3-4 3 1 1-3h5l1 3 3-1 3 4-2 3 2 3-3 4-3-1-1 3h-5l-1-3-3 1-3-4 2-3zM16 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    archive: 'M3 4h18v16H3z M7 8h10 M7 12h6 M7 16h3 M17 13v6 M14 16h6',
    chat: 'M3 4h18v13H10l-5 4v-4H3z M7 9h10 M7 12h6',
    appearance: 'M3 5h5m4 0h9M3 12h11m4 0h3M3 19h3m4 0h11M8 3h4v4H8zM14 10h4v4h-4zM6 17h4v4H6z',
    audio: 'M3 10v4 M7 6v12 M12 2v20 M17 7v10 M21 10v4',
    system: 'M2 5h20v12H2z M8 21h8 M12 17v4 M6 9l2 2-2 2 M11 13h4',
    about: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 8v.2 M11 11h1v5h1',
    close: 'M5 5l14 14M19 5L5 19',
    prev: 'M20 12H4 M11 5l-7 7 7 7',
    next: 'M4 12h16M13 5l7 7-7 7',
    guide: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M2 12h6m8 0h6M12 2v6m0 8v6M11 12h2',
    swap: 'M2 8h18l-5-5 M22 16H4l5 5',
    dock: 'M4 3v18 M9 12h13 M15 6l-6 6 6 6',
    more: 'M3 11h2v2H3z M11 11h2v2h-2z M19 11h2v2h-2z',
    heart: 'M12 21 3.9 13a5.7 5.7 0 1 1 8.1-8 5.7 5.7 0 1 1 8.1 8z',
    star: 'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9z M19 2v6m-3-3h6',
    smile: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8.5 9v1m7-1v1M8 14q4 5 8 0',
    moon: 'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z M17 3v6m-3-3h6',
    snack: 'M9 6Q4 6 3 11q1 9 6 10l3-1 3 1q5-1 6-10-1-6-9-4-1-4-4-4M13 6q1-5 6-4-1 5-6 4Z',
    cheer: 'M13 2 4 14h7l-1 8 10-13h-7z',
    back: 'M9 4l-6 6 6 6 M3 10h11a5 5 0 1 1 0 10h-3',
    check: 'M3 12l6 6L21 5',
    send: 'M3 3l18 9-18 9 3-9z M6 12h14',
    history: 'M3 10a9 9 0 1 1 1.4 7M3 4v6h6M12 7v5l3 2',
  };

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'symbol');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }

  function ticks(center, radius, count, major, minor, every = 5) {
    let path = '';
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count;
      const point = r => [(center + r * Math.cos(angle)).toFixed(2), (center + r * Math.sin(angle)).toFixed(2)];
      path += 'M' + point(radius) + 'L' + point(radius - (i % every ? minor : major));
    }
    return path;
  }

  root.querySelectorAll('[data-icon]').forEach(el => el.prepend(icon(el.dataset.icon)));
  const motion = panelMotion(root);
  function name(el, text) {
    if (window.Lettering && root.host?.hasAttribute('desktop')) {
      if (el.getAttribute('aria-label') !== text || !el.querySelector('.ql-name')) {
        // Keep the local lettering and skip the multicolour stroke reveal.
        window.Lettering.render(el, text, { tier: 'name', size: el.id === 'displayName' ? 56 : 46, animate: false });
        el.querySelector('.ql-name')?.setAttribute('preserveAspectRatio', 'xMinYMid meet');
      }
    } else if (motion.still()) el.textContent = text;
    else ShoreInk.replace(el, text);
  }
  return { icon, ticks, motion, name };
}
