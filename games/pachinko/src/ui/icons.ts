const paths = {
  focus:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  down:'m5 5 7 6 7-6M5 13l7 6 7-6',
  crown:'m3 6 5 5 4-8 4 8 5-5-2 11H5zM6 21h12',
  guide:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14m0 3v.1',
  audio:'M11 4 6 9H2v6h4l5 5ZM15 9q3 3 0 6M18 6q6 6 0 12',
  mute:'M11 4 6 9H2v6h4l5 5Zm4 5 6 6m0-6-6 6',
  pause:'M6 4h4v16H6zm8 0h4v16h-4z',
  play:'M6 4v16l14-8Z',
  settings:'m9 3 1-1h4l1 3 2 1 3-.3 2 4-2 2v2l2 2-2 4-3-.6-2 1-1 2H10l-1-2-2-1-3 .6-2-4 2-2v-2l-2-2 2-4L7 6l2-1Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  close:'m6 6 12 12M6 18 18 6',
  lock:'M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v2',
  stack:'m12 3 9 4v10l-9 4-9-4V7ZM3 7l9 5 9-5m-9 5v9',
  hack:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  neural:'M5 5h14v14H5zm4 4h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  overclock:'M4 18a10 10 0 1 1 16 0M12 13l5-5M5 12h1m12 0h1m-7-7v1M8 20h8',
  archive:'M3 4h18v5H3zM5 9v11h14V9m-9 4h4',
  rate:'m5 13 7-6 7 6M5 20l7-6 7 6M5 4h14',
  multi:'M15.5 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM10 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm11 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  data:'M4 20v-5m6 5V9m6 11v-7m5 7V5M3 10l6-6 5 4 6-6',
  split:'M12 21v-5L4 8m0 5V5h7M12 16l8-8m0 5V5h-7',
  impact:'m11 2 3 7 7-3-3 7 4 3-7 1-3 5-3-6-7 1 4-6-2-5 6 3z',
  slots:'M3 5h18v14H3zM9 5v14m6-14v14',
  tilt:'M13 2q2 6-2 9L8 7q-8 11 3 15-3-4 2-8 3 4 1 8 13-6-1-20Z',
  magnet:'M3 4h6v9a3 3 0 0 0 6 0V4h6v9a9 9 0 0 1-18 0ZM3 8h6m6 0h6',
  shot:'M19 5a8 8 0 1 1-1-1M8 11q0-3 3-3M2 22l4-4m4 2-2 2M4 14l-2 2',
  nudge:'M14 2 4 14h7l-1 8 10-12h-7Z',
  skill:'M12 2a10 10 0 1 1-7 3M12 6v6l4 2M2 3h5v5',
  sweep:'M3 12h18m-5-5 5 5-5 5M8 7l-5 5 5 5',
  terminal:'m4 6 6 6-6 6m9 0h7',
  target:'M12 2v4m10 6h-4m-6 10v-4M2 12h4m14 0a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8 0v.1',
  menu:'M4 5h16M4 12h16M4 19h16',
  diamond:'m12 2 8 10-8 10-8-10zm0 0v20M4 12h16',
  log:'M3 18h18M3 12h3l3-7 5 11 3-7 2 3h2',
};
export function icon(name: keyof typeof paths):string {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
export function loadIcons() {
  for(const node of document.querySelectorAll<HTMLElement>('[data-icon]')) {
    node.innerHTML=icon(node.dataset.icon as keyof typeof paths);
  }
}
