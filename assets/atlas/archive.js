'use strict';

export function createArchive({ root, instruments, api, update, runAction, showToast, onPreview }) {
  const $ = id => root.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const sheet = $('plate');
  const list = $('roster');
  const nameOf = c => c.name.split(' (')[0];
  const swatches = {
    shorekeeper: '#69d6de', aemeath: '#f797ac', qingxiao: '#71c6bc', denia: '#bb98fb',
    lily: '#f1b873', 'rover-female': '#f4c251', 'rover-male': '#93abcf',
  };
  let characters = [], active, selected, signature;
  let previewImage;
  const artwork = new Map();
  const transitions = [];
  const back = $('printBack'), front = $('printFront');
  const sprite = $('sprite');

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
    <g stroke-width=".8" opacity=".48">
      <path d="M300 -90V695M-70 300H730M45 45L555 555M-42 498L640 103M30 375L630 210"/>
      <circle cx="300" cy="300" r="256" stroke-dasharray="2 5"/>
      <path d="M92 159L341 34L548 277L391 532L110 462Z"/>
    </g>
    <g stroke="none">
      <circle cx="247" cy="322" r="200" fill="url(#dots)" opacity=".62"/>
      <path d="M65 308H167V412H65Z" fill="url(#diagonal)" opacity=".6"/>
      <circle cx="300" cy="300" r="209" fill="#f8f9f5" opacity=".82"/>
      <circle class="disc" cx="300" cy="300" r="174" fill="currentColor"/>
      <circle cx="300" cy="300" r="174" fill="url(#dots)" opacity=".35" color="white"/>
      <path d="M122 432L440 80L508 111L201 482Z" fill="currentColor" opacity=".15"/>
    </g>
    <circle cx="300" cy="300" r="185" stroke-width="1.2"/>
    <circle cx="300" cy="300" r="211" stroke-width="2" stroke-dasharray="534 38 174 140 13 16 4 42 185 26 19 152"/>
    <circle cx="301" cy="298" r="209.5" stroke-width=".8"/>
    <circle cx="300" cy="300" r="235" stroke-width="9" stroke="var(--spot)" stroke-dasharray="278 14 12 1420" transform="rotate(-55 300 300)"/>
    <circle cx="300" cy="300" r="217" stroke-width="5" stroke="#171c21" stroke-dasharray="101 912 140 416" transform="rotate(95 300 300)"/>
    <path d="${instruments.ticks(300,204,180,13,4)}" stroke-width="1.15" stroke="#202733"/>
    <text fill="#18222f" stroke="none" font-size="10.5" letter-spacing="3.7" font-family="Arial" font-weight="bold">
      <textPath href="#legend" startOffset="3%">WUTHERING WAVES　 /　 RESONATOR ARCHIVE　 +　 WUWA</textPath>
      <textPath href="#legend" startOffset="53%">FIELD RECORD　 /　 DESKTOP COMPANION　 +　 2.5 D</textPath>
    </text>
    <g stroke-width="1.2" transform="rotate(-21 300 300)">
      <ellipse cx="300" cy="300" rx="302" ry="91"/>
      <ellipse cx="300" cy="302" rx="308" ry="95" opacity=".55"/>
      <circle cx="42" cy="347" r="5" fill="var(--yellow)" stroke="#131b27"/>
    </g>
    <g fill="currentColor" stroke="none">
      <use href="#burst" x="436" y="68"/><use href="#burst" transform="translate(463 50) scale(.48)"/>
      <use href="#burst" transform="translate(149 485) scale(.72)"/>
      <path d="M81 138h10v10H81z M96 128h5v5h-5z M75 152h4v4h-4z M512 412h11v11h-11z M538 394h6v6h-6z"/>
    </g>
    <g fill="var(--yellow)" stroke="#192233" stroke-width="1.6">
      <path d="M71 215l8-8 8 8-8 8zM548 277l8-8 8 8-8 8zM310 533l6-6 6 6-6 6z"/>
    </g>
  </svg>`;
  front.innerHTML = `<svg viewBox="0 0 600 600" fill="none" stroke="currentColor">
    <g stroke-linejoin="round" transform="translate(65 373) rotate(-13)">
      <path d="M-12 23L76 0L47 58L25 36L14 48L13 31Z" fill="#f8faf8" stroke-width="1.8"/>
      <path d="M13 31L76 0L25 36L14 48Z" fill="currentColor"/>
      <path d="M-46 37L-22 30M-63 48L-9 33M-31 49L0 40"/>
    </g>
    <g transform="translate(449 124) rotate(9)" stroke="#1b2a50" stroke-width="1.3">
      <path d="M0 0H92V43H0z" fill="#fafbf8"/><path d="M0 0H92V10H0Z" fill="currentColor"/>
      <path d="M6 5h4m3 0h4m3 0h4" stroke="white" stroke-width="3"/>
      <path d="M7 27h11l3-4 3 11 3-15 3 14 4-11 4 5h7l2-3 3 6 3-3h5M65 21h20M65 26h16M65 31h9"/>
    </g>
    <path d="M517 351l-26 46h48zM73 134l-8-8-8 8 8 8z" stroke-width="1.5"/>
    <path d="M77 459l-30 25H-8m488-286 30-21h87M126 155l-49 21H4" stroke-width=".9"/>
    <g class="construction">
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
      button.classList.toggle('current', button.dataset.id === active);
      button.setAttribute('aria-pressed', String(button.dataset.id === selected));
    }
  }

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
    ShoreInk.replace($('displayName'),nameOf(c));
    $('displayName').title = c.name;
    $('greeting').textContent = c.greet;
    $('archiveCode').textContent = 'NO. ' + num;
    $('stampId').textContent = 'BS / R—' + num;
    $('plateNo').textContent = $('folioNow').textContent = num;
    $('folioTotal').textContent = pad(characters.length);
    sheet.style.setProperty('--spot', swatches[id] || '#9ecadc');
    showAction();
    if ($('tab-archive').classList.contains('active')) {
      list.children[i].scrollIntoView({ block:'nearest', inline:'nearest', behavior:reduced.matches?'auto':'smooth' });
    }
    const source = previewImage = artwork.get(id);
    $('portrait').hidden = true;
    source.then(url => {
      if (previewImage !== source || !url) return;
      $('portrait').src = url;
      $('portrait').hidden = false;
    });
    for (const effect of transitions.splice(0)) effect.cancel();
    if (animate && !reduced.matches) {
      const easing = getComputedStyle(sheet).getPropertyValue('--ease-out');
      for (const [el, start, delay] of [
        [back.firstChild, 'rotate(-6deg)', 0], [$('portrait'), 'translate(0,5%) scale(.97)', 30],
        [front.firstChild, 'translate(2%,0)', 60], [$('latinName'), 'translate(-2%,0)', 0],
      ]) {
        transitions.push(el.animate([{ opacity: .18, transform: start }, { opacity: 1, transform: 'none' }],
          { duration: 200, easing, delay, fill: 'backwards' }));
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
    if (list.contains(e.target)) list.querySelector('[aria-pressed="true"]')?.focus();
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
    if (!hover.matches || reduced.matches) return;
    back.style.transform = 'translate(' + (-x * 10) + 'px,' + (-y * 10) + 'px)';
    front.style.transform = 'translate(' + (x * 18) + 'px,' + (y * 18) + 'px)';
  });
  function rest() { back.style.transform = front.style.transform = ''; }
  sheet.addEventListener('pointerleave', rest);
  reduced.addEventListener('change', rest);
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
