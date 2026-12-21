// Vector scenery. All dimensions are in the same 400-unit plane as the pet.
// The lower current and the upper crescent move independently around the rig.
// Every colour is a CSS variable (tide.css) so the frame can re-tune itself for
// the surface behind it: the default set is tuned for dark desktops, the
// `.moon-surface-light` set for pale ones. The var() fallback keeps the markup
// usable on its own.
const sparkle = 'M0-16C1-3 2-2 10 0C2 2 1 3 0 16C-1 3-2 2-10 0C-2-2-1-3 0-16Z';
const v = (name, fallback) => 'var(' + name + ',' + fallback + ')';
const stop = (name, fallback, offset, opacity) =>
  '<stop' + (offset ? ' offset="' + offset + '"' : '') + (opacity ? ' stop-opacity="' + opacity + '"' : '') +
  ' style="stop-color:' + v(name, fallback) + '"/>';
const dustGold = v('--moon-dust-gold', '#ffecbd');
const dustLight = v('--moon-dust-light', '#d9ffff');
function star(x,y,r,fill=dustGold) {
  return '<path d="'+sparkle+'" style="fill:'+fill+'" transform="translate('+x+' '+y+') scale('+r+')"/>';
}
function silk(id, a, b, n, alpha, color) {
  // Interpolated Bézier tangents meet at the turning point of each fold.
  const at = t => a.map((v,i)=> (v + t*(b[i]-v)).toFixed(1));
  const curve = t => { const [x,y,...c]=at(t); return 'M'+x+' '+y+'C'+c.join(' '); };
  const returning=[];
  for(let i=b.length-4;i>=0;i-=2)returning.push(b[i],b[i+1]);
  const area=curve(0)+'L'+b.slice(-2).join(' ')+'C'+returning.join(' ')+'Z';
  const strokes = Array.from({length:n+1},(_,i)=>{
    const u = i/n;
    return '<path opacity="'+(i===0 || i===n ? .93 : .16+.35*Math.pow(Math.cos(u*3.14),2)).toFixed(2)+'" d="'+curve(u*u*.48+u*.52)+'" stroke-width="'+(i===0?1.45:i===n?.95:.57)+'"/>';
  });
  return '<path opacity="'+alpha+'" fill="url(#'+id+')" d="'+area+'"/><g stroke="url(#'+color+')" fill="none">'+strokes.join('')+'</g>';
}
function pigments() {
  return '<defs>'+
    '<linearGradient id="pearl" x1="0" y1="1" x2=".35" y2="0">'+stop('--moon-pearl-a','#5ec1e8')+stop('--moon-pearl-b','#fff6ce','.33')+stop('--moon-pearl-c','#fffce3','.57')+
    '<stop offset="1" style="stop-color:'+v('--moon-pearl-d','#ffc989')+';stop-opacity:'+v('--moon-pearl-d-o','.25')+'"/></linearGradient>'+
    '<linearGradient id="lagoon" x2=".32" y2="1">'+stop('--moon-lagoon-a','#b7fffe')+stop('--moon-lagoon-b','#61ebf0','.34')+stop('--moon-lagoon-c','#509feb','.7')+stop('--moon-lagoon-d','#9c9ffd','1','.24')+'</linearGradient>'+
    '<linearGradient id="sea" x1="0" x2="1" y1=".63" y2=".37">'+stop('--moon-sea-a','#5291eb','','0')+stop('--moon-sea-b','#69c4ff','.33','.48')+stop('--moon-sea-c','#81f7ff','.58')+stop('--moon-sea-d','#eefeff','.76')+stop('--moon-sea-e','#70e1ff','.88')+stop('--moon-sea-f','#9dcbff','1','.08')+'</linearGradient>'+
    '<linearGradient id="burnish">'+stop('--moon-burnish-a','#efd28f','','0')+stop('--moon-burnish-b','#edb876','.34')+stop('--moon-burnish-c','#fffad2','.68')+stop('--moon-burnish-d','#f3d193','.88')+stop('--moon-burnish-e','#edc489','1','.1')+'</linearGradient>'+
    '<radialGradient id="shine">'+stop('--moon-shine-a','#ffe7aa','','.54')+stop('--moon-shine-b','#ffefbe','.27','.17')+stop('--moon-shine-c','#ffd177','1','0')+'</radialGradient>'+
    '<radialGradient id="azure">'+stop('--moon-azure-a','#b9ffff')+stop('--moon-azure-b','#60e6ff','.19','.62')+stop('--moon-azure-c','#49bbff','.55','.22')+stop('--moon-azure-d','#40afff','1','0')+'</radialGradient>'+
  '</defs>';
}
function glitter(count,compact) {
  let seed=34;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  let dust='';
  for(let i=0;i<count;i++){
    const theta = rand()*6.28, r = 178+rand()* (compact ? 54 : 142);
    const x = (r*Math.cos(theta)).toFixed(1), y = (r*Math.sin(theta)*.87).toFixed(1);
    const color = i%3===0?dustGold:dustLight;
    dust += i%9===0?star(x,y,(.15+rand()*.27).toFixed(2),color):
      '<circle cx="'+x+'" cy="'+y+'" r="'+(.46+1.35*rand()).toFixed(1)+'" opacity="'+(.3+rand()*.64).toFixed(2)+'" style="fill:'+color+'"/>';
  }
  return dust;
}
function moon(mini) {
  const crescent = 'M16 -219C-138 -231 -242 -98 -211 48S-16 267 114 179C-18 254 -176 182 -198 43S-129 -210 16 -219Z';
  const current = 'M-225 64C-155 242 76 307 227 8C248-34 249-89 219-136C325 19 58 321-97 206Q-186 157-225 64';
  const keyline = d => '<path class="keyline" d="'+d+'" fill="none" style="stroke:'+v('--moon-key','#0c1f3d')+';stroke-width:5;stroke-linejoin:round;opacity:'+v('--moon-key-o','.42')+'"/>';
  const bowl = keyline(crescent)+'<path d="'+crescent+'" fill="url(#pearl)"/>'+
    '<path d="M-64-216C-250-165-297 107-94 200M-9-223C75-225 169-176 202-92M133 173Q201 123 214 33" stroke="url(#pearl)" stroke-width="1.2" fill="none"/>'+
    '<path d="M-143-148C-245-47-202 147-51 190M41-213C178-186 254-31 180 101" style="stroke:'+v('--moon-arc','#fffbd8')+'" opacity=".62" fill="none" stroke-dasharray="30 6 1 3 1 8 79 27"/>'+
    keyline(current)+'<path d="'+current+'" fill="url(#lagoon)" opacity=".82"/>'+
    '<g fill="none" stroke="url(#sea)"><path d="M-206 91C-101 294 156 249 229 30Q262-69 192-157M-182 130C-30 307 282 165 237-77M62 191Q245 143 234-72"/>'+
    '<path d="M-120 163C42 285 271 81 224-103" stroke-width="3" stroke-dasharray=".55 6"/></g>'+
    '<circle cx="-202" cy="-57" r="74" fill="url(#shine)"/><circle cx="215" cy="83" r="54" fill="url(#azure)"/>'+
    star(-207,-56,1.6)+star(-220,-36,.52)+star(200,79,1.2,dustLight)+star(213,97,.56)+star(96,-201,.78)+star(73,-207,.35,dustLight);
  return '<svg class="tidalMoon" viewBox="-254 -254 508 508" aria-hidden="true">'+pigments()+
    '<g class="sickle">'+bowl+'</g><g class="seaDust">'+glitter(mini?20:77,mini)+'</g></svg>';
}
function crest() {
  const s1=silk('lagoon',[-1000,262,-642,27,-485,292,-220,102,-2,-54,207,310,541,-213],
    [-1000,167,-619,439,-368,128,-220,102,55,54,291,290,541,54],22,.26,'sea');
  const s2=silk('sea',[-712,166,-384,31,-244,402,103,170,245,75,218,-26,609,-174],
    [-712,259,-344,-4,-185,315,103,170,329,56,366,-174,609,-280],24,.28,'sea');
  const s3=silk('burnish',[-875,352,-539,49,-342,143,-83,194,268,263,206,-109,572,-46],
    [-875,385,-513,83,-338,164,-83,194,174,224,267,-94,572,-70],5,.18,'burnish');
  return '<svg class="undertow" viewBox="-510 -265 1020 530" aria-hidden="true" fill="none"><g class="fold">'+s1+'</g><g class="spindrift">'+s2+s3+'</g>'+
    '<g class="seaDust">'+star(-282,140,.91)+star(-319,144,.42,dustLight)+star(299,-48,1.13)+star(295,-66,.4,dustLight)+star(-354,171,.45,dustLight)+'</g></svg>';
}
function wing() {
  return '<path fill="url(#lagoon)" d="M0 0C-6-32-32-33-52-47Q-52-5-24-4Q-49 2-29 21L-33 32Q-12 23-9 8L0 4Z"/>'+
    '<path fill="none" style="stroke:'+v('--moon-wing-line','#ccffff')+'" stroke-width=".95" d="M-52-47Q-50-8-23-5L0 1Q-18-14-52-47ZM-29 21Q-24 7 0 2Q-34 3-29 21ZM-42-22Q-35-17-27-20M-17 8L-25 22"/>'+
    '<path style="fill:'+v('--moon-wing-hi','#e7ffff')+'" d="M-47-40L-28-25L-39-29ZM-37-14L-20-7L-28-8ZM-9 7L-14 15L-28 24Z"/>';
}
function butterfly(k) {
  return '<div class="morpho flight'+k+'" aria-hidden="true"><svg viewBox="-56 -49 112 87"><g class="wingL">'+wing()+'</g><g class="wingR">'+wing()+
    '</g><path style="fill:'+v('--moon-wing-body','#fff9ce')+'" d="M-2-4Q0-12 2-4L0 15Z"/><path fill="none" style="stroke:'+v('--moon-wing-ant','#fdf5ce')+'" d="M0-4Q2-14 8-18M0-4Q-2-14-8-18"/></svg></div>';
}
export function tableau(stage, {compact=false,sea=true}={}) {
  const frame=document.createElement('div');
  frame.className='moonFrame'+(compact?' miniature':'');
  frame.setAttribute('aria-hidden','true');
  frame.innerHTML='<div class="parallax">'+moon(compact)+(sea?crest():'')+
    '<div class="littoral"><i></i><i></i><i></i></div>'+butterfly(1)+(compact?'':butterfly(2)+butterfly(3))+'</div>';
  stage.prepend(frame);
  // The frame cannot sample the desktop behind it, so it follows the one signal
  // that correlates with it: the OS light/dark setting. `data-surface` on the
  // host overrides it for a manual switch.
  const light=matchMedia('(prefers-color-scheme: light)');
  const applySurface=()=>stage.classList.toggle('moon-surface-light',(stage.dataset.surface||(light.matches?'light':'dark'))==='light');
  applySurface();
  light.addEventListener('change',applySurface);
  const layer=frame.firstChild;
  const reduce=matchMedia('(prefers-reduced-motion:reduce)');
  let x=0,y=0;
  function drift(dx,dy) {
    if (reduce.matches || x===dx && y===dy) return;
    x=dx; y=dy;
    layer.style.transform='translate3d('+x+'px,'+y+'px,0)';
  }
  function pulse(kind) {
    if (reduce.matches || !frame.getClientRects().length) return;
    const m=frame.querySelector('.tidalMoon');
    m.getAnimations().forEach(a=>a.cancel());
    const twist=kind==='cuddle'?-7:kind==='starry'?12:5;
    m.animate([{transform:'scale(1) rotate(0)'},{transform:'scale(1.066) rotate('+twist+'deg)',offset:.32},{transform:'scale(1) rotate(0)'}],{duration:960,easing:'cubic-bezier(.2,.8,.19,1)'});
    if(kind==='starry'||kind==='cuddle'){
      frame.querySelectorAll('.morpho').forEach((b,i)=>{
        b.getAnimations().filter(a=>a.id==='flutter').forEach(a=>a.cancel());
        const flight=b.animate([{translate:'0 0'},{translate:(i%2?44:-42)+'px -40px',offset:.39},{translate:'0 0'}],{duration:1580,delay:i*55,easing:'ease-in-out'});
        flight.id='flutter';
      });
    }
  }
  return {frame,pulse,drift};
}

// A single expanding contact ring plus point of light, even during rapid taps.
export function contact(stage,clientX,clientY) {
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const box=stage.getBoundingClientRect();
  if(!box.width)return;
  stage.querySelector('.touchEcho')?.remove();
  const dot=document.createElement('i');
  dot.className='touchEcho';
  dot.setAttribute('aria-hidden','true');
  dot.style.left=clientX-box.left+'px';
  dot.style.top=clientY-box.top+'px';
  stage.append(dot);
  dot.animate([{opacity:.8,transform:'scale(.32)'},{opacity:.64,offset:.31},{opacity:0,transform:'scale(1.28)'}],{duration:580,easing:'cubic-bezier(.23,1,.32,1)'}).onfinish=()=>dot.remove();
}
