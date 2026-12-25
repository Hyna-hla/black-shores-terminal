// Reveal the site's own sign-in panel once. Stop as soon as the user takes over.
// This runs only on the default entry page, never in a verification window.
(() => {
  const entry = {
    'https://user.mihoyo.com': ['/', 'button.login__btn', '登录'],
    'https://www.kurobbs.com': ['/mc/home/9', 'button.personal-center-btn'],
    'https://www.skland.com': ['/', '.header-button', '登录'],
    'https://www.tajiduo.com': ['/bbs/index.html', 'img[src$="/header-bar/unlogin.png"]'],
  }[location.origin];
  if (!entry || location.pathname !== entry[0] || window.top !== window || window.__omniLoginOpened) return;
  if (location.hostname === 'www.tajiduo.com' && !/^#\/home(?:\?|$)/.test(location.hash)) return;
  if (location.hostname === 'user.mihoyo.com' && location.hash !== '#/login') return;
  window.__omniLoginOpened = true;

  // Several desktop sites specify a non-zoomable device-width viewport even
  // though their sign-in dialogs have fixed pixel widths. Fit the dialog first.
  // Some sites measure the available area only once, when the opener is clicked.
  // Keep that width stable. The passport has its own responsive layout.
  const width = { 'www.kurobbs.com': 560, 'www.skland.com': 520, 'www.tajiduo.com': 1280 }[location.hostname];
  if (width && screen.width < 760 && navigator.maxTouchPoints > 0) {
    const viewport = document.querySelector('meta[name="viewport"]') || document.createElement('meta');
    viewport.name = 'viewport';
    // Allow zooming in. A smaller minimum scale makes WebView center fixed
    // overlays on the entire desktop page instead of the visible phone screen.
    const scale = Math.min(1, screen.width / width);
    viewport.content = 'width=' + width + ', initial-scale=' + scale
      + ', minimum-scale=' + scale + ', maximum-scale=4, user-scalable=yes';
    if (!viewport.isConnected) document.head.appendChild(viewport);
  }
  const initialUrl = location.href;
  let timer;
  function stop() {
    clearInterval(timer);
    window.removeEventListener('pointerdown', stop, true);
    window.removeEventListener('keydown', stop, true);
    window.removeEventListener('pagehide', stop);
  }
  let attempts = 360;
  let opener;
  function reveal() {
    if (--attempts < 0 || location.href !== initialUrl) return stop();
    const button = document.querySelector(entry[1]);
    if (!button || !button.getClientRects().length || button.disabled) return;
    if (entry[2] && button.innerText.trim() !== entry[2]) return;
    // Wait for the site to finish mounting its own event handlers.
    if (opener !== button) {
      opener = button;
      return;
    }
    const formVisible = [...document.querySelectorAll('input[type="password"], input[autocomplete="one-time-code"], input[placeholder*="验证码"]')]
      .some(field => field.getClientRects().length);
    if (button.closest('form') || formVisible) return stop();
    stop();
    button.click();
  }
  window.addEventListener('pointerdown', stop, true);
  window.addEventListener('keydown', stop, true);
  window.addEventListener('pagehide', stop);
  timer = setInterval(reveal, 250);
})();
