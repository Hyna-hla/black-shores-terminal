// Draw at any scale. No fragment IDs, so the two pets and the kitchen can share a page.
const art = [
  '<path d="M52 42 38 89" stroke="#693826" stroke-width="8"/><path d="M52 42 38 89" stroke="#ffce80" stroke-width="4"/>'+
  '<g data-rotor>'+[0,90,180,270].map((v,i)=>'<g transform="rotate('+v+' 50 43)"><path d="M50 43Q17 24 50 5L69 22Q52 18 50 43Z" fill="'+(i%2?'#ff879c':'#ff526f')+'"/><path d="M50 43Q55 20 69 22L50 5Z" fill="#ffe0bb"/></g>').join('')+
  '<circle cx="50" cy="43" r="8" fill="#ffcf58"/><circle cx="48" cy="41" r="3" fill="white" stroke="none"/></g>',
  '<path d="M51 63Q72 72 51 79T29 94" fill="none" stroke="#9e5240" stroke-width="4"/><path d="M58 74 75 71 68 83 58 77 48 83 43 70Z" fill="#f57953"/>'+
  '<path d="M51 5 90 31 51 69 11 31Z" fill="#ffe293"/><path d="M51 5 51 69 11 31Z" fill="#f6a435"/><path d="M12 31 51 35 90 31 51 69Z" fill="#e77341"/><path d="M51 35 90 31 51 69Z" fill="#fff1c4"/>'+
  '<path d="M51 18 56 30 70 33 56 37 51 50 46 37 32 33 46 30Z" fill="#fff9d5"/>',
  '<path d="M28 32C26 -1 74 -1 72 32" fill="none" stroke-width="6"/><path d="M50 72V91" stroke-width="5"/><path d="M42 94Q45 76 50 76T58 94Z" fill="#e45b42"/>'+
  '<rect x="34" y="22" width="32" height="55" rx="5" fill="#995536"/><rect x="9" y="29" width="82" height="41" rx="20" fill="#ff8534"/><ellipse cx="50" cy="49" rx="26" ry="22" fill="#ffba43"/><ellipse cx="50" cy="49" rx="13" ry="22" fill="#ffe585"/>'+
  '<path d="M50 35 55 45 66 49 55 53 50 64 45 53 34 49 45 45Z" fill="#fffde3" stroke="#ffb43f"/><path d="M49 24Q57 5 84 18Q76 32 49 24Z" fill="#82ba67"/>',
  '<path d="M50 5Q57 42 91 49Q57 56 50 94Q43 57 8 49Q43 42 50 5Z" fill="#ffd778" stroke="#af662e"/><path d="M50 25 56 43 74 49 56 55 50 73 44 55 26 49 44 43Z" stroke="none" fill="#fffce0"/><path d="M76 9 79 17 87 20 79 23 76 31 73 23 65 20 73 17Z" fill="#fffad1" stroke="none"/>',
];
export function charmSVG(kind){
  return '<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" stroke="#703d32" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.1">'+(art[kind]||art[3])+'</svg>';
}

export function plate(n){
  const food=[
    '<path d="M15 48Q35 13 91 39Q57 71 15 48" fill="#83a351"/>'+
    [0,1,2].map(i=>'<g transform="translate('+(21+i*19)+','+(32-i%2*9)+') rotate(-16)"><rect width="23" height="26" rx="7" fill="#fff2d0"/><path d="M0 11Q12 20 23 11V19Q11 27 0 19Z" fill="#ff6571" stroke="none"/><ellipse cx="11" cy="4" rx="11" ry="7" fill="#ffadb1"/><path d="M4 4Q11 -1 17 5Q11 10 8 4" fill="#81af3b"/></g>').join(''),
    '<path d="M18 46C12 66 81 66 86 42L67 28Z" fill="#d76b28"/><path d="M12 41L19 52 29 48 43 54 58 49 72 52 89 42 82 33Z" fill="#91ba46"/><path d="M15 38C14 24 34 15 53 15S88 27 85 38Q52 54 15 38Z" fill="#ffbc46"/><path d="M26 27Q38 27 38 36M42 20Q53 25 54 35M57 20Q69 24 69 32" fill="none" stroke="#fff2bd" stroke-width="4"/>',
    '<path d="M14 34L81 28 88 42 80 53 16 61Z" fill="#cb5c29"/><path d="M15 35L77 28 86 39 77 46 16 53Z" fill="#ffaf2c"/><path d="M15 35L68 14Q83 17 86 35L15 42Z" fill="#ffde87"/><path d="M67 13Q87 19 87 36" fill="none" stroke="#db8028" stroke-width="7"/><path d="M40 26C45 15 55 19 55 10Q76 23 61 28Q49 31 40 26Z" fill="#fffce8"/>'
  ];
  return '<svg viewBox="0 0 100 77" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round" stroke="#72391d" stroke-width="2.3"><ellipse cx="50" cy="53" rx="47" ry="19" fill="#b4d3cb"/><ellipse cx="50" cy="48" rx="47" ry="19" fill="#fffceb"/><ellipse cx="50" cy="48" rx="37" ry="14" fill="#e9e2c8" stroke="#b2c8bd"/>'+food[n]+'</svg>';
}
