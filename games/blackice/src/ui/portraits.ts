import boss0Url from '../assets/boss-0.jpg';
import boss1Url from '../assets/boss-1.jpg';
import boss2Url from '../assets/boss-2.jpg';
import boss3Url from '../assets/boss-3.jpg';
import boss4Url from '../assets/boss-4.jpg';
import boss5Url from '../assets/boss-5.jpg';
import cardBackUrl from '../assets/card-back.jpg';
import tableBgUrl from '../assets/rain-hall.png';

import vault from '../assets/vault-hall.png';
import orbit from '../assets/orbit-hall.png';

export const ASSETS = {
  scenes: [tableBgUrl, vault, orbit],
  cardBack: cardBackUrl,
  bosses: [boss0Url, boss1Url, boss2Url, boss3Url, boss4Url, boss5Url] as string[],
};

export function getBossPortraitUrl(venueIndex: number): string {
  return ASSETS.bosses[venueIndex] ?? boss0Url;
}
