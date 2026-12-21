// Enamel miniatures in a 100-unit die. Colours belong to the three families.
const paints=[['#ff866a','#bf4749','#531b38'],['#77f3ea','#1e9fc3','#123369'],['#d4b5ff','#8d74ff','#402581']];
export const rarity=['#83c7ff','#ce9aff','#ff86ae','#ffcd66'];
export const hue=i=>paints[i.s][0];
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
export function relic(i,angle=0,stretch=false){
 const [a,b,c]=paints[i.s];
 const metal='#ffdf9c',steel='#fff7ea',ink='#0c1630';
 let art='';
 switch(i.t){
 case 0:
  art=`<path d="M2 45L19 42L66 42L101 50L67 59H17L2 54Z" fill="${steel}"/><path d="M17 49H96L64 57H20" fill="${b}"/>
  <path d="M25 50L62 46L87 50L62 54Z" fill="${c}"/><path d="M24 50L68 49L50 51Z" fill="white" stroke="none"/>
  <path d="M12 24L32 35L39 49L31 65L11 77L21 53L5 50L21 47Z" fill="${metal}"/>
  <path d="M11 33L24 39L30 50L24 61L11 67L21 50Z" fill="${b}"/><path d="M17 50L27 41L36 50L27 59Z" fill="${a}"/>`;break;
 case 1:
  art=`<path d="M50 3Q29 21 8 18L13 58Q17 79 50 97Q84 78 88 48L92 18Q71 20 50 3" fill="${metal}"/>
   <path d="M50 13L84 25L79 55L50 87L22 55L16 25Z" fill="${c}"/>
   <path d="M50 13V86L22 55L16 25Z" fill="${b}"/><path d="M14 29L42 42L50 26L58 42L86 29L63 57L50 82L37 56Z" fill="${metal}"/>
   <path d="M50 21L64 48L50 71L36 48Z" fill="${a}"/><path d="M50 27V65L60 48Z" fill="${b}"/>`;break;
 case 2:
  art=`<path d="M50 1L86 33L76 73L50 99L21 72L14 32Z" fill="${b}"/><path d="M50 1L65 33L36 33Z" fill="${steel}"/>
    <path d="M50 99L36 33H65Z" fill="${a}"/><path d="M65 33L86 33L50 99Z" fill="${c}"/>
    <path d="M14 32L36 33L50 99Z" fill="${b}"/><path d="M5 49L50 69L94 47L72 77L50 83L26 76Z" fill="${metal}"/>`;break;
 case 3:
  art=`<circle cx="50" cy="14" r="11" fill="none" stroke="${metal}" stroke-width="6"/><circle cx="50" cy="82" r="12" fill="${a}"/>
   <path d="M43 15H57Q77 21 77 53L90 73Q48 91 10 73L24 53Q22 23 43 15" fill="${metal}"/>
   <path d="M50 19Q66 24 68 56L79 69L50 75L22 69L32 56Q31 24 50 19Z" fill="${b}"/>
   <path d="M19 47L50 55L81 47L50 67Z" fill="${metal}"/><path d="M50 26L61 46L50 59L39 46Z" fill="${a}"/>`;break;
 case 4:
  art=`<path d="M15 10L24 87L85 90Z" fill="none" stroke="${a}" stroke-width="3"/>
    <path d="M9 3L29 12L57 49L89 71L98 97L71 76L39 51L20 28Z" fill="${metal}"/>
    <path d="M5 6L52 30L63 50L81 64L96 96L55 59L41 41Z" fill="${b}"/>
    <path d="M12 91L33 61L73 24L64 21L96 5L78 39L76 31L34 74Z" fill="${a}"/>`;break;
 case 5:
  art=`<path d="M34 13L50 32L67 13L95 25L84 49L75 45L76 87L50 96L24 87L25 45L13 51L5 24Z" fill="${b}"/>
    <path d="M5 14L50 42L95 14L81 53L50 74L19 53Z" fill="${metal}"/><path d="M12 23L50 50L88 23L77 45L50 64L23 45Z" fill="${c}"/>
    <path d="M50 22L65 50L50 83L35 50Z" fill="${a}"/><path d="M50 29V77L61 51Z" fill="${b}"/>`;break;
 case 6:
  art=`<circle cx="50" cy="18" r="14" fill="${b}"/><circle cx="50" cy="18" r="7" fill="${a}"/>
    <path d="M24 34H76L69 45H56V76L77 65L68 60L95 44L92 75L85 69L50 98L15 69L8 75L5 44L32 60L23 65L44 76V45H31Z" fill="${metal}"/>
    <path d="M50 20L60 40L50 89L40 40Z" fill="${a}"/>`;break;
 case 7:
  art=`<path d="M3 15L33 42L50 8L67 42L97 15L79 79L50 95L21 79Z" fill="${metal}"/>
    <path d="M13 34L39 56L50 23L61 56L87 34L76 74L50 83L24 74Z" fill="${b}"/>
    <path d="M63 12L34 55H48L42 91L68 43H55Z" fill="${steel}"/>`;break;
 }
 const long=i.t===0&&stretch;
 return `<svg viewBox="${long?'-4 26 108 48':'-4 -4 108 108'}" class="relic" aria-hidden="true" style="rotate:${angle}deg"><g stroke="${ink}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${art}</g></svg>`;
}
export function wheel(){
 return `<svg viewBox="-100 -100 200 200" class="halo" fill="none" stroke="currentColor" stroke-width=".7" aria-hidden="true">
 <circle r="90" stroke-dasharray="1 4"/><circle r="82" stroke-width=".4"/><circle r="77" stroke-dasharray="51 10 2 10"/>
 ${repeat(5,i=>`<ellipse rx="92" ry="67" transform="rotate(${i*36})" opacity=".45"/>`)}
 ${repeat(4,i=>`<path transform="rotate(${i*90})" d="M0 -99L5 -84L0 -70L-5 -84Z" fill="#33465d"/><path transform="rotate(${i*90})" d="M0 -94L2 -84L0 -77L-2 -84Z" fill="currentColor"/>`)}</svg>`;
}
export function sentinel(level){
 const [a,b,c]=paints[(level+2)%3];
 return `<svg viewBox="-100 -100 200 200" class="sentinel" fill="${c}" stroke="#ffe7bf" stroke-width="1.2">
 ${repeat(4+level%4,i=>`<g transform="rotate(${i*360/(4+level%4)})"><path d="M-25 -41L-22 -66L0 -98L16 -58L21 -41L-1 -22Z"/><path d="M-18 -61L0 -88L-4 -38Z" fill="${b}"/><path d="M-3 -72L0 -88L5 -65L0 -43Z" fill="${a}" stroke="none"/></g>`)}
 <circle r="50" fill="#1b213e" stroke="#d2a76e" stroke-width="4"/><circle r="41" stroke-dasharray="1 4" stroke-width="4"/>
 <path d="M-46 0Q-5 -58 46 0Q3 61 -46 0" fill="#0a152c"/><circle r="21" fill="${a}"/><path d="M0 -20L9 0L0 20L-9 0Z" fill="#09152b"/><circle cx="7" cy="-8" r="5" fill="white"/></svg>`;
}
