// Local vector reactions also work when a phone lacks colour emoji fonts.
(() => {
  const star = '<path d="M16 2Q18 14 29 16 18 18 16 30 14 18 3 16 14 14 16 2" fill="#ffe195"/>';
  const heart = '<path d="M16 28S2 20 2 11a7.6 7.6 0 0 1 14-4 7.6 7.6 0 0 1 14 4c0 9-14 17-14 17Z" fill="#fd89a0"/><path d="M6 12Q6 8 10 8" fill="none"/>';
  const shapes={
    happy:heart, love:heart,
    dizzy:'<ellipse cx="16" cy="16" rx="14" ry="7" transform="rotate(-20 16 16)" fill="none"/><g transform="translate(17 -1)scale(.62)">'+star+'</g>',
    question:'<path d="M9 10a7 7 0 1 1 11 6q-4 2-4 5m0 5v1" fill="none" stroke="#ffe6ad" stroke-width="5"/>',
    alert:'<path d="M16 5v14m0 7v1" fill="none" stroke="#ffae94" stroke-width="5"/>',
    sleepy:'<path d="M3 17h10L3 27h10M17 5h10L17 15h10" stroke-width="3.4" fill="none"/>',
    snack:'<path d="M16 7C1 4-1 13 10 26q6 9 12 0C33 13 31 4 16 7" fill="#fa6577"/><path fill="#8cdd89" d="m16 11-7-7 6 1 3-4 2 5 6 1Z"/><path d="M10 15v2m10-4v2m-4 6v2"/>',
    angry:'<path d="M4 11q9 2 8-7m8 0q-1 8 7 9m0 7q-8-1-9 8m-6 0q0-9-9-9" fill="none" stroke-width="3.7" stroke="#ff936f"/>',
    sweat:'<path d="M16 3Q4 18 7 23a10 10 0 0 0 18 0Q28 18 16 3Z" fill="#7acff7"/>',
    butterfly:'<path fill="#92deff" d="M16 14C-3-9-1 16 9 17 0 24 14 36 16 19 18 36 32 24 23 17 33 16 35-9 16 14Z"/>'
  };
  window.reactionMark = kind => '<svg width="25" height="25" aria-hidden="true" viewBox="0 0 32 32" stroke="#fff5df" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7">'+
    (Object.hasOwn(shapes,kind)?shapes[kind]:star)+'</svg>';
})();
