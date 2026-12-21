(() => {
  const host = window.AndroidPet;
  const byId = (id) => document.getElementById(id);
  const pet = byId('pet');
  let names = ['小灵'];
  let rosterLookup = {};

  function applyRoster(chars) {
    const nextNames = ['小灵'];
    const seen = new Set(nextNames);
    const nextLookup = {};
    for (const c of chars || []) {
      const wake = c.id && c.id.startsWith('rover-') ? '漂泊者' : c.nameZh || c.id;
      if (c.id) nextLookup[c.id] = wake;
      if (wake && !seen.has(wake)) {
        seen.add(wake);
        nextNames.push(wake);
      }
    }
    names = nextNames;
    rosterLookup = nextLookup;
    syncWakeOptions();
  }

  function syncWakeOptions() {
    const picker = byId('wakePick');
    if (!picker) return;
    const prev = host?.voiceName?.() || previewName || picker.value || '';
    picker.textContent = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = '';
    autoOpt.textContent = '跟随当前角色';
    picker.appendChild(autoOpt);
    for (const n of names) {
      const opt = document.createElement('option');
      opt.value = n;
      opt.textContent = n;
      picker.appendChild(opt);
    }
    picker.value = names.includes(prev) ? prev : '';
    picker._syncCustomList?.();
  }

  window.__setVoiceRoster = (chars) => {
    window.__voiceRoster = chars;
    applyRoster(chars);
  };
  window.wakeName = () => host?.voiceName?.() || rosterLookup[pet?.getAttribute('rig')] || host?.effectiveName?.() || '小灵';

  let agentTimer;
  let previewName = '';
  const mic = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="2" width="7" height="13" rx="3.5" fill="currentColor" stroke="none"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/></svg>';
  const prompts = [
    ['问时间', '现在几点了？', '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'],
    ['定闹钟', '早上七点叫我。', '<circle cx="12" cy="13" r="8"/><path d="m2 6 4-4m16 4-4-4M12 9v4l3 2m-8 4-2 3m12-3 2 3"/>'],
    ['倒计时', '倒计时五分钟。', '<circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m6 2 2-2m-8 8 3-3"/>'],
  ];

  window.onVoiceReply = (text, listening) => {
    clearTimeout(agentTimer);
    pet?.setAgentState?.(listening ? 'thinking' : 'speaking');
    if (!listening) pet?.play?.('nod');
    agentTimer = setTimeout(() => pet?.setAgentState?.('idle'), listening ? 6200 : 2300);
    const msg = byId('voiceReply');
    if (msg) msg.textContent = text;
    if (window.petVoiceToast) window.petVoiceToast(text);
  };

  function refresh() {
    const panel = byId('voiceControls');
    if (!panel || document.hidden || !panel.querySelector('output')) return;
    const on = Boolean(host?.voiceOn?.());
    const name = previewName || window.wakeName();
    panel.dataset.listening = String(on);
    const status = host?.voiceStatus?.() || '';
    const label = status === '语音唤醒已关闭' ? '' : status;
    if (panel.querySelector('output').textContent !== label) panel.querySelector('output').textContent = label;
    const toggle = panel.querySelector('button.wide');
    toggle.classList.toggle('stop', on);
    toggle.classList.toggle('primary', !on);
    const action = on ? '关闭监听' : '开启语音唤醒';
    if (toggle.textContent !== action) toggle.innerHTML = mic + action;
    toggle.setAttribute('aria-pressed', String(on));
    const wake = '嗨，' + name + '，';
    const prefix = panel.querySelector('.call-name');
    if (prefix.textContent !== wake) prefix.textContent = wake;
    const exBox = panel.querySelector('.examples');
    const activeEx = exBox?.querySelector('button[aria-pressed=true]');
    if (exBox && activeEx && activeEx.offsetWidth) window.syncSegThumb?.(exBox, activeEx);
  }

  window.mountVoice = () => {
    const panel = byId('voiceControls');
    if (!panel || panel.childElementCount) return;
    if (Array.isArray(window.__voiceRoster)) applyRoster(window.__voiceRoster);
    const examples = prompts.map(([label, , glyph], index) =>
      '<button aria-pressed="' + (index === 0) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + glyph + '</svg>' + label + '</button>'
    ).join('');
    panel.innerHTML =
      '<div class="utterance"><div class="utterance-head"><b aria-live="polite"><span class="call-name"></span><span class="question">' + prompts[0][1] + '</span></b>' +
      '<span class="listen-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></div>' +
      '<div class="examples" role="group" aria-label="切换语音示例">' + examples + '</div></div>' +
      '<div class="wake-field"><label for="wakePick">唤醒名字</label><select id="wakePick"></select></div>' +
      '<output></output><div id="voiceReply" role="status"></div>' +
      '<button class="wide primary"></button><small class="privacy">持续使用麦克风 · 本机离线识别，不保存录音</small>';
    syncWakeOptions();
    const exBox = panel.querySelector('.examples');
    const tabs = panel.querySelectorAll('.examples button');
    const syncExamples = () => {
      const active = exBox.querySelector('button[aria-pressed=true]') || tabs[0];
      window.syncSegThumb?.(exBox, active);
    };
    tabs.forEach((button, index) => {
      button.onclick = () => {
        tabs.forEach((tab) => tab.setAttribute('aria-pressed', String(button === tab)));
        panel.querySelector('.question').textContent = prompts[index][1];
        syncExamples();
        window.petHaptic?.('tick');
      };
    });
    syncExamples();
    requestAnimationFrame(syncExamples);
    const picker = panel.querySelector('select');
    const toggle = panel.querySelector('button.wide');
    picker.onchange = () => {
      if (host?.voiceNameChoice) host.voiceNameChoice(picker.value);
      else previewName = picker.value;
      refresh();
      window.refreshTerminal?.();
    };
    toggle.onclick = () => {
      if (!host?.toggleVoice) {
        byId('voiceReply').textContent = '请在 Android 安装版中开启离线语音唤醒。';
        return;
      }
      host.toggleVoice(!host.voiceOn());
      toggle.disabled = true;
      setTimeout(() => { toggle.disabled = false; refresh(); window.refreshTerminal?.(); }, 600);
    };
    refresh();
  };

  window.refreshVoice = refresh;
  window.mountVoice();
  setInterval(refresh, 1600);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('resize', () => {
    const exBox = byId('voiceControls')?.querySelector('.examples');
    const active = exBox?.querySelector('button[aria-pressed=true]');
    if (exBox && active && active.offsetWidth) window.syncSegThumb?.(exBox, active);
  }, { passive: true });
})();
