import './ink.js';
import { installDesktopKinetics, A, E, isReduced, scramble, glitch, uiTick } from './kinetics.js';
import { installParticlePlanet } from './planet.js';
import { installOpening } from './opening.js';
import { installDesktopUX } from './desktop-ux.js';
import { harmonic } from './harmonic.js';
import { captureScene, flipScene } from './flip.js';
import flipCSS from './flip.css';
import { enamel } from './jewels.js';
import jewelsCSS from './jewels.css';
import { mountPlayer } from './player.js';
import { playEffect } from '../atlas/foley.js';
import { tableau, contact } from './tide.js';
import tideCSS from './tide.css';
import shared from './coast.css';
import desktopCSS from './desktop.css';
import mobileCSS from './mobile.css';

const paths = {
  play: 'M8 4.9v14.2l11-7.1Z', pause: 'M7 5h3v14H7zM14 5h3v14h-3z', skip: 'M5.5 5.5v13L16 12zM18 5.5v13',
  close: 'M6 6l12 12M18 6 6 18', volume: 'M3 9h4l5-4v14l-5-4H3ZM16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14',
  home: 'M2 12h3l7-9 7 9h3M6 10v10h12V10M12 10v6m-3-3h6',
  scene: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 13 5-5 4 4 5-7 4 5M10 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  left: 'M19 12H5M11 6l-6 6 6 6', right: 'M5 12h14M13 6l6 6-6 6', down: 'M6 9l6 6 6-6',
  cuddle: 'M7 11V6.5a1.5 1.5 0 013 0V11M10 10V4.5a1.5 1.5 0 013 0V10M13 10V5.5a1.5 1.5 0 013 0V12M16 9.5a1.5 1.5 0 013 0V14a7 7 0 01-7 7h-1a6 6 0 01-5-2.7L4 15a1.6 1.6 0 012.6-1.8L8 15',
  cheek: 'M9 11V5a1.5 1.5 0 013 0v6M12 10.5a1.5 1.5 0 013 0V12M15 11a1.5 1.5 0 013 0v3a7 7 0 01-7 7 6 6 0 01-5.2-3L4 15a1.5 1.5 0 012.5-1.6L9 16M3 4l2 2M15 3l-1.5 2',
  snack: 'M12 7c-2-2.5-7-2-7 3.5 0 5 3.5 9.5 7 9.5s7-4.5 7-9.5C19 5 14 4.5 12 7zM12 7c0-2 1-3.5 3-4',
  starry: 'M12 3c.7 4.8 2.6 6.9 7.5 7.5-4.9.6-6.8 2.7-7.5 7.5-.7-4.8-2.6-6.9-7.5-7.5C9.4 9.9 11.3 7.8 12 3zM19 16l.6 2 1.9.6-1.9.6L19 21l-.6-1.8-1.9-.6 1.9-.6z',
  garden: 'M12 21v-8Q12 3 22 3q0 10-10 10ZM12 18Q2 17 2 7q9 0 10 9m1-4 4-4M4 21h16',
  map: 'M12 2v3m0 14v3M2 12h3m14 0h3M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 16l2-6 6-2-2 6Z',
};
const icon = (name) => '<svg class="coastIcon ' + name + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';

// Android legacy seal kept intact; Desktop uses the new v3.7 diamond + tide-wave emblem.
export const seal = '<svg class="seal" viewBox="0 0 48 46" aria-hidden="true"><g fill="currentColor"><path d="M24 1c-1 11-3 16-12 20 9 1 11 5 12 16 1-11 3-15 12-16C27 17 25 12 24 1Z"/><path d="M3 5q12 6 15 11L7 13l11 7Q5 21 3 5Zm42 0Q33 11 30 16l11-3-11 7Q43 21 45 5ZM2 21q16 0 18 6 1 7-12 13 7-8 7-12-6 1-13-7Zm44 0q-16 0-18 6-1 7 12 13-7-8-7-12 6 1 13-7Z"/><path d="m24 37 2 4-2 4-2-4Z"/></g></svg>';
export const desktopEmblem = '<svg class="v37-emblem" viewBox="0 0 34 34" aria-hidden="true"><path d="M17 1.5 32.5 17 17 32.5 1.5 17Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 19.5q5.25-5 10.5 0t10.5 0" fill="none" stroke="var(--acc)" stroke-width="2"/><path d="M17 7v6" stroke="currentColor" stroke-width="1.5"/><circle cx="17" cy="25.5" r="1.6" fill="currentColor"/></svg>';

const brandMobile = seal + '<span>黑海岸终端<small>BLACK SHORES</small></span>';
const brandDesktop = desktopEmblem + '<div><b id="wordmark">黑海岸终端</b><small>BLACK SHORES</small></div>';

const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const $ = (id) => document.getElementById(id);
const verbs = [
  ['cuddle', '摸摸头', 'PAT', '01', 'ACT-01'],
  ['cheek', '戳脸', 'POKE', '02', 'ACT-02'],
  ['snack', '投喂', 'FEED', '03', 'ACT-03'],
  ['starry', '星星眼', 'SPARKLE', '04', 'ACT-04'],
];
const feedback = { cuddle: '再摸一下，好吗？', cheek: '被你发现啦。', snack: '唔，好吃！', starry: '看，星星落下来了。', wink: '收到你的心意了。' };

function arrival(el, dir) {
  el.getAnimations().filter((a) => a.id === 'arrival').forEach((a) => a.cancel());
  if (reduced.matches) return;
  const a = el.animate([{ opacity: 0.38, translate: (dir * 13) + 'px 5px' }, { opacity: 1, translate: '0 0' }],
    { duration: 295, easing: 'cubic-bezier(.16,.75,.22,1)' });
  a.id = 'arrival';
}

function burst(stage, kind) {
  const desktop = !!window.settingsAPI;
  if (desktop) {
    if (isReduced()) return;
    const count = kind === 'starry' ? 9 : 5;
    for (let i = 0; i < count; i++) {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.setAttribute('viewBox', '0 0 24 24');
      s.setAttribute('class', 'v37-spark');
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML = '<path d="M12 0C13 8 16 11 24 12 16 13 13 16 12 24 11 16 8 13 0 12 8 11 11 8 12 0Z"/>';
      const a = Math.random() * Math.PI * 2;
      const r = 115 + Math.random() * 85;
      s.style.left = '50%';
      s.style.top = '48%';
      stage.append(s);
      const scale = (0.65 + Math.random() * 0.75).toFixed(2);
      const rot = Math.round(-90 + Math.random() * 180);
      const an = A(s, [
        { transform: 'translate(-50%,-50%) scale(0) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * r).toFixed(1)}px),calc(-50% + ${(Math.sin(a) * r).toFixed(1)}px)) scale(${scale}) rotate(${rot}deg)`, opacity: 1, offset: 0.7 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * r * 1.1).toFixed(1)}px),calc(-50% + ${(Math.sin(a) * r * 1.1).toFixed(1)}px)) scale(0)`, opacity: 0 },
      ], { duration: 720 + Math.random() * 260, delay: i * 28, easing: E.expo, fill: 'forwards' });
      const rm = () => s.remove();
      if (an) an.finished.then(rm, rm); else rm();
    }
    return;
  }
  if (reduced.matches) return;
  stage.querySelectorAll('.starlit').forEach((el) => el.remove());
  for (let i = 0; i < 5; i++) {
    const box = document.createElement('span');
    box.className = 'starlit';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = icon(i % 2 === 0 && ['cuddle', 'snack'].includes(kind) ? kind : 'starry');
    const sign = i % 2 === 0 ? 1 : -1;
    box.style.left = (50 + sign * (21 + i * 2)) + '%';
    box.style.top = (46 - i * 6) + '%';
    stage.append(box);
    const x = (15 + i * 3) * sign;
    const a = box.animate([{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, offset: 0.22 },
      { opacity: 0, transform: 'translate(' + x + 'px,-55px) rotate(' + sign * 20 + 'deg) scale(1.18)' }],
      { duration: 720, delay: i * 47, easing: 'cubic-bezier(.15,.7,.35,1)' });
    a.onfinish = () => box.remove();
  }
}

const base = new URL('.', document.currentScript.src).href;

function install(options) {
  const desktop = !!window.settingsAPI;
  const css = document.createElement('style');
  if (desktop) {
    installDesktopKinetics();
    css.textContent = flipCSS + desktopCSS;
    document.head.append(css);
  } else {
    enamel(document.documentElement);
    css.textContent = shared + tideCSS + flipCSS + jewelsCSS + mobileCSS;
    document.head.append(css);
  }

  const mark = document.querySelector('.coastBrand');
  if (mark) mark.innerHTML = desktop ? brandDesktop : brandMobile;

  const player = mountPlayer($('radio'), base, icon, options.announce);
  const stage = $(desktop ? 'cove' : 'stage');

  let art = { pulse() {}, drift() {} };
  let accent = () => {};

  if (!desktop) {
    stage.dataset.surface = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    art = tableau(stage);
    accent = harmonic(document.querySelector('.soundSigil'));
    const hover = matchMedia('(hover:hover) and (pointer:fine)');
    stage.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      contact(stage, e.clientX, e.clientY);
    });
    stage.addEventListener('pointermove', (e) => {
      if (reduced.matches || !(hover.matches || e.buttons)) return;
      const box = stage.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width - 0.5;
      const y = (e.clientY - box.top) / box.height - 0.5;
      art.drift(Math.round(-18 * x), Math.round(-14 * y));
    });
    const settle = () => art.drift(0, 0);
    for (const type of ['pointerleave', 'pointerup', 'pointercancel']) stage.addEventListener(type, settle);
    stage.addEventListener('tidal-reply', (e) => { art.pulse(e.detail); accent(); });
  } else {
    art = {
      pulse(kind) {
        const ring = document.querySelector('#tab-home .ring.r3');
        if (ring && !isReduced()) {
          A(ring, [
            { transform: 'translate(-50%,-50%) scale(.72)', opacity: 0.1 },
            { transform: 'translate(-50%,-50%) scale(1.06)', opacity: 1, offset: 0.55 },
            { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
          ], { duration: 680, easing: E.snap });
        }
        if (kind === 'turn') {
          window.dispatchEvent(new CustomEvent('v37-planet-pulse', { detail: { kind } }));
        }
      },
      drift() {},
    };
  }

  const pet = $(desktop ? 'companion' : 'pet');
  const touch = $('touchKeys');
  if (touch) {
    touch.textContent = '';
    for (const [action, label, en, num, code] of verbs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.gesture = action;
      if (desktop) {
        btn.className = 'tile cut';
        btn.dataset.r = '';
        btn.dataset.code = code;
        btn.setAttribute('data-in', '');
        btn.innerHTML = `<span class="n">${num}</span>${icon(action)}<span><b>${label}</b><small>${en}</small></span>`;
      } else {
        btn.innerHTML = icon(action) + '<span>' + label + '</span>';
      }
      btn.onclick = () => act(action);
      touch.append(btn);
    }
  }

  function act(kind) {
    options.react(kind, feedback[kind]);
    accent();
    if (desktop || kind === 'starry') art.pulse(kind);
    burst(stage, kind);
    if (desktop) {
      uiTick('click');
      const box = $('petbox');
      if (box && !isReduced()) {
        const G = {
          cuddle: [{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(-50%,-50%) scale(1.06,.9)', offset: 0.3 }, { transform: 'translate(-50%,-50%)' }],
          cheek:  [{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(-50%,-50%) rotate(-7deg)', offset: 0.25 }, { transform: 'translate(-50%,-50%) rotate(5deg)', offset: 0.55 }, { transform: 'translate(-50%,-50%)' }],
          snack:  [{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(-50%,-56%) scale(.97,1.04)', offset: 0.35 }, { transform: 'translate(-50%,-50%) scale(1.04,.95)', offset: 0.7 }, { transform: 'translate(-50%,-50%)' }],
          starry: [{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(-50%,-50%) scale(1.08)', offset: 0.4 }, { transform: 'translate(-50%,-50%)' }],
          wink:   [{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(-50%,-50%) scale(1.05)', offset: 0.35 }, { transform: 'translate(-50%,-50%)' }],
        };
        A(box, G[kind] || G.cuddle, { duration: 600, easing: E.settle });
      }
    }
  }

  const travel = (dir) => { options.step(dir); window.petHaptic?.('tick'); };
  for (const [id, dir] of [['priorPet', -1], ['nextPet', 1]]) {
    const b = $(id);
    if (!b) continue;
    b.innerHTML = icon(dir < 0 ? 'left' : 'right');
    b.onclick = () => travel(dir);
  }

  if (!desktop) {
    for (const [name, file] of Object.entries({ map: 'mist.webp', shelf: 'beacon.png', garden: 'rinascita.jpg' })) {
      document.documentElement.style.setProperty('--shore-' + name, 'url("' + base + 'scenes/' + file + '")');
    }
    for (const name of ['map', 'garden']) $('jump-' + name).firstChild.innerHTML = icon(name);
    $('stageScene').firstElementChild.innerHTML = icon('scene');
    $('stageScene').firstElementChild.className = 'location';
    const ready = () => document.querySelector('.shell').classList.toggle('obscured', document.documentElement.classList.contains('atlas-visible'));
    window.addEventListener('pet-page', ready);
    document.addEventListener('visibilitychange', ready);
  }

  let previous;
  function identify(id, name, dir = 1) {
    if (!desktop) pet.setBreathing(true, id);
    const roman = $('petRoman');
    if (desktop) {
      scramble(roman, (name || 'COMPANION').toUpperCase(), 520);
      if (previous && previous !== id) {
        playEffect('turn');
        art.pulse('turn');
        const box = $('petbox');
        if (box && !isReduced()) {
          A(box, [
            { clipPath: dir > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', transform: `translate(calc(-50% + ${dir * 44}px),-50%) scale(.92)`, filter: 'brightness(2.1)' },
            { clipPath: 'inset(0 0 0 0)', transform: 'translate(-50%,-50%)', filter: 'brightness(1)' },
          ], { duration: 620, easing: E.snap });
        }
        setTimeout(() => glitch($('partnerName')), 680);
      }
    } else {
      roman.textContent = name || 'Companion';
      if (previous && previous !== id) {
        playEffect('turn');
        arrival(pet, dir);
        art.pulse('turn');
        arrival(roman, dir);
        accent();
      }
    }
    previous = id;
  }

  if (desktop) {
    installParticlePlanet();
    installOpening();
    installDesktopUX();
  }

  return { act, identify, player, art };
}

window.Shore = { install, icon, burst, captureScene, flipScene };
