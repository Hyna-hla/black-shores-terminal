'use strict';

export const plantArt=[
  `<path d="M0 29Q-2 18 5 16" fill="none" stroke="#ffedb6" stroke-width="3"/>
   <path fill="#fff3dd" d="M-21 -4Q-27 16 0 24Q28 15 21 -5Z"/>
   <path fill="#e63756" d="M-21 -1C-17 -24 18 -21 22 -3Q23 8 13 12L9 10Q-7 18 -20 8Z"/>
   <ellipse cx="-11" cy="-5" rx="6" ry="3.5" fill="#ff97a5" transform="rotate(-37 -11 -5)"/>
   <path fill="#63ad39" d="M0 -13Q-27 -10 -24 -30Q-13 -33 -5 -22Q-12 -45 3 -41Q13 -39 7 -25Q20 -37 27 -29Q25 -13 0 -13"/>
   <path d="M-17 -25L0 -12L1 -34M0 -12L18 -26" fill="none" stroke="#227446" stroke-width="2"/>`,
  [-1,0,1].map(i=>`<g transform="rotate(${i*24} 0 29)">
    <path d="M0 31V-32" stroke="#ffc93a" stroke-width="3"/>
    <path d="M0 24Q-19 19 -16 4Q-5 6 0 24M0 26Q18 20 13 7Q3 10 0 26" fill="#a7bf33"/>
    ${Array.from({length:4},(_,j)=>`<g transform="translate(0 ${8-9*j})">
    <path d="M0 0Q-12 -3 -9 -15Q2 -10 0 0" fill="#ef8b19"/>
    <path d="M0 0Q12 -3 9 -15Q-2 -10 0 0" fill="#ffda36"/></g>`).join('')}
    <path d="M0 -26Q-8 -35 0 -43Q8 -35 0 -26" fill="#ffeb69"/></g>`).join(''),
  `<path d="M0 -15Q18 -39 33 -25Q23 -9 0 -15" fill="#77ae32"/>
   <path d="M4 -12Q-8 -28 8 -31" stroke="#446126" stroke-width="6" fill="none"/>
   <ellipse cx="0" cy="4" rx="33" ry="21" fill="#d96015"/>
   <ellipse cx="-1" cy="5" rx="24" ry="23" fill="#ff8919"/>
   <ellipse cx="-1" cy="5" rx="12" ry="23" fill="#ffb52e"/>
   <path d="M-17 -9q-6 6 -5 12m15 -12q-4 8 -2 17" stroke="#ffe787" stroke-width="3" fill="none"/>`
];
