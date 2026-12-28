import { isRedSuit, rankLabel, suitSymbol } from '../engine/format';
import type { BiometricTell, DeckCard } from '../types';

/**
 * Razor-sharp bespoke inline SVG icons replacing generic system emojis.
 */
export const ICONS = {
  bolt: `<svg viewBox="0 0 20 20" class="ico"><path d="M11.5 2L4.5 11H10L8.5 18L15.5 9H10L11.5 2Z" fill="currentColor"/></svg>`,
  eye: `<svg viewBox="0 0 20 20" class="ico"><path d="M2 10C4 6 6.8 4.2 10 4.2C13.2 4.2 16 6 18 10C16 14 13.2 15.8 10 15.8C6.8 15.8 4 14 2 10Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.7" fill="currentColor"/></svg>`,
  scan: `<svg viewBox="0 0 20 20" class="ico"><path d="M3 7V4H7M13 4H17V7M17 13V16H13M7 16H3V13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/><circle cx="10" cy="10" r="2.4" fill="currentColor"/></svg>`,
  wave: `<svg viewBox="0 0 20 20" class="ico"><path d="M2 10H5.5L7.5 5L10.5 15L13 8.5L14.8 10H18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  swap: `<svg viewBox="0 0 20 20" class="ico"><path d="M4 7H15M15 7L12 4M15 7L12 10M16 13H5M5 13L8 10M5 13L8 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  jam: `<svg viewBox="0 0 20 20" class="ico"><path d="M10 3V17M6 6V14M14 6V14M2.5 8.5V11.5M17.5 8.5V11.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  prism: `<svg viewBox="0 0 20 20" class="ico"><polygon points="10,2 17.5,10 10,18 2.5,10" fill="none" stroke="currentColor" stroke-width="1.6"/><polygon points="10,6 13.5,10 10,14 6.5,10" fill="currentColor"/></svg>`,
  swords: `<svg viewBox="0 0 20 20" class="ico"><path d="M4 16L15 5M12 4H16V8M16 16L5 5M8 4H4V8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>`,
  chip: `<svg viewBox="0 0 20 20" class="ico"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="3.8" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M10 2.5V5M10 15V17.5M2.5 10H5M15 10H17.5" stroke="currentColor" stroke-width="1.8"/></svg>`,
  cards: `<svg viewBox="0 0 20 20" class="ico"><rect x="4" y="4" width="9" height="12.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M13 6.5H15.5A1.2 1.2 0 0 1 16.7 7.7V16.8A1.2 1.2 0 0 1 15.5 18H8.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`,
  server: `<svg viewBox="0 0 20 20" class="ico"><rect x="3" y="3.5" width="14" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="3" y="11.5" width="14" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6.5" cy="6" r="1" fill="currentColor"/><circle cx="6.5" cy="14" r="1" fill="currentColor"/></svg>`,
  crown: `<svg viewBox="0 0 20 20" class="ico"><path d="M3 15L4.5 6.5L8.2 10L10 4.5L11.8 10L15.5 6.5L17 15H3Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  ascend: `<svg viewBox="0 0 20 20" class="ico"><path d="M10 3L16 10H12.5V17H7.5V10H4L10 3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  trophy: `<svg viewBox="0 0 20 20" class="ico"><path d="M6 4H14V9C14 11.4 12.2 13 10 13C7.8 13 6 11.4 6 9V4ZM6 5.5H3.5C3.5 8 4.5 9.5 6 9.5M14 5.5H16.5C16.5 8 15.5 9.5 14 9.5M10 13V16.5M7 16.5H13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  soundOn: `<svg viewBox="0 0 20 20" class="ico"><path d="M3 8H6.5L11 4.5V15.5L6.5 12H3V8Z" fill="currentColor"/><path d="M14 7.2C15.2 8.4 15.2 11.6 14 12.8M16.2 5C18.4 7.4 18.4 12.6 16.2 15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  soundOff: `<svg viewBox="0 0 20 20" class="ico"><path d="M3 8H6.5L11 4.5V15.5L6.5 12H3V8Z" fill="currentColor"/><path d="M14 7.5L18 12.5M18 7.5L14 12.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  sliders: `<svg viewBox="0 0 20 20" class="ico"><path d="M3 6H17M3 14H17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="7.5" cy="6" r="2.2" fill="#0c1018" stroke="currentColor" stroke-width="1.5"/><circle cx="13" cy="14" r="2.2" fill="#0c1018" stroke="currentColor" stroke-width="1.5"/></svg>`,
  book: `<svg viewBox="0 0 20 20" class="ico"><path d="M4 4.5C4 3.7 4.7 3 5.5 3H16V16.5H5.5C4.7 16.5 4 15.8 4 15V4.5Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7.5 6.5H13M7.5 10H13" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  flame: `<svg viewBox="0 0 20 20" class="ico"><path d="M10.5 2.5C11.5 5.5 8 7.2 8 10C8 11.3 9 12.2 10 12.2C11.3 12.2 12.2 11 12.3 9.5C14.2 10.8 15 12.6 14.5 14.7C13.9 16.8 12 18 10 18C7 18 5 15.8 5 12.6C5 9 8.2 6.5 10.5 2.5Z" fill="currentColor"/></svg>`,
  skull: `<svg viewBox="0 0 20 20" class="ico"><circle cx="10" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8.5" r="1.1" fill="currentColor"/><circle cx="12" cy="8.5" r="1.1" fill="currentColor"/><path d="M8 14.5V17M10 14.5V17M12 14.5V17" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
} as const;

export const HACK_ICONS: Record<string, string> = {
  xray: ICONS.scan,
  tell: ICONS.wave,
  swap: ICONS.swap,
  jammer: ICONS.jam,
  inject235: ICONS.prism,
};

/**
 * Generates an animated live ECG cardiogram SVG scaled to the opponent's real BPM & tell state.
 */
export function renderEcgWaveformSvg(tell: BiometricTell): string {
  const speedSec = Math.max(0.65, Math.min(2.2, 60 / Math.max(45, tell.bpm) * 1.45));
  const color =
    tell.intentHint === 'predator'
      ? '#f43f5e'
      : tell.intentHint === 'bluff_tell'
        ? '#10f59b'
        : tell.intentHint === 'spike'
          ? '#f5c451'
          : '#38e8ff';

  const peakY = tell.stress > 65 ? 3 : tell.intentHint === 'predator' ? 4 : 7;
  const dipY = tell.stress > 65 ? 23 : 20;
  // Two repeating cycles across 160px so translateX(-80px) loops seamlessly
  const cycle = (ox: number) =>
    `L ${ox + 18} 13 L ${ox + 24} 10 L ${ox + 29} 13 L ${ox + 35} 15 L ${ox + 41} ${peakY} L ${ox + 47} ${dipY} L ${ox + 53} 13 L ${ox + 60} 11 L ${ox + 67} 13 L ${ox + 80} 13`;
  const pathD = `M 0 13 ${cycle(0)} ${cycle(80)}`;

  return `
    <div class="ecg-scope" style="--ecg-color:${color};--ecg-dur:${speedSec.toFixed(2)}s">
      <svg viewBox="0 0 80 26" preserveAspectRatio="none" class="ecg-svg" aria-hidden="true">
        <path class="ecg-path" d="${pathD}" fill="none" stroke="${color}" stroke-width="1.75" stroke-linejoin="round"/>
      </svg>
    </div>
  `;
}

/**
 * Renders tactile 3D layered casino chip stacks proportional to pot / ante ratio.
 */
export function renderPotChipsHtml(pot: number, ante: number): string {
  const ratio = Math.max(1, pot / Math.max(1, ante));
  const stackCount = ratio >= 18 ? 4 : ratio >= 8 ? 3 : ratio >= 3 ? 2 : 1;
  const palettes = [
    { top: '#f5c451', side: '#a16207', rim: '#fef08a' }, // Gold
    { top: '#f43f5e', side: '#9f1239', rim: '#fecdd3' }, // Crimson
    { top: '#38e8ff', side: '#0e7490', rim: '#cffafe' }, // Ice Cyan
    { top: '#a855f7', side: '#6b21a8', rim: '#f3e8ff' }, // Violet High-Roller
  ];

  const stacks: string[] = [];
  for (let s = 0; s < stackCount; s++) {
    const chipsInStack = Math.min(7, 2 + Math.floor(Math.log2(ratio + 1)) - (s % 2));
    const pal = palettes[s % palettes.length];
    const discs: string[] = [];
    for (let c = 0; c < Math.max(2, chipsInStack); c++) {
      discs.push(
        `<span class="chip-disc" style="bottom:${c * 4}px;--chip-top:${pal.top};--chip-side:${pal.side};--chip-rim:${pal.rim}"></span>`,
      );
    }
    stacks.push(`<div class="chip-stack">${discs.join('')}</div>`);
  }
  return `<div class="pot-chips" aria-hidden="true">${stacks.join('')}</div>`;
}

/**
 * Luxury Art-Deco × Cyber-Noir playing card face inner composition.
 */
// Each pip is placed by rank. The lower half of a physical card reads upside down.
function pips(rank:number, suit:string) {
  const positions:number[][]=[];
  const whole=(y:number)=>positions.push([50,y]);
  const row=(y:number)=>positions.push([34,y],[66,y]);
  if(rank<4){whole(21);whole(79);if(rank===3)whole(50)}
  else {
    row(21);row(79);
    if(rank===5||rank===9)whole(50);
    if(rank>=6 && rank<=8)row(50);
    if(rank===7||rank===8)whole(35);
    if(rank===8)whole(65);
    if(rank>=9){row(40);row(60)}
    if(rank===10){whole(30);whole(70)}
  }
  return positions.map(([x,y])=>`<i class="pip" style="left:${x}%;top:${y}%;rotate:${y>50?180:0}deg;font-size:calc(var(--width)*${rank<4?.32:rank<7?.255:.217})">${suit}</i>`).join('');
}

function court(rank:number,suit:string) {
  if(rank===14)return `<div class="card-emblem"><svg viewBox="0 0 80 110" class="emblem-svg" fill="none" stroke="#bd8f44">
    <path d="M40 2 79 55 40 108 1 55Z M40 9 73 55 40 101 7 55Z"/>
    <path d="M40 15 44 20 40 25 36 20Z M40 85 44 90 40 95 36 90Z" fill="#bd8f44"/></svg><span class="emblem-glyph">${suit}</span></div>`;
  const crown = rank===13?'M20 24 14 5 25 14 30 2 35 14 46 5 40 24Z':rank===12?'M19 23 12 15 24 14 30 1 36 14 48 15 41 23Z':'M17 24 18 11 32 13 44 4 42 24Z';
  const face=`<path d="M5 54 19 43 19 20 41 20 41 43 55 54 30 63Z" fill="currentColor"/>
  <path d="M20 22 40 22 38 37 31 44 23 37Z" fill="#f5e3bc" stroke="#b28546"/>
  <path d="M23 27 28 28 27 30 23 29 M37 27 32 28 33 30 37 29 M30 29 28 34 31 34 M27 36 33 36 30 38Z" fill="#282931"/>
  <path d="${crown}" fill="#b68439" stroke="#704727"/><path d="M29 17 31 17 31 22 29 22Z" fill="currentColor"/>
  <path d="M11 50 18 44 30 56 42 44 49 50 M19 23 41 23" fill="none" stroke="#e0b668" stroke-width="2"/>`;
  return `<svg class="court" viewBox="0 0 60 110">${face}<g transform="rotate(180 30 55)">${face}</g>
    <path d="M30 40 46 55 30 70 14 55Z" fill="#faedce" stroke="#b28546"/>
    <text x="30" y="62" text-anchor="middle" font-size="23" fill="currentColor">${suit}</text></svg>`;
}

export function renderLuxuryCardFace(card: DeckCard, isOpponent: boolean): string {
  const red = isRedSuit(card.suit);
  const rankTxt = card.mod === 'quantum' ? 'Ω' : rankLabel(card.rank);
  const suitTxt = card.mod === 'quantum' ? '✦' : suitSymbol(card.suit);
  const isRoyal = card.rank >= 11 && card.mod !== 'quantum';
  const modCls =
    card.mod === 'gold'
      ? 'mod-gold'
      : card.mod === 'quantum'
        ? 'mod-quantum'
        : isRoyal
          ? 'royal'
          : '';

  const centerArt =
    card.mod === 'quantum'
      ? `
        <div class="card-emblem quantum-emblem">
          <svg viewBox="0 0 64 64" class="emblem-svg">
            <polygon points="32,4 58,32 32,60 6,32" fill="none" stroke="currentColor" stroke-width="2" opacity="0.75"/>
            <polygon points="32,13 49,32 32,51 15,32" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.5"/>
            <circle cx="32" cy="32" r="7" fill="currentColor"/>
          </svg>
          <span class="emblem-glyph">Ω</span>
        </div>
      `
      : isRoyal ? court(card.rank,suitTxt) : pips(card.rank,suitTxt);

  const modRibbon =
    card.mod === 'gold'
      ? `<div class="card-seal gold-seal">24K +40%</div>`
      : card.mod === 'quantum'
        ? `<div class="card-seal quantum-seal">WILD +60%</div>`
        : '';

  return `
    <div class="card-face card-front ${red ? 'suit-red' : 'suit-dark'} ${modCls} ${isOpponent ? 'opp-card' : ''}">
      <div class="card-inner-frame"></div>
      <div class="card-idx top-left">
        <span class="idx-rank">${rankTxt}</span>
        <span class="idx-suit">${suitTxt}</span>
      </div>
      ${centerArt}
      ${modRibbon}
      <div class="card-idx bot-right">
        <span class="idx-rank">${rankTxt}</span>
        <span class="idx-suit">${suitTxt}</span>
      </div>
    </div>
  `;
}
