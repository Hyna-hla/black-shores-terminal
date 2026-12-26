// Runs inside AvatarMaker. Non-destructive, authoring inputs stay in work/<id>.
// The face, eyes and bust mattes share ONE 1024px coordinate system. Measurements
// are taken after the matte pass, so pivots, UVs and the fallback all agree.
export async function bindMochi(id,fit,sources) {
  const cv=()=>{const c=document.createElement('canvas');c.width=c.height=1024;return c.getContext('2d',{willReadFrequently:true})};
  const sheet=async key=>{
    const img=new Image();img.src=sources[key]; await img.decode();
    const g=cv();g.imageSmoothingQuality='high';g.drawImage(img,0,0,1024,1024);return g;
  };
  const mask=(g,p,op='destination-out',color='#fff')=>{
    g.save();g.globalCompositeOperation=op;g.fillStyle=color;g.fill(typeof p==='string'?new Path2D(p):p);g.restore();
  };
  const put=(g,c,p)=>{
    g.save();g.clip(typeof p==='string'?new Path2D(p):p);g.drawImage(c.canvas,0,0);g.restore();
  };
  const [master,oldFace,hair,back]=await Promise.all(['flat','face','hair','back'].map(sheet));
  const [cx,top,rx,widest,low,bottom,sideT,chinT]=fit.jaw;
  const [xl,xr,sy,sw,sh,span,ty,size]=fit.iris;
  const eyes=cv(),face=cv();
  let rearAccent=null;
  const eyeSource=id==='furina'?await sheet('noBangs'):master;
  // Trace Lucy's red sweep from the upper lid in iris-local coordinates.
  // The master includes a second low triangle. Use it only as a cleanup
  // matte on the bangs. Both wings follow the eyes through gaze and blink.
  const lucyEye=(x,sign)=>{
    eyes.save();
    eyes.translate(x,sy);
    eyes.scale(sign,1);
    const fill=(d,c)=>mask(eyes,d,'source-over',c);
    const white=eyes.createLinearGradient(0,-42,0,25);
    white.addColorStop(0,'#b0a9c4');white.addColorStop(.42,'#e6e3f6');white.addColorStop(1,'#fffefe');
    fill('M10 -44 Q36 -41 43 -27 C42 -8 36 12 20 29 L12 33Z',white);
    const red=eyes.createLinearGradient(10,0,60,0);
    red.addColorStop(0,'#342c56');red.addColorStop(.47,'#6d2336');red.addColorStop(.85,'#cf343b');red.addColorStop(1,'#f45b58');
    fill('M10 -44 Q37 -38 46 -42 L41 -37 Q52 -36 61 -44 C57 -32 48 -29 43 -21 C39 -7 35 10 25 20 Q39 -6 35 -28 C28 -33 16 -34 10 -36Z',red);
    fill('M28 -35 Q49 -29 61 -44 Q53 -33 41 -33Z',red);
    eyes.restore();

    // Keep the painted iris and its catchlights above the white of the eye.
    const iris=new Path2D();
    iris.roundRect(x-sw/2+.55,sy-sh/2+.35,sw-1.1,sh-.75,(sw-1.1)*.487);
    put(eyes,eyeSource,iris);
    eyes.save();
    eyes.translate(x,sy);eyes.scale(sign,1);
    fill('M-9 -45 C1 -49 11 -47 22 -44 C31 -41 39 -41 46 -44 Q40 -36 30 -37 Q23 -37 16 -41 Q4 -47 -9 -45Z',red);
    eyes.restore();
  };
  for(const sign of [-1,1]){
    const right=sign===1,hidden=id==='phrolova'&&!right;
    const x=hidden?xr:right?xr:xl,dx=cx+sign*span/2;
    const shape=new Path2D();
    shape.roundRect(x-sw*.5,sy-sh*.5,sw,sh,sw*.485);
    const contours=[shape];
    if(id==='lucy'){
      contours.push(new Path2D(right?
       'M591 513Q619 511 643 536L628 531Q638 541 647 536L640 543L673 547Q646 586 600 617L577 602Z':
       'M430 513Q402 511 379 536L396 531Q386 541 375 536L382 543L350 547Q376 586 422 617L444 602Z'));
    }
    if(id==='phrolova'){
      contours.push(new Path2D('M564 526C574 500 619 504 635 514L632 507L644 521L654 524L643 536Q609 506 564 526Z'));
    }
    eyes.save();eyes.imageSmoothingQuality='high';
    eyes.translate(dx,ty);eyes.scale((hidden?-1:1)*size,size);eyes.translate(-x,-sy);
    if(id==='lucy')lucyEye(x,sign);
    else for(const contour of contours)put(eyes,eyeSource,contour);
    eyes.restore();

    // Remove old clipped eye caps left in the independently moving bangs.
    // A real bang crossing an eye is kept, including Furina's opaque fringe.
    if(id!=='furina'&&!hidden){
      const clean=new Path2D();
      clean.roundRect(x-sw/2-1.5,sy-sh/2-1.5,sw+3,sh+3,sw*.46);
      mask(hair,clean);
      for(const contour of contours)mask(hair,contour);
    }
  }
  if(id==='lucy'){
    mask(hair,'M363 520H448V622H363Z M567 510H645V622H567Z M639 538H671V572H639Z');
  }
  if(id==='phrolova'){
    mask(hair,'M478 569L525 520L563 520Q604 489 627 507L658 524L656 550L570 561Z');
    // The fringe was cut together with a diagonal stripe of gauze. Restore
    // the original tips over the continuous bandage instead of moving gauze.
    put(hair,master,'M378 426L394 388L473 375L511 429L527 518L542 528L517 525Q505 461 520 430Q520 500 537 525L505 523L486 510L492 523L457 523L443 495L449 529L430 524L428 532Q409 512 409 486L414 523L395 516Z');
    put(hair,master,'M516 390L583 392L644 453L641 508L601 506L565 462L589 507Q545 474 516 390Z');
    mask(hair,'M358 647Q379 674 388 691C381 741 356 752 342 769Q392 840 433 787L595 785Q635 805 680 769C652 751 633 737 630 692Q640 668 663 646L592 644Z');
  }
  if(id==='furina'){
    // The opaque fringe is continuous. Only throughHair controls iris visibility.
    put(hair,master,'M545 476Q606 509 653 517L673 529Q616 562 545 516Z');
    const fringe='M551 507Q599 545 659 536Q610 554 560 522Z';
    mask(hair,fringe,'source-over','#e9edf7');
    hair.strokeStyle='#777895';hair.lineWidth=2;
    hair.stroke(new Path2D('M529 486Q579 546 660 535'));
  }
  if(id==='hiyuki'){
    mask(back,'M0 371H229Q223 558 264 650Q305 729 412 763L390 994H0Z M716 662Q674 736 579 765L592 942H756Q720 832 743 727L733 643Z');
    put(hair,master,'M630 767H755V929H630Z');
    mask(hair,'M331 708L358 735L358 752L332 732Z M681 704L660 727L661 743L676 731Z');
  }
  if(id==='galbrena'){
    mask(hair,'M357 633Q375 687 389 707H636Q653 694 668 627Z');
    put(hair,master,'M355 646Q372 680 416 688L417 714L366 721Q349 694 355 646Z M667 645Q648 677 607 687L608 720L655 714Q676 679 667 645Z');
  }
  if(id==='suisui'){
    mask(hair,'M303 723C303 752 347 797 318 857L364 908H665L692 864Q659 804 704 731Z');
  }
  if(id==='suoming'){
    mask(back,'M279 597Q365 753 503 750Q656 750 741 600L705 918H319Z');
    mask(hair,'M336 673L365 695L366 711L339 688Z M681 672L657 695L658 713L680 690Z');
  }
  // Make one continuous jaw at the face depth. Sample the existing warm
  // colours from the central face plate, keeping the authored temple marks.
  // The lower contour starts just below eye level. A single cubic per cheek
  // gives a continuous turn into the chin without a vertical side or a flat base.
  const left=cx-rx,right=cx+rx,k=rx;
  const upper=widest-(widest-top)*.56, cheek=widest+(bottom-widest)*sideT;
  const chinRadius=rx*chinT, crownRadius=rx*.615;
  const guide=new Path2D();
  guide.moveTo(cx,top);
  guide.bezierCurveTo(cx-crownRadius,top,left,upper,left,widest);
  guide.bezierCurveTo(left,cheek,cx-chinRadius,bottom,cx,bottom);
  guide.bezierCurveTo(cx+chinRadius,bottom,right,cheek,right,widest);
  guide.bezierCurveTo(right,upper,cx+crownRadius,top,cx,top);
  guide.closePath();

  // Keep the original face measurement, including ear and jewellery anchors,
  // separate from the larger skin plate. Hair occlusion must not move the rig.
  const [padL,padR,lift,t]=fit.temples;
  const lerp=(a,b)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  function half(sign,pad){
    // Split the existing cheek cubic. Keep its entire lower segment and
    // meet it along the same tangent, with no seam or new jawline.
    const a=[cx+sign*rx,widest],b=[a[0],cheek],c=[cx+sign*chinRadius,bottom],d=[cx,bottom];
    const ab=lerp(a,b),bc=lerp(b,c),cd=lerp(c,d);
    const rest=lerp(bc,cd),join=lerp(lerp(ab,bc),rest);
    const x=cx+sign*(rx+pad),y=ty-rx*.24;
    const slope=(join[0]-rest[0])/(rest[1]-join[1]);
    const handle=(join[1]-y)*.23;
    return [[cx,top-lift],[cx+sign*(rx+pad)*.76,top-lift],[x,y-rx*.56],[x,y],
      [x,y+(join[1]-y)*.45],[join[0]+handle*slope,join[1]-handle],join,rest,cd,d];
  }
  const points=[...half(-1,padL),...half(1,padR).reverse().slice(1)];
  const coverage=new Path2D();
  coverage.moveTo(...points[0]);
  for(let i=1;i<points.length;i+=3)coverage.bezierCurveTo(...points[i],...points[i+1],...points[i+2]);
  coverage.closePath();

  function paintSkin(face,shape,render){
    const sample=oldFace.getImageData(cx-8,low-3,16,10).data,skin=[0,1,2].map(k=>{
      let a=[];for(let j=k;j<sample.length;j+=4)a.push(sample[j]);return a.sort((x,y)=>x-y)[80];
    });
    const colour=(v,alpha=1)=>'rgba('+skin.map((n,j)=>Math.min(255,Math.max(0,n+v[j]))).join(',')+','+alpha+')';
    const tone=face.createLinearGradient(0,top,0,bottom);
    tone.addColorStop(0,colour([-5,-16,-16]));tone.addColorStop(.47,colour([0,-1,-1]));tone.addColorStop(.87,colour([0,0,0]));tone.addColorStop(1,colour([-1,-3,-2]));
    mask(face,shape,'source-over',tone);
    face.save();face.clip(shape);
    // Keep the falloff on the inside of the cheek rather than outlining a hard edge.
    face.save();face.translate(cx,ty);face.scale(k,bottom-ty);
    const falloff=face.createRadialGradient(0,-.06,.37,0,0,1.035);
    falloff.addColorStop(0,'rgba(255,246,240,.13)');
    falloff.addColorStop(.64,'rgba(244,155,158,.013)');
    falloff.addColorStop(1,'rgba(224,114,119,.11)');
    face.fillStyle=falloff;
    if(render)face.fillRect(-2,-3,4,4.1);
    else face.fillRect(-1,-.5,2,1.6);
    face.restore();
    for(const sign of [-1,1]){
      face.save();face.translate(cx+sign*.737*k,ty+k*.307);
      face.scale(1,.65);
      const blush=face.createRadialGradient(0,0,1,0,0,k*.391);
      blush.addColorStop(0,'rgba(249,136,142,.33)');blush.addColorStop(.55,'rgba(250,148,142,.166)');blush.addColorStop(1,'rgba(250,153,147,0)');
      face.fillStyle=blush;face.fillRect(-k*.5,-k*.5,k,k);face.restore();
      face.beginPath();face.ellipse(cx+sign*k*.72,ty+k*.279,k*.022,k*.014,-.16*sign,0,Math.PI*2);
      face.fillStyle='rgba(255,255,255,.92)';face.fill();
    }
    const rim=face.createLinearGradient(0,ty-0.06*k,0,bottom);
    if(id==='phrolova'){
      rim.addColorStop(0,'rgba(143,114,117,.18)');rim.addColorStop(.52,'rgba(123,87,90,.58)');rim.addColorStop(1,'rgba(107,73,78,.72)');
    }else{
      rim.addColorStop(0,'rgba(164,91,87,.18)');rim.addColorStop(.52,'rgba(148,83,84,.54)');rim.addColorStop(1,'rgba(134,79,78,.68)');
    }
    face.lineWidth=k*.027;face.strokeStyle=rim;face.stroke(shape);face.restore();
    // Keep the original pigment and all the dots above the old face cut.
    // The matte must not carry the rectangular light skin behind each mark.
    face.save();
    if(render)face.globalCompositeOperation='darken';
    if(id==='hsin')put(face,master,render?'M499 422H519L533 436L536 490L518 541H503L490 497L490 447Z':'M487 422H534L541 506L520 544H495L486 485Z');
    if(id==='suisui')put(face,render?master:oldFace,render?'M500 434H515V558H500Z':'M492 477H523V565H492Z');
    face.restore();
    if(id==='phrolova'){
      // A continuous backing under the moving fringe. Only the bandage area
      // follows the skin, never the silvery bangs cut into the old face.
      face.save();face.clip(shape);
      const band='M308 514Q458 485 564 379L590 448Q469 586 331 620Z';
      const gauze=face.createLinearGradient(400,489,442,575);
      gauze.addColorStop(0,'#d7d8e6');gauze.addColorStop(.48,'#f7f7fc');gauze.addColorStop(1,'#faf9fc');
      mask(face,band,'source-over',gauze);
      face.save();face.clip(new Path2D(band));face.strokeStyle='#9192a6';face.lineWidth=1.6;
      for(const line of ['M325 584Q466 527 580 416','M340 601Q470 559 593 438'])face.stroke(new Path2D(line));
      face.strokeStyle='#45455a';face.lineWidth=4;face.stroke(new Path2D(band));
      face.restore();face.restore();
    }
    // Only these three heads have exposed individual ear anchors in this batch.
    if(id==='lucy'){
      const ear='M297 572Q298 533 336 547L359 584L352 634Q302 625 297 572Z';
      put(face,master,'M297 572Q298 533 324 546L336 626Q298 619 297 572Z');
      mask(face,ear,'destination-over','#ffe7dd');
      // Keep just the original eyebrow, not the rectangular patch of lighter skin.
      put(face,master,render?'M373 492Q435 456 460 481Q411 479 373 492Z':'M366 495L377 474L441 460L460 488Z');
      if(render)mask(face,'M292 577C289 549 308 519 346 535L347 585L314 599Z','destination-over','#9996c2');
      if(render)mask(hair,'M297 570Q298 542 323 545L334 621Q299 615 297 570Z');
    } else if(id==='lynae'){
      const ear='M692 596C694 558 717 534 741 554C766 580 741 654 689 649L683 635Z';
      mask(face,ear,'destination-over','#fee7dd');
      put(face,master,'M691 594C703 543 731 534 746 560C757 587 737 645 692 650L685 621Z');
      if(render){
        // Remove the detached strip of white cheek from the front braid.
        // Keep the braid contour and anchor its short shadow behind the ear.
        mask(hair,ear);
        mask(hair,'M650 524L670 526L682 534L688 550Q693 565 690 586L694 608L679 634L652 614Z');
        const root=face.createLinearGradient(690,515,722,588);
        root.addColorStop(0,'#b18b76');root.addColorStop(1,'#e7c5a1');
        mask(face,'M670 512Q723 499 754 539L747 574Q731 555 712 566L690 604L666 575Z','destination-over',root);
      }
      const star='M700 636L706 630L712 636L709 647L718 681L747 695L719 702L706 748L693 703L664 695L695 684L704 646Z';
      put(face,oldFace,star);
      if(!render)return;
      // Retain a small patch of the existing braid shadow behind the free ear
      // rim. It follows the ear while the long lock still follows the hair.
      face.save();face.globalCompositeOperation='destination-over';
      put(face,back,'M688 528C748 500 775 531 779 580Q767 638 711 656L697 638Q742 567 688 528Z');
      face.restore();
      // Release the backing hair behind the earring from the fringe pass.
      const rearLock='M646 600Q705 664 750 608L743 683L728 747L644 715Z';
      const bang=cv();put(bang,hair,rearLock);mask(hair,rearLock);
      mask(bang,'M646 600H696L730 624L703 662L658 687Z');
      const fall=bang.createLinearGradient(657,621,747,680);
      fall.addColorStop(0,'#a57261');fall.addColorStop(1,'#d6ad96');
      mask(bang,'M635 567Q721 576 760 615L736 738Q703 708 648 706Z','destination-over',fall);
      rearAccent=bang;
    } else if(id==='carlotta'){
      for (const side of [-1,1]){
        face.save(); face.translate(511,0);face.scale(side,1);
        mask(face,render?'M131 570Q171 548 205 575L204 592Q191 639 145 628Z':'M135 583Q183 572 204 591Q191 638 145 628Z','destination-over','#ffe5da');
        face.restore();
        if(render){
          face.save();face.globalCompositeOperation='destination-over';
          const anchor=new Path2D('M186 550Q218 544 227 570Q218 602 198 605L180 581Z');
          const patch=new Path2D();
          patch.addPath(anchor,new DOMMatrix([side,0,0,1,511,0]));
          put(face,back,patch);
          face.restore();
        }
      }
      put(face,oldFace,'M287 561H347V692H287Z M677 561H735V692H677Z');
    }
  }
  const measure=cv();
  paintSkin(measure,guide,false);
  sources.faceGuide=measure.canvas.toDataURL('image/png');
  paintSkin(face,coverage,true);
  // Avoid two independently displaced copies of a front lock. Keep the
  // back plate inside the skull, plus only the tied portions of each style.
  if(fit.rear){
    const [x,y,a,b]=fit.rear,keep=new Path2D();
    keep.ellipse(x,y,a,b,0,0,Math.PI*2);
    if(id==='lynae')keep.addPath(new Path2D('M678 130H944V526L757 422L678 325Z'));
    mask(back,keep,'destination-in');
  }
  if(id==='jinhsi'){
    mask(hair,'M0 314L256 326Q298 432 294 537Q283 676 371 731L385 855H0Z M1024 314L769 326Q726 432 729 537Q742 676 653 731L642 855H1024Z');
  }
  if(id==='roccia'){
    mask(hair,'M0 297L298 300L331 394L306 559L331 631L294 733H0Z M1024 297L726 300L693 394L718 559L693 631L730 733H1024Z');
    const crown='M307 224H534L541 343L532 370L487 417L469 439L417 456L381 428L349 450L332 418L337 393Z';
    const extra=await sheet('frontExtra');
    put(extra,master,crown);
    sources.frontExtra=extra.canvas.toDataURL('image/png');
    mask(back,'M309 590Q374 695 509 709Q665 698 711 588L708 787H303Z');
  }
  // A few of the original side locks include a second skin-coloured jawline.
  // Stop the outline where the strand turns away, retaining the real hair tips.
  const fringeCuts={
    phoebe:'M356 647Q362 674 349 697H382V646Z M668 647Q662 674 675 697H642V646Z',
    chisa:'M353 621Q362 664 359 706H383V624Z M671 621Q662 664 665 706H641V624Z',
    hsin:'M343 648Q347 672 361 686L381 679V648Z M677 648Q673 672 659 686L639 679V648Z',
    hiyuki:'M325 694Q329 724 323 758H343V694Z M681 694Q680 728 670 764H649V694Z',
    suisui:'M302 677Q302 712 320 757L357 728V676Z M707 697Q701 731 679 767L655 718V697Z',
    jinhsi:'M361 641Q358 657 380 678L393 656L384 638Z M663 641Q666 657 644 678L631 656L640 638Z',
    phrolova:'M354 633Q360 653 375 665L387 642Z M668 636Q662 660 642 673L636 649Z',
    camellya:'M352 627Q354 645 369 663L385 633Z M672 627Q670 645 655 663L639 633Z',
    carlotta:'M358 630Q361 662 352 680L381 674L384 631Z M666 630Q663 662 672 680L643 674L640 631Z',
    roccia:'M375 655Q375 676 392 693L397 665Z M647 655Q647 676 630 693L625 665Z',
    lupa:'M357 636Q359 653 373 666L386 643Z M667 636Q665 653 651 666L638 643Z',
    lucy:'M357 634Q360 654 368 667L391 646Z M666 634Q663 654 655 667L632 646Z',
    furina:'M361 641Q365 649 371 655L382 642Z M663 641Q659 649 653 655L642 642Z'
  };
  if(fringeCuts[id])mask(hair,fringeCuts[id]);
  // The detached backing under the old chin must recede with the head.
  // The masks are local to each back shell, away from tied hair and jewellery.
  const belowChin={
    hsin:'M344 601C382 707 632 707 677 601Q684 684 649 731L647 762H388Q347 704 344 601Z',
    hiyuki:'M254 588C332 762 647 777 735 590L733 713L651 789H321L250 713Z',
    jinhsi:'M354 584C375 684 645 684 670 584L677 645L664 707L648 723H368L352 659Z',
    camellya:'M311 555C350 678 665 678 710 552L727 637L661 716H360L301 633Z',
    changli:'M301 629C366 698 637 704 721 624Q675 690 663 731L645 781H374Q364 702 301 629Z',
    suoming:'M275 560C362 727 641 732 746 558L742 690L691 768H285Z',
    roccia:'M311 590C363 723 653 725 711 586L730 665L684 768H338L292 669Z',
    lupa:'M348 593C410 666 595 669 674 590L668 669L649 739H358L351 670Z'
  };
  if(belowChin[id])mask(back,belowChin[id]);
  if(rearAccent)back.drawImage(rearAccent.canvas,0,0);
  for(const [k,layer] of Object.entries({eyes,face,hair,back}))sources[k]=layer.canvas.toDataURL('image/png');
}
