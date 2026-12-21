// One original set of metalwork, shared with the shadow-root atlas through
// inherited custom properties. Icons stay independent of their hit targets.
function art(viewBox,draw) {
  return 'url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+viewBox+'" preserveAspectRatio="none">'+draw+'</svg>')+'")';
}
const gold='<linearGradient id="au" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#fffde6"/><stop offset=".25" stop-color="#d9a968"/><stop offset=".59" stop-color="#ffedc2"/><stop offset=".86" stop-color="#e5c289"/><stop offset="1" stop-color="#fff2cd"/></linearGradient>';
const nacre='<linearGradient id="na" x1="1" y1="1" x2=".15" y2="0"><stop stop-color="#73c4d7"/><stop offset=".18" stop-color="#38577a"/><stop offset=".46" stop-color="#132c4b"/><stop offset=".77" stop-color="#2b5077"/><stop offset="1" stop-color="#a0daea"/></linearGradient>';
const reflection='<linearGradient id="high" x1="0" x2=".93" y1=".1" y2=".74"><stop stop-color="#fffcdb"/><stop offset=".34" stop-color="#d9f2ff" stop-opacity=".15"/><stop offset=".8" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#95f6ff"/></linearGradient>';
const jewel=art('0 0 44 40',gold+nacre+
  '<path d="M22 1Q24 17 43 20Q24 22 22 39Q20 22 1 20Q20 17 22 1Z" fill="#1e455b" stroke="url(#au)" stroke-width="1.4"/>'+
  '<path d="M22 5L34 20L22 35L10 20Z" fill="url(#au)" stroke="#ffedc3"/><path d="M22 9L30 20L22 31L14 20Z" fill="url(#na)"/>'+
  '<path d="M22 13L25.5 20L22 27L18.5 20Z" fill="#ceffff"/><path d="M22 14L22 26L19 20Z" fill="#fff"/>'+
  '<path d="M12 11L9 20L12 29M32 11L35 20L32 29" stroke="#c2e9ff" fill="none"/>');
const petal=art('0 0 86 86',gold+nacre+reflection+
  '<path d="M43 5C50 16 76 10 77 39Q78 68 43 79C32 72 9 70 9 44S33 13 43 5Z" fill="url(#na)" stroke="url(#au)" stroke-width="1.2"/>'+
  '<path d="M12 53Q5 25 43 9C48 18 69 10 73 37Q60 28 38 44C23 55 20 55 12 53" fill="url(#high)" opacity=".76"/>'+
  '<g fill="none" stroke="url(#au)"><path d="M44 12Q34 21 25 23Q13 26 13 46M72 41Q71 64 43 73M5 45C2 9 34 19 43 4C53 17 80 8 81 38M8 55Q14 73 37 74M76 58Q70 71 53 73" stroke-width=".82"/>'+
  '<path d="M17 61Q25 70 43 73Q24 67 17 61ZM64 17Q75 20 78 32Q76 20 64 17" fill="#fff7d1"/></g>'+
  '<path fill="#ffedb9" d="M43 69Q44 76 51 77Q44 77 43 85Q42 77 35 77Q42 76 43 69ZM73 15L75 20L80 22L75 23L73 28L72 23L67 22L72 20Z"/>'+
  '<circle cx="19" cy="24" r="1.8" fill="#fff4d2"/>');
function plaque(lit) {
  return art('0 0 214 60',gold+nacre+reflection+
    '<path d="M2 30C28 25 10 4 43 5H173C196 6 193 24 212 30C192 35 204 55 169 55H40Q18 55 15 41Q13 34 2 30Z" fill="'+(lit?'url(#au)':'#102740')+'" fill-opacity="'+(lit?1:.83)+'" stroke="url(#au)" stroke-width="1.25"/>'+
    '<path d="M28 10Q39 1 73 2M143 58Q177 59 186 50M9 30Q23 27 25 17M205 30Q194 34 191 43M11 30Q23 33 25 43M203 30Q194 27 191 17" stroke="url(#au)" fill="none"/>'+
    '<path d="M16 30C32 20 20 8 50 8H170C191 9 185 19 198 30Q185 35 183 44Q181 52 167 52H38Q29 51 25 41Z" fill="none" stroke="'+(lit?'#8d623c':'#bbecfa')+'" stroke-width=".78" opacity=".65"/>'+
    '<path fill="'+(lit?'#68471e':'#eec88a')+'" d="M19 30L25 26L31 30L25 34ZM184 30L190 26L196 30L190 34Z"/>'+
    '<path d="M27 26Q32 8 42 9H145Q96 15 82 27Q62 40 29 37Z" fill="url(#high)" opacity=".44"/>');
}
const iris=art('0 0 90 90',gold+nacre+reflection+
  '<path d="M45 3C56 15 75 9 81 37S64 74 45 86Q35 77 23 75Q9 67 8 47Q8 19 45 3Z" fill="url(#na)" fill-opacity=".68" stroke="url(#au)" stroke-width="1.4"/>'+
  '<path d="M4 42Q11 18 29 17Q39 16 45 4M42 82Q70 81 83 51M30 74Q15 72 13 59M59 11Q78 14 81 33" stroke="#d6eaff" stroke-width="1" fill="none"/>'+
  '<path fill="url(#au)" d="M45 73Q46 82 57 83Q46 84 45 90Q44 84 33 83Q44 82 45 73Z"/>');
const frame=art('0 0 124 124',gold+
  '<path stroke="#adcfe3" stroke-opacity=".46" d="M3 43C3 23 19 6 41 6H106Q109 17 119 19V82C119 102 104 118 80 118H18Q15 107 4 105Z" fill="none"/>'+
  '<g stroke="url(#au)" stroke-width="1.3" fill="none"><path d="M1 44C2 14 16 3 45 3Q17 4 11 26M79 121Q121 119 122 80Q121 115 92 118M105 3Q107 19 122 20M2 104Q17 105 19 121"/></g>'+
  '<path d="M11 6Q12 12 19 13Q12 14 11 20Q10 14 4 13Q10 12 11 6M111 102Q112 110 119 111Q112 112 111 118Q110 112 104 111Q110 110 111 102" fill="url(#au)"/>');
const fin=art('0 0 70 105',gold+nacre+
  '<path d="M1 1Q1 21 27 22C75 22 85 75 26 82Q3 84 1 104" stroke="url(#au)" stroke-width="1.45" fill="url(#na)" fill-opacity=".86"/>'+
  '<path d="M2 25Q39 25 52 34M2 81Q42 81 54 67M49 21Q64 25 64 46" fill="none" stroke="#ffe8ad"/>'+
  '<path fill="#fff1cb" d="M61 43Q62 52 70 53Q62 54 61 62Q60 54 52 53Q60 52 61 43"/>');
export function enamel(root){
  const style=root.style;
  for(const [key,val] of Object.entries({jewel,petal,iris,frame,fin,plaque:plaque(false),sun:plaque(true)}))
    style.setProperty('--inlay-'+key,val);
}
