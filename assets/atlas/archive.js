'use strict';

export function createArchive({ root, instruments, api, update, runAction, showToast, onPreview }) {
  const $ = id => root.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const { motion } = instruments;
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const sheet = $('plate');
  const list = $('roster');
  const nameOf = c => c.name.split(' (')[0];
  let characters = [], active, selected, signature;
  let previewImage;
  const artwork = new Map();
  const transitions = [];
  const back = $('printBack'), front = $('printFront');

  // Height lines of three headlands. Draw once. Only the printed layers respond to the pointer.
  for (const [x, y, heading, stretch] of [[8,-80,22,1.65],[460,579,-34,1.65],[1030,75,38,1.2]]) {
    const group = document.createElementNS('http://www.w3.org/2000/svg','g');
    group.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + heading + ')');
    for (let band = 1; band <= 23; band++) {
      const points = [];
      for (let i = 0; i < 160; i++) {
        const t = i * Math.PI / 80;
        const radius = (22 + band * 8) * (1 + .18 * Math.sin(t * 3 + band * .03)
          + .08 * Math.cos(t * 7) + .045 * Math.sin(13 * t + .14 * band) + .012 * Math.sin(31 * t));
        points.push([Math.round(stretch * radius * Math.cos(t)), Math.round(radius * Math.sin(t))]);
      }
      const line = document.createElementNS(group.namespaceURI, 'path');
      line.setAttribute('d', 'M' + points.join('L') + 'Z');
      if (band % 5 === 0) line.setAttribute('stroke-width', '1.4');
      group.appendChild(line);
    }
    $('terrain').appendChild(group);
  }

  // No pack fields are parsed as markup. Both SVG plates are local vector drawings.
  back.innerHTML = `<svg viewBox="0 0 600 600" fill="none" stroke="currentColor">
    <defs>
      <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
        <circle cx="2" cy="2" r="1.2" fill="currentColor" stroke="none"/>
      </pattern>
      <pattern id="diagonal" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <path d="M0 0V6" stroke-width="2"/>
      </pattern>
      <path id="legend" d="M70 300a230 230 0 1 1 460 0a230 230 0 1 1-460 0"/>
      <path id="burst" d="M0 -23Q2 -2 18 0Q2 2 0 23Q-2 2 -18 0Q-2 -2 0 -23Z"/>
    </defs>
    <circle class="disc" cx="300" cy="300" r="216" fill="var(--ap-surface)" stroke="var(--ap-line)"/>
    <circle cx="300" cy="300" r="249" stroke="var(--ap-line)" stroke-width=".9"/>
    <path d="${instruments.ticks(300,243,120,10,3,10)}" stroke-width="1.1" opacity=".58"/>
    <circle cx="300" cy="300" r="249" stroke-width="2.5" stroke-linecap="round"
      stroke-dasharray="118 1447" transform="rotate(-104 300 300)"/>
    <circle cx="300" cy="51" r="5" fill="currentColor" stroke="var(--ap-page)" stroke-width="2"/>
    <text fill="var(--ap-secondary)" stroke="none" font-size="11" letter-spacing="2.5" font-family="Segoe UI,sans-serif">
      <textPath href="#legend" startOffset="3%">RESONATOR　 /　 ARCHIVE</textPath>
      <textPath href="#legend" startOffset="53%">BLACK SHORES　 /　 2.5 D</textPath>
    </text>
  </svg>`;
  front.innerHTML = `<svg viewBox="0 0 600 600" fill="none" stroke="currentColor">
    <g class="construction">
      <circle cx="300" cy="300" r="216" fill="url(#dots)" opacity=".12"/>
      <path d="M203 126H397V145H203Z" fill="url(#diagonal)" stroke="none" opacity=".35"/>
      <use href="#burst" transform="translate(300 300) scale(.55)" fill="currentColor"/>
      <path d="M-40 300H660M300 -24V625 M135 109V491M465 109V491 M113 135H485M113 465H485" stroke-dasharray="6 5"/>
      <circle cx="300" cy="300" r="165" stroke-width="1.4"/>
      <circle cx="300" cy="300" r="112" stroke-dasharray="3 6"/>
      <path id="bearing" d="M300 300H560" stroke-width="1.5"/>
      <path d="M135 116H465M128 123l14-14m316 14 14-14M133 300l167-165 166 165-166 165z"/>
      <g stroke="none" fill="currentColor" font-family="Consolas" font-size="14" font-weight="bold">
        <text x="266" y="109">Ø 330</text><text x="476" y="291">+ X</text>
        <text x="310" y="486">− Y</text><text x="55" y="473" id="degrees"></text>
      </g>
    </g>
  </svg>`;

  function buildRoster() {
    artwork.clear();
    list.replaceChildren();
    for (const [i, c] of characters.entries()) {
      const btn = document.createElement('button');
      btn.dataset.id = c.id;
      btn.title = c.name;
      btn.setAttribute('aria-label', nameOf(c));
      const label = document.createElement('span');
      label.textContent = nameOf(c);
      const img = new Image();
      img.alt = '';
      const number = document.createElement('small');
      number.textContent = pad(i + 1);
      number.setAttribute('aria-hidden', 'true');
      btn.append(number, img, label);
      btn.addEventListener('click', e => select(c.id, e.detail > 0));
      list.append(btn);

      // Keep a single source per role. A slow read of an earlier pack must not overwrite a new selection.
      const photo = api.getPortrait(c.id).then(src => {
        if (src && btn.isConnected) img.src = src;
        return src;
      }).catch(() => null);
      artwork.set(c.id, photo);
    }
  }

  function showAction() {
    const current = selected === active;
    $('applyRole').replaceChildren(instruments.icon(current ? 'smile' : 'swap'), current ? '打个招呼' : '设为主宠');
    for (const button of list.children) {
      const isMain = button.dataset.id === active;
      button.classList.toggle('current', isMain);
      button.setAttribute('aria-current', String(isMain));
      button.setAttribute('aria-pressed', String(button.dataset.id === selected));
    }
  }

  function revealSelection() {
    if (root.host.hidden || !$('tab-archive').classList.contains('active')) return;
    list.querySelector('[aria-pressed=true]')?.scrollIntoView({
      block: 'nearest', inline: 'nearest', behavior: motion.still() ? 'instant' : 'smooth',
    });
  }
  // A selection made in the model studio can be far outside the hidden strip.
  window.addEventListener('pet-page', revealSelection);

  function select(id, animate = false) {
    const i = characters.findIndex(c => c.id === id);
    if (i < 0) return;
    selected = id;
    onPreview(id);
    const c = characters[i];
    const num = pad(i + 1);
    const latin = c.builtin ? c.name.match(/\((.+)\)$/)?.[1] : 'Custom';
    $('latinName').textContent = latin || 'Resonator';
    $('latinName').classList.toggle('long', latin?.length > 8);
    instruments.name($('displayName'), nameOf(c));
    $('displayName').title = c.name;
    $('greeting').textContent = c.greet;
    $('archiveCode').textContent = 'NO. ' + num;
    $('stampId').textContent = 'BS / R—' + num;
    $('plateNo').textContent = $('folioNow').textContent = num;
    $('folioTotal').textContent = pad(characters.length);
    showAction();
    revealSelection();
    const source = previewImage = artwork.get(id);
    $('portrait').hidden = true;
    source.then(url => {
      if (previewImage !== source || !url) return;
      $('portrait').src = url;
      $('portrait').hidden = false;
    });
    for (const effect of transitions.splice(0)) effect.cancel();
    if (animate && !motion.still() && $('tab-archive').classList.contains('active')) {
      const easing = getComputedStyle(sheet).getPropertyValue('--ease-out');
      for (const el of [$('portrait'), $('latinName')]) {
        transitions.push(el.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 170, easing }));
      }
    }
  }

  function cycle(step, animate) {
    if (!characters.length) return;
    const index = characters.findIndex(c => c.id === selected);
    select(characters[(index + characters.length + step) % characters.length].id, animate);
  }
  $('prevRole').onclick = e => cycle(-1, e.detail > 0);
  $('nextRole').onclick = e => cycle(1, e.detail > 0);
  document.addEventListener('keydown', e => {
    if (root.host.hidden || !$('tab-archive').classList.contains('active') || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    cycle(e.key === 'ArrowLeft' ? -1 : 1, false);
    if (list.contains(e.composedPath()[0])) list.querySelector('[aria-pressed="true"]')?.focus();
  });
  $('applyRole').onclick = async () => {
    if (!selected) return;
    if (selected === active) {
      await runAction('greet');
    } else {
      const chosen = characters.find(c => c.id === selected);
      if (await update({ character: selected })) showToast('已切换为 ' + nameOf(chosen));
    }
  };

  function aim(x, y) {
    const angle = Math.atan2(y, x) * 180 / Math.PI;
    $('bearing').setAttribute('transform', 'rotate(' + angle + ' 300 300)');
    $('degrees').textContent = ((360 - angle) % 360).toFixed(1) + '°';
  }
  $('guideBtn').onclick = () => {
    const on = sheet.classList.toggle('technical');
    $('guideBtn').setAttribute('aria-pressed', String(on));
    aim(1, -.6);
  };
  sheet.addEventListener('pointermove', e => {
    const b = sheet.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width - .5;
    const y = (e.clientY - b.top) / b.height - .5;
    if (sheet.classList.contains('technical')) aim(x,y);
    if (!hover.matches || motion.still()) return;
    back.style.transform = 'translate(' + (-x * 5) + 'px,' + (-y * 5) + 'px)';
    front.style.transform = 'translate(' + (x * 7) + 'px,' + (y * 7) + 'px)';
  });
  function rest() { back.style.transform = front.style.transform = ''; }
  sheet.addEventListener('pointerleave', rest);
  motion.onChange(still => {
    rest();
    if (still) for (const effect of transitions.splice(0)) effect.cancel();
  });
  $('portrait').onerror = () => { $('portrait').hidden = true; };

  function render(snapshot) {
    const last = active;
    active = snapshot.current.character;
    characters = snapshot.characters;
    const key = JSON.stringify(characters.map(c => [c.id, c.name, c.packVersion]));
    const changed = key !== signature;
    if (changed) {
      signature = key;
      buildRoster();
    }
    if (last !== active || !characters.some(c => c.id === selected)) select(active);
    else if (changed) select(selected);
    else showAction();
    const current = characters.find(c => c.id === active);
    $('currentPet').textContent = current ? '主宠　' + nameOf(current) : '';
  }
  return { render, select, get selected() { return selected; } };
}
