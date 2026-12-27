// Windows are narrowly bounded in the final 1024px registration. Only open
// pockets of the original grey key enclosed by curls or loops. In particular
// there is NO global grey removal on silver hair, metal or painted shadows.
// Empty window lists mark a contour-only pass. Flat also needs the same cuts.
export const windowsByLayer = {
  cartethyia: { back:[], hair:[] },
  denia:      { back:[] },
  aemeath:    { backExtra:[], back:[], hair:[], ahoge:[] },
  lily:       { back:[], hair:[], frontExtra:[] },
  lucielle:   { hair:[], frontExtra:[] },
  morpheus:   { hair:[], back:[] },
  qingxiao:   { back:[] },
  sigrika:    { backExtra:[], back:[], hair:[], frontExtra:[], ahoge:[] },
  feiying:    { backExtra:[], hair:[] },
  'rover-female': { hair:[] },
  'silver-wolf':  { hair:[] },
  aya:       { ahoge:[[687,135,792,265]], hair:[[675,792,699,830]], frontExtra:[] },
  chisa:     { hair:[], frontExtra:[] },
  shu:       { back:[], hair:[], frontExtra:[] },
  anna:      { back:[[102,624,163,726],[856,625,921,726]], hair:[[155,390,193,469]], backExtra:[] },
  phoebe:    { hair:[[155,396,191,487],[101,626,165,722],[859,625,921,723]], frontExtra:[] },
  hsin: {
    back:[[212,520,281,568],[751,520,848,568],[211,617,251,693],[775,615,815,690],[196,720,231,754],[797,720,831,752],[830,375,855,411]],
    hair:[[235,522,280,568],[750,537,780,570],[219,602,266,688],[763,602,810,690],[336,783,367,854],[659,776,693,852]],
  },
  hiyuki:    { back:[[618,85,676,108],[521,107,567,147],[816,357,883,553],[805,554,865,630]], hair:[[137,478,183,620],[182,764,229,886]] },
  lynae:     { back:[[782,226,877,327],[906,230,939,276]], hair:[[778,749,851,856]], backExtra:[] },
  jinhsi:    { back:[[182,571,261,778],[758,574,847,778],[85,720,137,805],[889,720,939,805],[235,796,276,827],[749,794,790,829]], hair:[[218,602,242,659]], frontExtra:[] },
  camellya:  { back:[[283,265,319,321],[685,265,730,321]], hair:[] },
  carlotta:  { hair:[[99,642,177,753],[848,640,928,753]], backExtra:[], frontExtra:[], ahoge:[] },
  lupa:      { back:[[214,459,244,509],[167,620,226,703],[800,619,859,703]] },
  galbrena:  { back:[[504,109,568,146]] },
  suoming:   { back:[] },
  suisui:    { hair:[] },
  furina:    { hair:[], frontExtra:[] },
  cinderella:{ hair:[], backExtra:[], back:[] },
  sakiko:    { back:[], hair:[], frontExtra:[], backExtra:[] },
  iuno:      { back:[], hair:[] },
  mutsumi:   { back:[], hair:[] },
  'rover-male': { hair:[] },
};

// Passed into the pack builder as a self-contained function in its canvas
// context. Touch neither the measurement canvases nor the source files.
export function finishPlate(id, windows, options, finishFace) {
  const plates = {};
  // The no-GL fallback must see the same openings through overlapping locks.
  // Recompose with the normal draw order, including the through-fringe eye.
  return (ctx, role, eyes) => {
    if (role !== 'flat') {
      if (windows[role]) retouch(ctx,role);
      if (role === 'face' && finishFace) finishFace(ctx, eyes);
      plates[role] = ctx.canvas;
      return;
    }
    if (!plates.eyes) throw Error(id + ': finish requires a painted eye plate');
    const draw = name => { if (plates[name]) ctx.drawImage(plates[name],0,0); };
    ctx.clearRect(0,0,1024,1024);
    for (const key of ['backExtra','back','face','eyes']) draw(key);
    if (options.ahogeBehindHair) draw('ahoge');
    draw('hair');
    if (options.throughHair > 0) {
      ctx.globalAlpha = options.throughHair;
      draw('eyes');
      ctx.globalAlpha = 1;
    }
    draw('frontExtra');
    if (!options.ahogeBehindHair) draw('ahoge');
  };
  function retouch(ctx, role) {
    if (ctx.canvas.width !== 1024 || ctx.canvas.height !== 1024) throw Error(id + ': unexpected plate size');
    for (const [left, top, right, bottom] of windows[role]) {
      const w = right-left, h = bottom-top;
      const pixels = ctx.getImageData(left,top,w,h), d = pixels.data;
      const key = new Uint8Array(w*h);
      // A strict opaque core first. Then feather the transition, preserving
      // pigment in the dark ink contour rather than leaving a grey fringe.
      for (let i=0; i<key.length; ++i) {
        const j=i*4, r=d[j], g=d[j+1], b=d[j+2];
        const spread=Math.max(r,g,b)-Math.min(r,g,b);
        if (d[j+3]>120 && Math.abs((r+g+b)/3-136)<11 && spread<9) key[i]=1;
      }
      const clamp = v => Math.min(1, Math.max(0,v));
      for (let y=1; y<h-1; y++) for (let x=1; x<w-1; x++) {
        const i=y*w+x, j=4*i;
        const sides=key[i-1]+key[i+1]+key[i-w]+key[i+w];
        if (key[i] && sides>=1) { d[j+3]=sides===1 ? 65 : sides===2 ? 19 : 0; continue; }
        if (!sides || !d[j+3]) continue;
        const r=d[j],g=d[j+1],b=d[j+2];
        const dist=Math.max(Math.abs((r+g+b)/3-136),1.55*(Math.max(r,g,b)-Math.min(r,g,b)));
        d[j+3]*=clamp((dist-8)/25 + (2-sides)*0.09);
      }
      ctx.putImageData(pixels,left,top);
    }

    ctx.save();
    ctx.lineCap='round';
    ctx.lineJoin='round';
    const paint=(d,fill,stroke,width=1.8)=>{
      const p=new Path2D(d);
      if(fill){ctx.fillStyle=fill;ctx.fill(p);}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke(p);}
    };
    const cut=d=>{
      ctx.save();ctx.globalCompositeOperation='destination-out';
      paint(d,'black');ctx.restore();
    };
    const mirror=(axis,draw)=>{
      draw();
      ctx.save();ctx.translate(axis,0);ctx.scale(-1,1);draw();ctx.restore();
    };
    if (id==='carlotta' && role==='backExtra') {
      // The bows hid behind the side curls in the front view. Losing the
      // knot left both tails suspended when the front hair swung clear.
      cut('M180 404L196 382H238V464H189V421Z M764 377L823 358L829 412L852 430V439L831 443L822 481L773 493Z');
      mirror(1022,()=>{
        ctx.save();
        ctx.globalCompositeOperation='destination-over';
        const satin=ctx.createLinearGradient(159,406,231,418);
        satin.addColorStop(0,'#e75171');satin.addColorStop(.39,'#9d123f');satin.addColorStop(1,'#741334');
        paint('M155 309Q192 269 239 225Q209 273 203 373L214 404Q196 460 172 535L162 432Q187 400 165 358Z',satin,'#61112e',2.4);
        paint('M193 329Q222 287 264 226L271 302Q246 357 207 416L189 483Z','#292734','#1b1925',2);
        ctx.restore();
        paint('M174 392Q190 386 207 384L203 412Q193 417 174 418Q170 407 174 392Z','#b71c4c','#751339',2.2);
        paint('M175 394Q184 392 191 393L187 408L174 413Z','#e7476c');
        paint('M181 396Q176 410 176 412L174 396Z','#ff9eaf');
        paint('M177 419Q181 428 167 450L183 434L195 416Z','#851039');
        paint('M199 334Q208 301 221 276L205 358L204 385L195 386Z','#842041');
        paint('M192 418Q186 467 175 515L193 451L205 412Z','#781332');
        paint('M195 326Q194 355 186 386L196 384Q201 350 201 323Z','#91163b');
        paint('M196 416Q187 444 171 497Q181 442 181 432Z','#a51e46');
        paint('M197 313Q182 362 187 384Q192 341 197 313','#ed4767');
      });
      paint('M842 422L866 446Q851 439 849 448Z','#bd2a54');
      paint('M841 418L871 447',null,'#661331',2.3);
      paint('M815 418Q821 454 830 472L835 451L826 424Z','#891539');
      paint('M814 417Q819 440 829 471',null,'#671536',1.9);
    }
    if (id==='carlotta' && role==='ahoge') {
      // Both white antennae must overlap the top of the hairband even
      // when the spring is fully bent. Don't move the little triangle
      // of scalp that was part of the original cutout.
      cut('M464 94H495L497 83H513V155H466Z');
      const silver=ctx.createLinearGradient(0,61,0,123);
      silver.addColorStop(0,'#fdfdff');silver.addColorStop(.66,'#e5e8f2');silver.addColorStop(1,'#969cb7');
      ctx.globalCompositeOperation='destination-over';
      paint('M468 57Q500 83 509 140L498 140Q491 104 457 75Z M537 54Q511 90 508 140H520Q528 103 553 72Z',silver,'#60647e',2.1);
      ctx.globalCompositeOperation='source-over';
      paint('M480 85Q497 105 502 136 M531 83Q520 100 514 135',null,silver,6);
    }
    if (id==='carlotta' && role==='frontExtra') {
      cut('M434 62H573L550 112L519 134L511 133L503 133L489 131L455 111Z');
      paint('M478 92Q495 115 499 134H509Q506 114 494 92Z M512 92Q508 113 508 134L517 134Q520 111 534 92Z','#c4c9db');
      paint('M478 92Q495 114 499 134 M494 92Q504 114 509 134 M512 92Q508 115 508 134 M534 92Q520 109 517 134',null,'#52566d',1.8);
    }
    if (id==='morpheus' && role==='back') {
      // Continue the shaded inner curl under the right temple and fade
      // it into the next turn. The tip still moves with the lower hair.
      const inner=ctx.createLinearGradient(650,625,725,646);
      inner.addColorStop(0,'#765344');inner.addColorStop(.6,'#b59c85');inner.addColorStop(1,'#d8c6af');
      ctx.globalCompositeOperation='destination-over';
      paint('M659 542Q650 629 628 687Q671 676 706 720L716 517Z',inner,'#865e53',2);
      paint('M651 591Q647 643 636 679Q672 613 689 589Z','#866353');
      const left=ctx.createLinearGradient(315,619,385,612);
      left.addColorStop(0,'#dbc8af');left.addColorStop(.42,'#ab9080');left.addColorStop(1,'#876556');
      paint('M289 510Q313 549 297 668Q318 658 347 662L383 551Z',left,'#805948',2);
    }
    if (id==='hiyuki') {
      // Continuity at subpixel scale: reinforce only the fine taper at
      // the end of each flyaway, leaving the air between locks intact.
      if(role==='back') {
        paint('M850 697Q866 704 880 694Q871 704 850 704Z','#b9b8c8');
        paint('M848 704Q868 706 880 694Q870 707 848 706Z','#605c73');
      }
      if(role==='hair') {
        paint('M282 889Q298 901 315 902Q295 904 282 892Z','#cfcedc');
        paint('M282 928Q299 939 314 934Q303 940 285 937Z','#acacc3');
      }
    }
    if (id==='aya' && role==='frontExtra') {
      // Level the two square joins in the hairband. Keep both clips and
      // follow the continuous ridge beneath the free planetary curl.
      cut('M380 228H621V326H380Z M621 412L672 424Q660 436 635 450Z');
      const pearl=ctx.createRadialGradient(507,560,280,507,560,316);
      pearl.addColorStop(0,'#b2b7d1');pearl.addColorStop(.32,'#f0eff7');pearl.addColorStop(.50,'#ffffff');pearl.addColorStop(1,'#f9f8fd');
      const top='M379 274C455 235 546 235 622 269';
      const bottom='C553 269 455 270 379 307';
      paint(top+'L622 301'+bottom+'Z',pearl);
      paint(top+' M622 301'+bottom,null,'#626e93',2.35);
    }
    if (id==='chisa' && role==='frontExtra') {
      // A single black hair stroke was accidentally clipped to the knot.
      cut('M160 244H275V380H231Q214 354 186 370Z');
    }
    if (id==='chisa' && role==='hair') {
      // The thin peach strips beneath the blunt ends came from the old
      // forehead. Preserve every dark strand and the two painted brows.
      const part=ctx.getImageData(297,406,424,89),d=part.data;
      for(let i=0; i<d.length; i+=4) {
        if(d[i]>110 && d[i]>d[i+2]+5) d[i+3]*=Math.max(0,1-(d[i]-110)/65);
      }
      ctx.putImageData(part,297,406);
    }
    if (id==='shu' && (role==='hair'||role==='back')) {
      // Complete the crown under both horn roots rather than cutting out
      // two wedges. The original blue tips remain on their own plate.
      ctx.globalCompositeOperation='destination-over';
      mirror(1012,()=>{
        const root=ctx.createLinearGradient(269,229,321,281);
        root.addColorStop(0,'#d4bdaa');root.addColorStop(.5,'#efdfd0');root.addColorStop(1,'#ba9c85');
        paint('M244 334Q288 247 368 212L351 302L287 339Z',root,'#876452',2.05);
        paint('M260 331Q300 264 354 233Q323 262 294 313Z','#fdf2dc');
      });
    }
    if (id==='shu' && role==='frontExtra') {
      cut('M297 269Q336 235 373 221L378 288L282 331L265 297Z M655 215Q704 243 739 295L705 323L640 294Z');
    }
    if (id==='anna' && role==='backExtra') {
      ctx.globalCompositeOperation='destination-over';
      const velvet=ctx.createLinearGradient(0,318,0,486);
      velvet.addColorStop(0,'#3d0c14');velvet.addColorStop(1,'#781524');
      paint('M67 292Q117 442 297 443L257 349L180 274Z M774 359L936 379Q951 433 809 498L729 391Z',velvet,'#2e1418',2.2);
    }
    if (id==='lily' && role==='back') {
      // Continue the return of the veil *behind* the outward flick.
      // A tip on the lace would move at 65% of the real lock's swing.
      mirror(1012,()=>{
        const shade=ctx.createLinearGradient(95,606,181,632);
        shade.addColorStop(0,'#42384f');shade.addColorStop(.66,'#201a2c');shade.addColorStop(1,'#584362');
        paint('M139 472Q85 589 65 652L153 678Q196 616 191 488Z',shade);
        paint('M82 615Q118 641 160 608 M78 637Q113 657 152 635',null,'#1b1626',3);
        paint('M95 625Q110 634 137 629Q119 642 95 625','#504562');
      });
    }
    if (id==='lily' && role==='frontExtra') {
      cut('M43 619Q136 598 171 519L198 523L200 674L163 656L165 640Q116 647 43 630Z M801 471Q879 593 977 619V639L850 642L850 658L807 665Z');
      cut('M60 601L82 608L77 634L52 631Z M946 602L926 612L932 635L966 632Z');
    }
    if (id==='lily' && role==='hair') {
      // Give the pink tips to just one spring. Carry the dark underside
      // under the long lock so neither the veil nor daylight shows through.
      mirror(1012,()=>{
        cut('M46 575Q125 645 204 590L195 648H45Z');
        cut('M30 470H167Q183 569 68 619H30Z');
        const silk=ctx.createLinearGradient(95,612,201,610);
        silk.addColorStop(0,'#ffd0e4');silk.addColorStop(.67,'#efabc9');silk.addColorStop(1,'#c682ab');
        paint('M193 578Q175 625 121 641Q166 645 195 622L192 628Q198 625 201 603L198 584Z',silk);
        paint('M121 641Q168 645 196 621',null,'#bf7fa8',1.4);
        const end=ctx.createLinearGradient(0,560,0,629);
        end.addColorStop(0,'#f9b6d500');end.addColorStop(.61,'#f8b8d8');end.addColorStop(1,'#efabcd');
        paint('M195 541Q158 592 66 619Q142 651 197 592Z',end);
        paint('M66 619Q139 649 186 602Q137 645 66 619 M117 610Q162 594 185 565Q155 608 117 610','#ffdfeb');
        paint('M67 619Q134 649 183 605',null,'#b27299',1.5);
        ctx.save();
        ctx.globalCompositeOperation='destination-over';
        paint('M175 477Q168 561 115 595L178 577L198 491Z','#baa0d8');
        paint('M72 618Q146 583 187 534L226 567L225 611L204 626L180 628L120 617Z','#f6b2d2');
        ctx.restore();
        cut('M37 508H169C166 556 136 599 66 619H37Z');
      });
      // The thin outline alongside the crossing fringe lacked its fill.
      ctx.globalCompositeOperation='destination-over';
      paint('M580 432Q586 481 558 535Q594 504 608 442Z','#efadd1');
    }
    if (id==='lucielle' && role==='hair') {
      // The registration cut passed vertically through both temple locks.
      // Extend them with their original texture up to the silver hoops,
      // leaving the buns, metal and black streamers in the rear pass.
      ctx.save();
      ctx.clip(new Path2D('M296 246Q235 306 226 420Q192 520 231 593L275 649L293 624L292 247Z M720 246Q788 313 795 420Q830 519 788 593L748 649L728 624L723 247Z'));
      ctx.globalCompositeOperation='destination-over';
      ctx.drawImage(plates.back,0,0);
      ctx.restore();
      cut('M741 291L769 294V281L731 254Z');
    }
    if (id==='lucielle' && role==='frontExtra') {
      cut('M202 255Q240 275 247 292L239 311L240 336H202Z M406 195L393 157L474 135V225Z M606 198L620 157L526 149V230Z');
      ctx.globalCompositeOperation='destination-over';
      paint('M336 168L402 194Q369 203 328 243L304 251L266 209Z M686 166L615 194Q649 206 684 243L718 251L748 178Z','#efd1a6');
      paint('M327 214L321 248L281 312L270 315L265 229Z M698 215L711 253L741 301L761 310L755 225Z','#fff1e2');
    }
    if (id==='morpheus' && role==='hair') {
      // Free the two wedges between the bangs. Keep their warm penumbra
      // against the edge of the hair, rather than moving skin over an eye.
      cut('M383 457Q415 421 435 390Q428 469 462 522L410 529L381 490Z M604 415Q620 451 652 478Q651 507 634 524L594 515Z M659 476Q678 495 694 502L678 519L657 507Z');
      paint('M383 460Q417 421 435 390Q429 456 462 523Q424 464 433 400Q418 428 383 460 M604 415Q625 452 652 478Q639 475 604 415','#b67c69');
      cut('M203 225L347 221Q280 281 260 391Q244 454 276 503L210 551Z M216 438L277 509L275 514L226 478Z M612 451L655 478Q656 521 635 535H598Z');
      cut('M656 488L685 499L696 509L675 532H649Z');
      paint('M652 469Q653 507 644 530Q657 516 662 478Z','#d8c2a5');
      paint('M652 472Q653 507 644 530Q657 516 662 479 M659 476Q675 493 700 506',null,'#896858',1.5);
      paint('M364 460Q367 498 384 526 M334 510Q351 496 364 473',null,'#986f62',1.6);
      ctx.globalCompositeOperation='destination-over';
      paint('M653 456Q675 498 706 515L717 453Z','#d8c2a5');
      const lock=ctx.createLinearGradient(242,407,302,407);
      lock.addColorStop(0,'#98775e');lock.addColorStop(.5,'#cdb9a3');lock.addColorStop(1,'#e1d1bc');
      paint('M352 248C265 306 235 419 251 542L309 493L324 291Z',lock,'#896f5b',1.7);
    }
    if (id==='sigrika' && role==='frontExtra') {
      // The moving curl straddles a band of cloth. Its two orange
      // outlines used to be trapped on the rigid front of the band.
      cut('M422 104L428 173L463 205L502 220L579 209L561 175L575 90Z');
    }
    if (id==='sigrika' && role==='back') {
      // A continuous overlapping bridge, behind the tuft even at full
      // recoil. The side panels and the braid clasps stay in front.
      const silk=ctx.createLinearGradient(510,136,504,200);
      silk.addColorStop(0,'#faf9fd');silk.addColorStop(.47,'#f5f2fa');silk.addColorStop(1,'#d9d5e2');
      paint('M410 149Q482 130 589 145L600 224L401 216Z',silk);
      paint('M410 149Q482 130 589 145',null,'#4e4657',3);
      paint('M423 148Q483 150 576 182Q523 143 485 139Z','#e2dee8');
      paint('M412 190Q484 165 538 174L487 181Q548 175 584 191Q505 177 412 200Z','#fff');
      paint('M397 214Q458 194 490 213L583 212L571 235H411Z','#f09d51');
    }
    if (id==='sigrika' && role==='ahoge') {
      cut('M410 123L436 125Q426 159 476 202L462 230H400Z M482 146Q497 119 525 124Q545 127 548 144L537 181L492 182Z M509 166L591 125V236H511Z');
      const amber=ctx.createLinearGradient(437,155,503,144);
      amber.addColorStop(0,'#ffcc85');amber.addColorStop(.49,'#ffa54c');amber.addColorStop(1,'#cb5b20');
      ctx.save();ctx.globalCompositeOperation='destination-over';
      paint('M436 119Q419 161 496 222L511 215Q458 159 491 131Z',amber);
      ctx.restore();
      paint('M438 121Q417 158 487 210 M484 143Q472 171 500 205',null,'#9d481c',2.5);
      paint('M544 113Q553 144 535 166Q566 155 564 122Z','#d46624');
      paint('M564 121Q567 149 535 166Q549 149 545 131',null,'#85350f',2.4);
      paint('M536 164Q552 152 556 137Q556 153 536 164','#f28b3d');
      cut('M388 102L449 102Q401 160 508 219L500 246H388Z M486 142Q468 170 509 207L527 179L493 148Z');
      paint('M439 119Q412 164 505 221 M486 142Q469 169 506 206',null,'#94401b',2.15);
    }
    if (id==='sigrika' && role==='hair') {
      // A small skin-coloured wedge moved with the inner braid when
      // the cheek turned away. End at the brown ink of the next plait.
      cut('M688 668H697Q700 674 702.5 678L703 680Q701 684 697 689H688Z');
      // Tuck both corners under the band. Leave a shallow saddle for
      // the tuft to enter at its root, following the flow at the parting.
      const edge='M415 201Q447 193 487 209Q545 195 599 211';
      cut(edge+'L601 130H415Z');
      const copper=ctx.createLinearGradient(425,202,582,202);
      for(const [t,c] of [[0,'#ffba65'],[.35,'#ffc26c'],[.55,'#f08331'],[.86,'#b54e19'],[1,'#ffb54e']])copper.addColorStop(t,c);
      paint(edge+'Q544 200 528 226Q497 207 473 218Q456 201 415 201',copper);
      paint(edge,null,'#a45a2f',1.6);
      paint('M479 203Q512 207 530 239Q506 209 479 203','#a84c1f');
    }
    if (id==='feiying' && role==='backExtra') {
      const bow=ctx.createLinearGradient(539,270,645,349);
      bow.addColorStop(0,'#cf3149');bow.addColorStop(.45,'#b2273f');bow.addColorStop(1,'#8e152e');
      paint('M537 294Q602 224 670 299L651 396Q613 377 533 373Z',bow);
      paint('M543 301Q598 246 658 298Q604 266 543 301','#d44153');
      paint('M546 310Q600 286 653 336Q594 300 546 310','#921630');
      paint('M486 322Q509 318 532 329L550 311L477 310Z','#9a243a');
    }
    if (id==='feiying' && role==='hair') {
      // Close the cherry blossom socket under the pin. The flower and
      // long pink ears remain in the separate ornament texture.
      cut('M533 246L748 300L760 408L723 402Q691 373 662 360L552 338Z');
      ctx.globalCompositeOperation='destination-over';
      const pink=ctx.createLinearGradient(531,325,681,401);
      pink.addColorStop(0,'#ffdeed');pink.addColorStop(.75,'#ffbbd1');pink.addColorStop(1,'#ed97b6');
      paint('M487 330Q582 302 711 389L756 435L609 447Z',pink,'#a75477',2);
    }
    if (role==='hair' && id==='rover-female') {
      ctx.globalCompositeOperation='destination-over';
      paint('M459 150Q492 145 519 161Q532 148 563 150L558 189H463Z','#2b2b31','#1d1e23',2.5);
    }
    if (role==='hair' && id==='silver-wolf') {
      ctx.globalCompositeOperation='destination-over';
      paint('M494 240Q531 228 570 238L569 268L485 272Z','#cacbe0','#535372',1.8);
    }
    if (id==='sigrika' && role==='backExtra') {
      // The straps used to end exactly at the two metal clips. Tuck their
      // ends under the clips, including the return fold behind each ear.
      cut('M174 301H249V362L189 355Z M777 343H858L854 382L808 407Z');
      ctx.globalCompositeOperation='destination-over';
      const silk=ctx.createLinearGradient(0,318,0,441);
      silk.addColorStop(0,'#422858');silk.addColorStop(.56,'#89539d');silk.addColorStop(1,'#492b63');
      paint('M174 368Q211 329 240 296L272 355L221 424L179 386Z M761 351L800 316Q839 361 849 393L804 435Z',silk,'#482852',2.5);
      paint('M794 369Q827 446 844 513L879 643L822 668Q804 441 756 407Z M231 357Q159 410 133 623L186 650Q215 465 272 390Z','#452859');
      paint('M795 356Q835 441 843 479L819 438Z M200 374Q171 444 160 479L200 420Z','#714284');
    }
    if (id==='qingxiao' && role==='back') {
      // Blend out the solid blue oval which becomes visible on up-pitch.
      // Carry the shadow and the two flows down to the existing parted ends.
      ctx.globalCompositeOperation='source-atop';
      const wash=ctx.createLinearGradient(0,626,0,844);
      for (const [t,c] of [[0,'#1a316800'],[.27,'#192f66'],[.67,'#274992'],[.81,'#31549f'],[1,'#375ba700']]) wash.addColorStop(t,c);
      paint('M278 597Q518 489 744 597Q654 793 704 873H322Q385 749 278 597Z',wash);
      mirror(1014,()=>{
        const light=ctx.createLinearGradient(0,671,0,849);
        for(const [t,c] of [[0,'#4065b100'],[.68,'#4573c892'],[1,'#5388d500']])light.addColorStop(t,c);
        paint('M398 648Q357 766 402 850Q379 777 398 648 M466 645C432 696 435 811 466 847Q452 726 466 645 M332 679Q326 816 304 842Q337 805 332 679',light);
        paint('M411 682Q375 771 421 846Q389 780 411 682 M490 671Q462 745 495 804Q469 745 490 671','#142f6e66');
      });
      cut('M479 862C498 830 502 797 503 751Q504 812 526 858Z');
    }
    if (id==='denia' && role==='back') {
      // Only the free spiral owns each little pink tip. Continue the
      // blue-backed lock under it so a turn cannot reveal a cut stump.
      cut('M181 732Q235 772 254 725Q257 713 283 672L321 833H181Z M664 704Q735 780 769 723L789 835H674Z');
      const inner=ctx.createLinearGradient(706,584,765,735);
      for (const [t,c] of [[0,'#b46182'],[.52,'#db89a8'],[.79,'#f7b7cf'],[1,'#ffdaed']]) inner.addColorStop(t,c);
      paint('M723 573Q770 602 767 650Q764 735 691 761Q724 716 703 646Z',inner);
      paint('M761 613Q787 698 691 761Q745 741 761 694Q774 649 761 613','#8e4b71');
      paint('M721 660Q727 714 708 738Q729 724 721 660','#ffd4e9');
      ctx.globalCompositeOperation='destination-over';
      paint('M653 576Q758 552 792 611L788 686L704 707Z',inner);
    }
    if (id==='aemeath') {
      if (role==='back') {
        // Cover the feather socket inside the tied ponytail. The white
        // feather and halo still have separate animated passes.
        const tie=ctx.createLinearGradient(764,388,859,522);
        tie.addColorStop(0,'#ba506c');tie.addColorStop(.58,'#e87c96');tie.addColorStop(1,'#ffb1bd');
        cut('M789 343L900 354V466Q799 480 801 604Z M714 101H805V298Q773 273 749 233Z');
        ctx.save();
        ctx.globalCompositeOperation='destination-over';
        paint('M723 297Q831 357 872 540Q824 502 775 632Z',tie);
        ctx.restore();
        paint('M805 402C854 464 821 540 869 585Q827 558 829 505Q825 448 805 402','#cf627c');
        paint('M824 413Q853 462 852 500Q841 439 824 413','#ffbac7');
        paint('M793 361Q850 423 869 524',null,'#ab4f68',2.5);
      }
      if (role==='hair') {
        cut('M692 799Q729 880 664 914H751V801Z M359 109H465V191Q401 194 359 209Z');
        const crown=ctx.createLinearGradient(321,183,386,286);
        crown.addColorStop(0,'#ffdae6');crown.addColorStop(.57,'#ffc5d4');crown.addColorStop(.86,'#ffb5cf77');crown.addColorStop(1,'#ffb5cf00');
        const arc='M261 256C320 208 403 171 459 187';
        ctx.save();
        ctx.clip(new Path2D(arc+'L425 264Q328 240 244 280Z'));
        const feather=ctx.createLinearGradient(262,232,345,232);
        feather.addColorStop(0,'#ffcfdf00');feather.addColorStop(1,'#ffcfdf');
        ctx.fillStyle=feather;ctx.fillRect(256,173,127,106);
        paint('M332 190L448 175L438 243L384 257Z',crown);
        ctx.restore();
        ctx.save();ctx.globalCompositeOperation='destination-over';
        paint(arc+'L436 237L334 239Z','#ffc7d8');
        ctx.restore();
        paint(arc,null,'#ad536f',2);
        paint('M265 257C354 190 421 180 452 234Q406 160 265 257','#fff1f5');
        paint('M302 259Q403 183 452 237Q396 172 302 259','#d66d8a');
        cut(arc+'L477 130H261Z');
      }
      if (role==='back') cut('M275 258Q362 189 465 197L474 86H275Z');
      if (role==='ahoge') {
        // Preserve the curled heart and its existing pivot at (453,201).
        // Rejoin the trimmed arch and taper the two ends instead of carrying
        // a rectangular selection from the scalp on the moving spring.
        cut('M398 100L403 146Q422 180 452 185L459 222L501 228V95Z M273 200L319 204Q332 272 414 327L422 351H281Z');
        paint('M408 124Q436 158 451 186Q427 163 399 156L382 145Q394 126 408 124','#dd7797');
        paint('M386 148Q413 136 452 190Q422 141 406 128Q388 132 386 148','#f7a9bb');
        paint('M394 119Q425 122 453 195Q424 126 394 119','#b74c6e');
        const root=ctx.createLinearGradient(0,164,0,220);
        root.addColorStop(0,'#ec8eaa');root.addColorStop(1,'#fcb7c7');
        paint('M427 153C450 162 456 194 454 220Q453 195 436 169Z',root);
        paint('M428 153Q457 172 454 219',null,'#bd5678',1.8);
        paint('M328 228Q347 282 407 319Q369 305 337 254Z','#efa0bb');
        paint('M329 228Q343 286 407 319',null,'#af526e',1.7);
        ctx.globalCompositeOperation='destination-over';
        paint('M388 116Q421 119 451 180L425 179Q408 158 368 155L373 124Z','#f8a9bd');
        paint('M364 153Q410 152 440 179',null,'#a84965',2.4);
        paint('M320 186Q313 256 409 320L364 256L355 182Z','#f9b5c9');
        cut('M363 157Q394 147 442 184L448 208L399 197L356 218Q357 172 363 157Z');
        paint('M357 200Q357 173 363 157Q394 147 442 184',null,'#bb5574',1.65);
        paint('M360 167Q358 151 397 160L391 151L369 147Z','#e4859f');
      }
      if (role==='backExtra') {
        ctx.globalCompositeOperation='destination-over';
        paint('M572 85L605 80L598 103L568 107Z M758 129Q782 140 798 158L780 165L753 146Z','#b1f8ff');
        paint('M584 96L589 94 M762 137Q775 143 785 153',null,'#f7ffff',4);
      }
    }
    if (id==='cartethyia') {
      if (role==='back') {
        // The two narrow, pale blades beside the jaw belong to the front
        // locks. Keep the longer, darker tails and all six ear drops.
        cut('M252 582C277 581 299 565 334 560Q509 635 689 560C725 565 746 581 769 582L763 687H260Z');
        // A blunt 8px tab on the inner edge used to peel off on reversals.
        cut('M261 686Q269 740 278 762H300V686Z');
      } else if (role==='hair') {
        // The star itself moves with the face. Remove its second impression
        // in the centre part, and taper the steps left by the lock split.
        cut('M487 368Q512 334 537 368L552 489H466Z');
        cut('M214 604H238C246 685 274 772 344 824H214Z M807 606H788C779 699 746 778 677 824H807Z');
        cut('M713 643Q704 678 687 714H675V643Z M781 657Q769 703 736 762L730 779H802V657Z');
      }
    }
    if (id==='mutsumi') {
      if (role==='back') {
        // Keep the long outer strands. The inner sawtooth is the silhouette
        // of the old cheek lock, now on the independently swinging plate.
        cut('M291 563C279 630 244 674 308 752Q330 790 365 829H432V592L359 574Z');
        cut('M728 563C749 647 748 694 719 746Q710 773 686 785H620V594L662 574Z');
      } else if (role==='hair') {
        // Continue the silver edge over the open wedge beside the ear.
        const edge='M246 500C235 565 253 612 296 703';
        cut(edge+'L217 703V500Z');
        ctx.save();
        ctx.globalCompositeOperation='destination-over';
        const tint=ctx.createLinearGradient(241,543,271,680);
        tint.addColorStop(0,'#e8eee5');
        tint.addColorStop(1,'#dbe4da');
        paint(edge+'L296 656L276 507Z',tint);
        ctx.restore();
        paint(edge,null,'#a6b6ad',1.7);
        cut('M305 657L312 695H324V657Z');
      }
    }
    if (id==='lynae') {
      if (role==='backExtra') {
        // Stray stud and white wedge from the tie were visible through
        // the open curl when the ribbon lagged on a turn.
        cut('M760 518H805V563H760Z M773 267H845V333Q805 328 773 390Z');
      }
      if (role==='hair') {
        // Finish the inner edges of the two locks where the cheek was
        // lifted out, keeping the opening between them and the earring.
        cut('M288 635Q325 694 304 756L355 721V635Z M782 588C780 664 823 699 750 775L725 734L727 588Z');
        cut('M728 138H753V226Q743 205 728 190Z');
      }
    }
    if (id==='sakiko') {
      if (role==='back') mirror(1023,()=>{
        // The old second bow was still baked into the plait. Continue the
        // weave under the independent knot and open the loop in the S-curl.
        cut('M72 309H211L217 371C166 446 156 496 149 543L87 543Z');
        const braid=ctx.createLinearGradient(154,0,271,0);
        for (const [offset,ink] of [[0,'#a7b3d2'],[.23,'#e3e8f7'],[.5,'#b5c3e0'],[.84,'#919ec3'],[1,'#b9c4e0']]) braid.addColorStop(offset,ink);
        paint('M216 370Q243 390 260 438L267 550Q235 598 204 640Q217 582 187 635Q207 565 171 473L175 440Z',braid);
        paint('M148 551C155 488 180 421 216 370Q183 453 177 540L147 580Z',braid);
        paint('M148 551Q166 426 216 370',null,'#595d76',2.5);
        paint('M224 398Q194 453 185 538Q200 452 233 403','#909ec4');
        paint('M225 419Q198 480 200 542Q211 456 233 423','#ebeffc');
        paint('M244 561Q232 644 255 711Q224 642 244 561','#8c9cc4');
        const hole='M215 605C212 659 208 680 164 757C120 675 212 670 215 605Z';
        cut(hole);
        paint(hole,null,'#626b8a',2.1);
        // Finish the innermost twist where turning used to expose a straight cut.
        cut('M296 550C283 607 259 665 271 707L331 727L370 558Z');
        cut('M271 707Q285 764 308 810Q340 868 309 894L317 921H384V728Z');
        paint('M279 735C287 796 337 806 324 879C290 855 303 818 279 789Z','#b3c0de');
        paint('M279 735C287 796 337 806 324 879Q349 844 299 776Z','#8a99bf');
        paint('M280 743C294 792 356 844 324 879Q304 865 301 835',null,'#5f698b',2);
      });
      if(role==='frontExtra') mirror(967,()=>{
        // The visible ribbon and the tail are one weave, not floating pieces.
        ctx.globalCompositeOperation='destination-over';
        paint('M166 454L140 502L136 553L148 549L164 508L194 462Z','#493f37','#25252b',2);
        paint('M161 470L140 528L149 518L176 461Z','#b49061');
      });
      if(role==='frontExtra') {
        // Right knot came from a narrower head. Place it over the plait.
        const knot=ctx.getImageData(650,350,270,340);
        ctx.clearRect(650,350,270,340);
        ctx.putImageData(knot,703,350);
      }
      if(role==='backExtra') mirror(1023,()=>{
        cut('M75 320H288V622H75Z');
        paint('M216 413Q149 469 110 564L136 578Q151 496 233 439Z','#463e3c','#25242a',2);
        paint('M201 438Q143 500 117 567L123 570Q150 499 212 438Z','#d0a36d');
      });
      if(role==='hair') mirror(1021,()=>{
        // Complete the inner return. Avoid narrowing the curl to a single
        // pixel at the crossing, especially at 120px.
        ctx.globalCompositeOperation='destination-over';
        paint('M287 714C336 760 288 774 321 805Q341 818 316 850Q308 872 332 887L356 872Q317 848 354 809L342 765Z','#a7b5d6','#525d83',1.9);
      });
    }
    if(id==='iuno' && role==='back') {
      mirror(1026,()=>{
        // The small lavender blade is part of the fringe. Its duplicate
        // on the rear plate used to show a second tip and a dark cut edge.
        cut('M269 586Q299 578 308 542Q339 560 377 546L374 712H267Q272 666 269 586Z');
        // Below the earring there are two separate negative spaces, with
        // dark blue reflected light in the painted contour.
        const loop='M163 433Q169 442 178 437L185 503Q131 494 163 433Z';
        cut(loop);
        paint(loop,null,'#262742',2);
        const wisp='M249 600Q253 651 208 691Q237 638 249 600Z';
        cut(wisp);
        paint(wisp,null,'#262a4a',1.7);
      });
    }
    if(id==='iuno' && role==='hair') {
      // Keep the ink at the temple and release the points from both cheeks.
      cut('M276 572Q275 609 283 634L268 613L254 572Z M746 573Q744 597 744 612L765 602V573Z');
      cut('M330 632Q335 662 350 688L367 637Z M689 633Q689 648 677 676H655V633Z');
      cut('M280 631Q284 657 321 683H278Z M744 631Q737 661 704 682H750Z');
      ctx.globalCompositeOperation='destination-over';
      paint('M441 150Q480 143 502 162Q525 143 554 147L537 183H451Z','#2d3460','#161932',2);
    }
    if (id==='rover-male' && role==='hair') {
      // Sweep the outer locks over the ears instead of a flat chop.
      cut('M98 620L122 610L139 648L168 654L170 674L151 692H98Z M933 614L905 606L888 643L858 661L832 685L852 702H936Z');
      paint('M119 609Q115 657 143 684L140 660Q155 678 183 682Q163 652 170 619Z','#2b2b30');
      paint('M130 609Q125 644 137 658L137 641Q141 649 148 653L140 610Z','#3c3e45');
      paint('M119 609Q115 657 143 684L140 660Q155 678 183 682Q168 657 170 640',null,'#15161b',2.4);
      paint('M905 590Q910 641 888 675L887 655Q876 681 847 695Q857 664 859 630Z','#313137');
      paint('M902 610Q902 638 893 647L895 624L879 657L880 610Z','#43444c');
      paint('M905 590Q910 641 888 675L887 655Q876 681 847 695Q857 664 859 630',null,'#15161b',2);
      // Skin scraps between the black bangs. Only clear the named cutouts.
      for (const [x,y,w,h] of [[271,520,78,146],[678,521,79,159],[768,694,57,40]]) {
        const part=ctx.getImageData(x,y,w,h), a=part.data;
        for(let i=0;i<a.length;i+=4) if(a[i]>86 && a[i]>a[i+2]+9) a[i+3]=0;
        ctx.putImageData(part,x,y);
      }
    }
    if(id==='suoming' && role==='back') {
      // Keep the two silk weights distinct. The longer scarlet sash follows the
      // knot outwards, with a folded notch and a separate dark velvet tie.
      mirror(1023,()=>{
        cut('M124 748L161 723Q180 712 209 721L217 717L250 720V828H105Z');
        paint('M166 716Q151 744 124 767L151 761L160 786Q192 759 205 716','#d84b49');
        paint('M166 716Q151 744 124 767L144 762Q161 743 173 717','#f47869');
        paint('M201 720Q180 758 155 769L160 786Q193 757 205 716','#9e202c');
        paint('M169 711Q151 744 124 767L151 761L160 786Q192 759 207 710',null,'#501620',3);
        paint('M219 715Q216 738 198 773L228 761Q239 738 242 715','#4d3f47');
        paint('M219 717Q216 738 198 773L208 768L226 719','#32202c');
        paint('M219 716Q216 738 198 773L228 761Q239 738 242 714',null,'#291b24',2.4);
      });
    }
    if(id==='jinhsi' && role==='frontExtra') {
      // The folded underside of each ribbon used to stop at a scan line.
      mirror(1024,()=>{
        cut('M119 716L145 690Q168 687 195 701L212 699V745H119Z');
        paint('M144 688Q139 697 134 709Q164 704 182 721L205 710L207 698Q181 682 144 688','#b7b7cb');
        paint('M144 688L134 709Q164 704 182 721L205 710',null,'#535a74',2.4);
        paint('M148 681Q165 685 176 700L204 714Q207 694 211 685','#cce0eb');
        paint('M137 687Q164 682 176 700Q189 710 204 714L211 684',null,'#4b5872',2.5);
        paint('M188 683Q185 692 184 703L188 705L193 682','#f5edd9');
      });
    }
    if (id==='phoebe' && role==='frontExtra') {
      // The gold fringe used to travel with the hat. Keep the ink of
      // the underside and the blue cross, not the ochre key around it.
      const brim='M207 323C254 190 296 174 400 177C515 248 634 390 829 422';
      cut(brim+'L832 520H207Z');
      paint(brim,null,'#544658',2.45);
      // The pin goes under the edge of the brim at its top right.
      for(const d of ['M614 354L680 386','M620 397L664 359']){
        paint(d,null,'#2b2b53',12);
        paint(d,null,'#5367ab',8.2);
        paint(d,null,'#7589c3',3);
      }
    }
    if (id==='furina' && role==='frontExtra') {
      // Trim the duplicate silver fringe to a narrow satin edge. The
      // small floating fleck belonged to that duplicate, not the crown.
      const hem='M441 302Q462 301 484 308C595 269 623 448 769 505';
      cut('M378 302H435V353H378Z '+hem+'L771 550H441Z');
      paint(hem,null,'#20254c',2.35);
    }
    if(id==='furina' && role==='hair') {
      // Rejoin the ice-blue curl where the original vertical jaw mask cut it.
      // The two curls have different shapes; retain their individual winding.
      cut('M328 820Q360 860 314 885L340 900H372V810Z M658 813Q629 854 667 890H604V808Z');
      ctx.globalCompositeOperation='destination-over';
      paint('M324 811C357 846 349 859 310 894L314 855Z','#c6cfe4','#5f708b',1.7);
      paint('M660 806C620 851 646 870 674 902L678 850Z','#c5cfe4','#576982',1.7);
      paint('M322 923Q346 926 355 902Q354 940 324 941L312 934Z','#c9d8ed','#566584',1.9);
      paint('M666 924Q637 926 625 905Q628 939 662 941Z','#c0d1e9','#536381',1.9);
    }
    if(id==='suisui' && role==='hair') {
      paint('M246 733Q253 761 258 786Q240 773 235 758','#d6af8e');
      paint('M246 733Q253 761 258 786Q244 774 240 765',null,'#916148',1.7);
      paint('M696 747Q694 763 682 787Q701 776 709 755','#d7b08b');
      paint('M696 747Q694 763 682 787Q698 778 702 770',null,'#8a6048',1.7);
    }
    if(id==='camellya' && role==='hair') {
      // The feathered eraser on the old cheek edge made both tips look blurry.
      mirror(1008,()=>{
        cut('M288 689L310 715L341 723L368 727V805H288Z');
        paint('M297 681L333 696Q341 745 374 760Q351 757 338 747L349 767Q311 744 297 681','#d5d6e5');
        paint('M298 687Q308 732 365 757Q348 753 333 743L344 763Q307 735 298 687','#a8adc6');
        paint('M297 682Q309 742 349 767L338 747Q355 758 374 760Q345 745 335 707',null,'#606078',1.9);
        paint('M314 697Q328 735 352 748Q338 733 327 704','#eef1f9');
      });
    }
    if(id==='cinderella') {
      if(role==='back') {
        cut('M671 762L688 782Q702 792 705 805L703 812L675 795Z');
        paint('M684 782Q711 802 709 839Q708 807 684 782','#94c9f9','#4875b5',1.4);
      }
      if (role==='hair') {
        cut('M192 251L316 291L309 300L301 307H207Z');
        // The old skin matte left a stepped triangle on the underside of
        // the blue curl. Finish on the tip of the painted highlight.
        cut('M355 666Q355 689 336 706L328 715L383 737L375 668Z');
        paint('M354 669Q353 690 336 705',null,'#4766a5',1.4);
      }
      if (role==='backExtra') {
        // Replace the hole under the moving tuft, including the satin piping.
        cut('M174 449Q207 472 221 453L269 365H327L319 507H175Z M188 360Q224 359 259 352L264 371L213 375H190Z');
        const satin = ctx.createLinearGradient(532,130,546,198);
        for(const [t,col] of [[0,'#4b4960'],[.5,'#54536b'],[1,'#373750']]) satin.addColorStop(t,col);
        paint('M512 127Q560 128 609 139L583 203L549 204Z',satin);
        paint('M492 127Q550 126 603 139',null,'#dfcfd2',5.1);
        paint('M492 124Q550 123 603 136',null,'#383348',2.2);
        paint('M251 279Q296 286 340 256Q295 283 244 277Z','#403e55','#403e55',5);
        cut('M165 200H290Q232 256 222 314H165Z M245 287Q291 304 339 267L337 299L282 311L245 304Z');
        ctx.globalCompositeOperation='destination-over';
        paint('M226 300Q248 249 294 211L344 233L329 322L250 310Z','#3e3c51');
        paint('M228 300Q247 253 281 225',null,'#e3cfd6',2.2);
        // Return the ribbon behind the beret instead of leaving a strip
        // of background between the two independently moving pieces.
        const fold=ctx.createLinearGradient(180,367,263,380);
        fold.addColorStop(0,'#e8d8d0');fold.addColorStop(.4,'#fffbf3');fold.addColorStop(.71,'#c7bdc0');fold.addColorStop(1,'#898595');
        paint('M170 390Q193 362 214 350L267 296L325 274L275 396L220 466L205 445Z',fold,'#736b82',2);
        paint('M237 302Q224 331 204 369L248 363L281 322Z','#35334b','#27283e',2);
        paint('M231 286Q209 330 210 355Q257 329 268 283Z','#444158','#29253b',2);
        ctx.globalCompositeOperation='source-over';
        const bow=ctx.createLinearGradient(178,400,268,416);
        bow.addColorStop(0,'#fffcf2');bow.addColorStop(.3,'#eee8dc');bow.addColorStop(.52,'#f5ede5');bow.addColorStop(.9,'#9995aa');
        paint('M178 408Q211 426 225 466Q251 427 272 364Q236 357 200 372Q237 369 244 380L210 414Z',bow);
        paint('M186 423Q214 449 224 464Q237 426 267 371',null,'#746b7e',1.7);
        paint('M207 415Q228 392 246 388Q224 419 207 415','#bdb5b2','#8d8590',1.4);
        cut('M152 393Q198 431 224 464Q243 408 274 358L315 385L296 498H151Z');
        paint('M163 395Q184 425 224 464Q243 408 274 358',null,'#73667b',1.5);
        ctx.globalCompositeOperation='destination-over';
        paint('M163 395Q184 425 224 464L234 413Z',bow);
      }
    }
    ctx.restore();
  }
}
