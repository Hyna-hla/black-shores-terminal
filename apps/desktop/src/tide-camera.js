'use strict';
window.TideCamera=(()=>{
  const lerp=(a,b,t)=>a+(b-a)*t;
  const clamp=u=>Math.max(0,Math.min(1,u));
  const smooth=u=>{const x=clamp(u);return x*x*(3-2*x)};
  const TAU=2*Math.PI;
  // Back-facing idle rig. Anchors track each sheet's crown and collar in the 80px frame.
  // Keep original headdress, skirt, weapon hand and legs. Strands and the mantle move independently.
  const fittings={
    shorekeeper:[43,45,13,25,'22386c 455f9d 769cde accaff e7f6ff'],
    aemeath:[46,46,12,21,'5f254d a34075 e96da1 ff97bf ffdee9'],
    qingxiao:[42,44,12,25,'192858 2b4785 4a78ac 76bbe2 c0ecff'],
    lily:[45,43,11,18,'462356 714180 ac76c3 d7a6ec fbe3ff'],
    denia:[42,45,12,21,'56203c 993e68 dc6a99 f79db7 ffdae2'],
    'rover-female':[43,44,12,13,'151426 202135 35374c 50506a 9390a3'],
    'rover-male':[43,46,12,11,'121020 222237 3a394d 57556a 847d92'],
    cartethyia:[42,42,13,28,'5b3636 97634d c6906d f1c697 fff2da'],
    iuno:[43,46,12,15,'121231 1b2456 33448f 5670c5 95baff'],
    mornye:[45,46,11,13,'45355d 836da1 b59cd4 d3c3ed fff2ff'],
    sigrika:[41,44,11,13,'601d2c a53b20 e35c28 f7963d ffe3a0'],
    hutao:[43,46,12,25,'221223 361e2b 522c40 763a50 b3656b'],
    si:[43,45,11,18,'2a3536 586055 95a991 d2ddba feffe9'],
    sakiko:[43,42,12,20,'333964 5d6da2 8496c5 b7c9ed e5f1ff'],
    mutsumi:[43,43,11,16,'303236 636a63 959a8c c3c5ae f4f2dc'],
    'silver-wolf':[44,46,10,12,'242340 4e4672 8a7ea9 b0a4cf e7dbff'],
    feiying:[43,46,11,15,'762442 b73a68 f06d99 f897ba ffe2ee'],
    shu:[43,45,12,20,'5b3140 934e47 cd885b eeb789 fff6d8'],
    surtr:[43,45,12,24,'320d29 630e32 9e1938 cd324a ff7b6c'],
    morpheus:[42,45,11,17,'593a33 956057 c98c7d f3c7aa fff8e1'],
    cinderella:[43,45,12,13,'1d2052 424983 7184ce 9eb6ee dde9ff'],
    elyms:[43,46,12,23,'4d3473 8860b3 bca3e0 e4d0f5 ffffff'],
    lacrimosa:[43,45,12,19,'1e1228 392038 58344d 7f5265 caa6b9'],
    aya:[42,45,12,12,'173056 446994 7fafd7 a0dbfa f0f8ff'],
    lucielle:[42,45,11,23,'643634 a8654d d39571 f5ceac fff5df'],
    anna:[43,45,11,19,'532232 904a40 cf7952 f6b687 ffe7c8'],
    // Story cells have a raised hood. The fold centre sits above the hair pivot.
    'rover-cloaked':[43,35,13,25,'100f1d 211e31 353044 4a435b 79718a','hood'],
    'rover-male-hooded':[43,35,13,22,'111222 212336 36394b 505468 82899c','hood'],
    'rover-female-hooded':[43,36,13,23,'141120 262234 41394f 574f68 8c819f','hood'],
    // Roster-only packs use the same 80px shoulder frame when an actor is supplied.
    phoebe:[43,44,12,22,'583647 9e6850 dca375 f6d39f fff3d6','hat'],
    chisa:[43,44,12,26,'100e20 211c32 353249 534f67 89869b'],
    hsin:[43,43,11,16,'343047 746e88 b0acc0 e4e0eb fffaf5','twin'],
    hiyuki:[43,44,12,24,'403952 797391 b8b5d1 e1e0f3 fffaff','tail'],
    lynae:[44,44,12,21,'62404c 9e705b d9af8c f5daba fff6d9'],
    suisui:[42,45,12,20,'60404a 9e6d54 d9a976 f4d5a6 fff8df','tail'],
    jinhsi:[43,43,12,22,'373651 6d7598 aebedc e0eaff ffffff','twin'],
    phrolova:[42,45,12,18,'253042 506273 92a4a6 c6d4cb f3eee3'],
    camellya:[43,44,11,17,'272638 545368 9b9cb9 d9dfef fffcff','twin'],
    carlotta:[43,44,12,23,'38304b 646286 a7accb dce2f2 fffdfa'],
    changli:[43,44,12,23,'682844 b84b58 e78279 ffb7a2 fff4e9','tail'],
    suoming:[43,45,11,14,'400e28 7d142f bb2735 e9534b ffab7d','twin'],
    roccia:[43,43,11,24,'262052 423d84 6463b6 95a6eb ffd3f4','twin'],
    lupa:[43,44,12,23,'4e1534 92244c d94c70 fa819d ffd8d9','twin'],
    galbrena:[43,45,12,17,'202146 344896 8d9bce cbd7f5 fffbff'],
    lucy:[43,44,11,13,'393556 766a9f bcaddd eed8f5 fff7ff','crop'],
    furina:[44,44,12,16,'1f275b 45599a 92b0da d6e7ff ffffff','hat']
  };
  function sheet(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
  const phases=16;
  const swatches={gothic_katana:'#f4cc8c',shore_cyan:'#71fcff',inari_crimson:'#ff677b',lily_rapier:'#e4d9ff'};
  const hex=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c:null;
  const accent=(hero,actor)=>hex(hero.col)||hex(actor?.colors?.[0])||'#91d9ed';
  // Sample once on the tiny idle sheet. Cross-origin sprites can still use
  // their declared colours without a readback from the battle canvas.
  function crownTint(g,cx,cy){
    if(!g?.getImageData)return;
    let rgba;
    try{rgba=g.getImageData(28+cx-10,cy-20,18,8).data}
    catch(error){if(error.name==='SecurityError')return;throw error}
    const samples=[];
    for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>200)samples.push([rgba[i],rgba[i+1],rgba[i+2]]);
    if(samples.length<=24)return;
    samples.sort((a,b)=>a[1]-b[1]);
    return samples[Math.floor(samples.length*.58)];
  }
  function customFit(g,head,color){
    const [x,y]=Array.isArray(head)?head:[];
    // Some sheets report the centre of the face, others the neck. Keep the
    // parting above the brow and allow only small corrections in this frame.
    const offset=(v,centre)=>Number.isFinite(v)?Math.round(Math.max(-2,Math.min(2,(v-centre)*.5))):0;
    const cx=43+offset(x,40),cy=43+offset(y,45);
    const tint=crownTint(g,cx,cy)||[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
    const tone=(target,t)=>target.map((n,k)=>Math.round(lerp(tint[k],n,t)).toString(16).padStart(2,'0')).join('');
    return [cx,cy,13,17,[
      tone([10,10,28],.9),tone([19,19,41],.63),tone([36,34,59],.16),
      tone([232,237,255],.22),tone([255,251,250],.55)
    ].join(' '),'custom'];
  }
  // Freeze the original idle cell once per actor/skin. The sprite and all
  // moving layers share this coordinate system, including a custom head pivot.
  function rigFor(actor,hero,skin){
    const source=sheet(132,100),g=source.getContext('2d'),col=accent(hero,actor);
    g.translate(28,0);
    const pose=actor?.draw?.(g,0,0,{x:40,y:84,height:72,facing:1,weaponSkin:skin,effects:false});
    const fit=Object.hasOwn(fittings,hero.id)?fittings[hero.id]:customFit(actor?.draw?g:null,pose?.head,hex(actor?.colors?.[1])||col);
    const colors=fit[4].split(' ').map(x=>'#'+x);
    return {source,fit,colors,actor,id:hero.id,cls:hero.cls,col,skin,frames:[]};
  }
  function shoulder(rig,phase){
    const c=sheet(132,100),g=c.getContext('2d');
    const {source,actor,id,cls,col,skin,fit,colors}=rig;
    const [cx,cy,r,len,,style]=fit,[ink,dark,base,light,shine]=colors;
    const angle=phase*TAU/phases;
    const breeze=lag=>.78*Math.sin(angle-lag)+.22*Math.sin(2*angle-.7-lag*1.6);
    const hood=style==='hood',long=len>20,scarf=cls==='swift'||cls==='concert';
    const hat=style==='hat'||['hutao','anna','cinderella'].includes(id);
    g.drawImage(source,0,0);
    g.translate(28,0);
    const poly=(color,coords)=>{
      // Pixel-centre scan conversion avoids filtered seams at high magnification.
      let top=Infinity,bottom=-Infinity;
      for(let i=1;i<coords.length;i+=2){top=Math.min(top,coords[i]);bottom=Math.max(bottom,coords[i])}
      const nodes=[];
      g.fillStyle=color;
      for(let y=Math.ceil(top);y<bottom;y++){
        nodes.length=0;
        for(let i=0,j=coords.length-2;i<coords.length;j=i,i+=2){
          const a=coords[i+1],b=coords[j+1];
          if((a<=y&&b>y)||(a>y&&b<=y))nodes.push(lerp(coords[i],coords[j],(y-a)/(b-a)));
        }
        nodes.sort((a,b)=>a-b);
        for(let i=1;i<nodes.length;i+=2)g.fillRect(Math.round(nodes[i-1]),y,Math.max(1,Math.round(nodes[i])-Math.round(nodes[i-1])),1);
      }
    };
    // An unloaded/custom actor can still occupy its slot with a cloaked figure.
    if(!actor?.draw){
      for(const x of [33,44]){
        poly('#10152b',[x-2,67,x+4,69,x+3,80,x+6,82,x+6,84,x-2,84]);
        poly('#333450',[x,70,x+3,71,x+2,80,x+5,82,x-1,82]);
        poly(light,[x-1,75,x+3,74,x+3,76,x-1,77]);
        poly('#8ba5bf',[x+1,79,x+3,79,x+4,82,x+2,81]);
      }
      poly('#11182e',[32,47,49,47,57,63,54,67,50,65,51,73,38,75,25,72]);
      poly('#383a56',[33,50,46,50,49,72,40,71,26,71]);
      poly(col,[27,69,39,71,50,68,49,70,39,73,27,71]);
      g.save();g.translate(cx,cy);
      poly(ink,[-15,6,-17,-9,-13,-17,-7,-21,3,-22,12,-18,15,-10,14,4,8,10,-10,11]);
      poly(dark,[-14,5,-16,-9,-11,-17,-4,-20,4,-21,10,-18,14,-10,13,4,6,8,-11,10]);
      poly(base,[-13,0,-15,-8,-10,-17,-4,-20,4,-20,10,-17,13,-10,11,1,3,6]);
      poly(light,[-14,-9,-9,-17,-3,-19,5,-19,10,-16,12,-11,6,-15,1,-16,-7,-13,-6,-16]);
      poly(shine,[-10,-15,-6,-18,0,-18,-4,-16,-5,-17]);
      // Complete only the missing crown. A provided sheet owns its accessories.
      if(id==='hsin'){
        for(const direction of [-1,1]){
          g.save();g.scale(direction,1);
          poly(ink,[5,-18,15,-30,17,-18,14,-10]);
          poly(shine,[6,-18,14,-27,16,-18,13,-12]);
          poly(dark,[8,-18,14,-25,13,-15]);
          poly(light,[4,-17,9,-19,14,-15,10,-13]);
          g.restore();
        }
      }
      if(id==='suoming'||id==='lynae'||style==='tail'){
        const knots=id==='suoming'?[-14,13]:[id==='lynae'?-12:5];
        for(const x of knots){
          const y=id==='suoming'?-14:-20;
          g.save();g.translate(x,y);
          poly(ink,[-6,2,-6,-3,-2,-7,4,-6,7,-1,6,3,1,6,-4,5]);
          poly(base,[-5,2,-5,-3,0,-6,4,-5,6,0,4,4,-2,5]);
          poly(light,[-5,1,-3,-4,1,-5,5,-2,0,-3,-2,0,2,3,-2,2]);
          poly(dark,[1,-2,4,-2,5,1,1,5,-3,3,2,3]);
          poly('#f1c788',[-5,3,-2,4,5,2,4,4,-2,5]);
          g.restore();
        }
      }
      if(hat){
        const brim=id==='phoebe'?shine:ink;
        poly(ink,[-21,-23,-14,-24,-10,-28,1,-27,7,-22,19,-15,15,-13,-3,-17,-18,-20]);
        poly(brim,[-20,-23,-12,-23,-9,-27,0,-26,6,-21,17,-15,7,-17,-15,-21]);
        poly('#455191',[-13,-24,3,-21,11,-17,-4,-21,-13,-22]);
        poly('#ffdf97',[6,-21,9,-22,10,-19,7,-18]);
      }
      g.restore();
    }
    // The collar is fixed. Heavier folds lag a gust and lift only at the free corner.
    const hx=cx-3,dy=hood?51:cy+8;
    const lx=Math.round(cx-(long?32:23)+3.5*breeze(1.2)),hem=Math.round(75+2.2*breeze(1.92));
    const fold=Math.round(26+1.4*breeze(.57));
    poly('#11152b',[hx-6,dy,hx+7,dy-2,45,63,49,70,37,72,fold,70,lx-2,hem+1,lx+9,66,29,59]);
    poly(dark,[hx-6,dy,hx+5,dy,43,63,47,69,34,70,fold,68,lx+1,hem-1,30,60]);
    poly(base,[hx-3,dy+2,36,63,fold,67,lx+1,hem-1,lx+13,64]);
    poly(ink,[hx-3,dy+2,33,64,lx+7,hem-5,fold,65]);
    poly(light,[hx+3,dy,43,57,38,65,fold,69,34,62]);
    poly('#ffe2a9',[41,63,46,68,45,69,40,66,32,69,fold,69,31,68]);
    poly(shine,[lx+3,hem-3,fold+1,67,fold,68,lx+2,hem-1]);
    if(scarf){
      const mid=53+Math.round(breeze(.48)*1.4),end=51+Math.round(breeze(1.52)*3.4);
      poly(ink,[38,55,26,56,18,mid-2,8,end-1,9,end+2,17,mid+2,28,62,36,61]);
      poly(col,[37,56,27,57,18,mid-1,10,end,11,end+1,18,mid+1,27,60,34,60]);
      poly(shine,[33,57,26,58,18,mid,29,58]);
    }else if(!long){
      poly(ink,[36,55,45,55,42,67,37,69,31,65,29,57]);
      poly(dark,[35,56,43,56,41,67,37,68,32,65]);
      poly(col,[35,60,40,58,36,64,32,60]);
    }
    poly('#141930',[46,59,48,56,55,61,54,65,51,65]);
    poly(col,[47,59,49,58,54,62,52,63]);
    if(skin!=='none'){
      const edge=Object.hasOwn(swatches,skin)?swatches[skin]:col;
      const start=54,dy=64;
      g.save();g.translate(start,dy);
      poly('#101b35',[-5,2,2,-4,9,-2,22,0,29,5,12,5,3,3,-3,5]);
      poly('#385279',[3,-2,23,1,28,4,6,3]);
      poly(edge,[5,1,26,3,28,4,4,3]);
      poly('#fff6d7',[6,0,21,1,25,3,7,2]);
      poly('#f9cc81',[4,-5,7,-3,4,1,6,7,2,5,1,-2]);
      poly('#152547',[0,-2,4,0,3,3,-1,2]);poly(edge,[2,-1,4,1,2,3,0,1]);
      g.restore();
    }
    g.save();g.translate(cx,cy);
    // Crown and locks at a three-quarter angle, pulled to the near shoulder.
    if(hood){
      // Turn the opening away from the camera without replacing the outer hood.
      const tail=Math.round(breeze(1.1)*2.6);
      poly(ink,[-r,-5,-4,-11,4,-13,10,-10,r,-3,r,6,8,11,1,15,-9,11,-r,6]);
      poly(base,[-r,-6,-6,-11,3,-13,9,-10,r-1,-4,r-1,5,6,10,1,12,-10,9,-r,4]);
      poly(dark,[-r,-5,-8,1,0,5,-4,1,5,4,11,-2,11,6,3,12,-10,9,-r,4]);
      poly(base,[-15,-11,-9,-17,0,-17,8,-14,11,-8,8,5,-6,5,-15,0]);
      poly(dark,[-14,-10,-9,-16,-3,-17,-9,-13,-11,-5,-9,3,-4,8,-11,6,-15,0]);
      poly(light,[-12,-11,-6,-16,1,-16,8,-13,10,-9,4,-13,-2,-14,-8,-13]);
      poly(dark,[-3,-16,-2,-10,0,-4,0,3,2,8,-1,5,-2,-4,-4,-11]);
      poly(light,[-2,-13,1,-7,2,1,1,4,0,-5]);
      poly(dark,[12,-6,12,4,6,9,2,8,6,6,8,1,7,5,10,1]);
      poly(light,[-12,1,-8,4,-4,4,-8,6,-11,4]);
      poly(shine,[6,-13,9,-11,10,-8,8,-10]);
      poly(ink,[-11,7,-3,9,3,8,9,5,4,11,8,17,4,23,-5+tail,len,-10,17]);
      poly(base,[-10,8,-1,11,7,7,3,12,6,17,-3+tail,len-2,-9,16]);
      poly(dark,[-9,10,-1,13,4,11,0,16,-4+tail,len-2,-7,16]);
      poly(light,[-12,5,-4,8,5,7,2,9,-5,10,-11,8]);
      poly(col,[-3,12,0,14,-3,17,-5,14]);
      g.restore();return c;
    }
    const crop=style==='crop'||['rover-male','rover-female','cinderella','sigrika','silver-wolf','aya'].includes(id);
    const twin=style==='twin'||['aemeath','denia','iuno','hutao','anna','lucielle'].includes(id);
    if(style==='custom'){
      poly(dark,[-14,-5,-10,-13,0,-16,9,-14,14,-8,14,0,9,7,-9,7]);
      poly(base,[-13,-6,-9,-13,0,-15,8,-13,12,-9,13,-2,5,3,-9,3]);
    }
    if(hat)poly(dark,[-10,-8,-7,-13,2,-14,9,-11,11,-6,1,-2]);
    poly(ink,[-r-3,-4,-r+3,-11,3,-11,r-2,-8,r+1,-4,r,4,r-3,8,5,10,0,14,-r,12,-r-3,6]);
    poly(dark,[-r-2,-4,-r+3,-10,4,-10,r-2,-7,r,-2,r-1,5,r-4,8,1,12,-r,10]);
    poly(base,[-r-2,-4,-r+2,-10,3,-10,r-3,-7,r-1,-2,r-3,3,5,9,0,6,-8,8,-r-1,4]);
    const lock=(x,y,w,drop,k,tone,glint)=>{
      // The first four rows stay buried in the crown. The bend leads the tip
      // and long locks travel farther than the short strands at the nape.
      const lag=.74+(x+r)*.027,travel=.65+2.55*clamp((drop-8)/18);
      const mid=y+Math.max(5,Math.round(drop*.49)),bot=y+Math.round(drop);
      const bend=x+Math.round(k*.34+travel*.38*breeze(lag-.62));
      const tip=x+k+Math.round(travel*breeze(lag));
      g.globalAlpha=.28;
      poly('#080e23',[bend-w,mid,bend+w,mid,tip+w+2,bot-3,tip+1,bot+1,tip-w+1,bot-3]);
      g.globalAlpha=1;
      poly(ink,[x-w,y,x+w,y,bend+w,mid,tip+w,bot-4,tip,bot,tip-w,bot-5,bend-w,mid]);
      poly(tone,[x-w+1,y-1,x+w-1,y-1,bend+w-1,mid,tip+w-1,bot-4,tip,bot-1,tip-w+1,bot-5,bend-w+1,mid]);
      poly(glint,[x-w+1,y-1,x+1,y-2,bend,mid-1,tip-1,bot-4,bend-w+1,mid]);
      if(drop>15){
        g.globalAlpha=.43;
        poly(shine,[bend-w+1,mid-2,bend-w+2,mid,tip-1,bot-5,tip-w+1,bot-6]);
        g.globalAlpha=1;
      }
    };
    if(twin){
      const streak=id==='roccia'?'#f193c3':light;
      lock(-r,0,4,len+3,-6,dark,base);lock(-r,1,4,len-3,-3,base,streak);
      lock(-6,1,5,14,-5,base,light);lock(1,0,6,15,-3,dark,base);
      lock(7,0,5,11,0,base,light);lock(r-2,0,4,len+1,3,dark,base);lock(r-1,0,3,len-2,2,base,streak);
      for(const xx of [-r+1,r-1]){
        poly(ink,[xx-4,2,xx+4,1,xx+2,6,xx-2,6]);
        poly(id==='jinhsi'?'#f1cb8d':col,[xx-3,3,xx+3,2,xx+1,5,xx-3,4]);
      }
    }else if(crop){
      for(let j=0;j<6;j++){
        lock(-r+1+4*j,-1,4,10+(j%3)*2,j-5,j%2?dark:base,j%2?base:light);
      }
      if(id==='lucy')lock(r-1,0,3,20,-3,'#6ebdcc','#bcf7ec');
    }else{
      lock(-r+2,0,4,len-3,-6,dark,base);
      lock(-6,1,5,len+1,-6,base,light);
      lock(0,0,5,len-1,-5,dark,base);
      lock(6,-1,5,Math.max(11,len*.85),-3,base,light);
      lock(r-2,-3,3,13,-1,dark,base);
    }
    poly(base,[-r-1,-5,-r+3,-10,4,-10,r-2,-6,r-1,-2,9,3,5,4,2,2,-3,6,-7,4,-10,5,-r,1]);
    poly(light,[-r-1,-5,-8,-10,4,-10,r-3,-7,10,-3,7,-1,5,-5,4,0,0,2,0,-3,-6,1,-10,2,-8,-4,-r-1,-1]);
    poly(shine,[-10,-6,-6,-9,2,-10,7,-8,6,-6,3,-7,-1,-5,1,-8,-5,-5,-5,-7]);
    poly(light,[10,-6,r,-3,r-1,3,10,6,11,1]);
    poly(dark,[-11,-1,-8,1,-11,5,-12,10,-13,4]);
    poly(light,[-6,0,-3,-1,-5,4,-10,9,-8,5]);
    poly(shine,[-6,2,-5,2,-7,5,-8,5]);
    poly(base,[8,-6,10,-2,8,4,8,0,5,3]);
    poly(dark,[4,-2,5,2,0,8,2,3]);
    poly(shine,[5,-6,9,-5,9,-4,7,-4]);
    // Thread the parting into the original crown, keeping hats and ears outside the silhouette.
    if(!hat){
      poly(base,[-10,-8,-7,-13,-3,-14,-5,-10,2,-14,3,-11,7,-13,10,-6]);
      poly(light,[-10,-8,-6,-13,-6,-9,1,-13,2,-9,6,-12,8,-7,6,-9,4,-6,0,-7,-5,-6]);
      poly(shine,[-7,-7,-4,-9,1,-10,-1,-8,3,-8,-2,-6,-3,-7]);
      poly(base,[-8,-9,-6,-11,-8,-6,-13,-2,-12,-5]);
    }
    if(id==='shorekeeper'){
      poly('#35477a',[-13,2,-14,-5,-9,-9,-3,-10,-8,-8,-12,-4]);
      poly(shine,[-14,-1,-14,-5,-9,-10,-3,-10,-8,-8,-12,-4]);
      poly(shine,[-11,5,-7,7,-4,4,-6,8,-11,7]);
    }
    // A tide emblem holds the back ribbon below the hairline.
    if(style==='tail'){
      lock(-6,-6,6,len+4,-9,base,light);
      lock(-3,-6,4,len+1,-7,dark,base);
      poly(ink,[-11,-7,-6,-4,1,-7,-1,-2,-8,0]);
      poly(col,[-10,-6,-6,-4,0,-6,-2,-3,-8,-2]);
      poly(shine,[-6,-5,-4,-4,-6,-2,-7,-4]);
    }else if(len>14&&!twin){
      const pin=-6+Math.round(.65*breeze(.45));
      poly(ink,[pin-8,8,pin,11,pin+8,7,pin+5,14,pin,15,pin-5,14]);
      poly(col,[pin-6,9,pin,12,pin+6,9,pin+4,13,pin-1,14,pin-4,13]);
      poly('#fff2ba',[pin,9,pin+2,12,pin,16,pin-2,12]);
    }
    g.restore();return c;
  }
  function create(cv,o){
    let ctx=cv.getContext('2d',{alpha:false}),cinema,shadow;
    const poses=new Map();
    let W=0,H=0,pan=0;
    function release(rig){
      rig.source.width=1;
      for(const frame of rig.frames)if(frame)frame.width=1;
      rig.frames.length=0;
    }
    function back(unit,t){
      const {hero,slot}=unit,actor=o.actors.get(hero.id);
      let rig=poses.get(slot);
      if(!rig||rig.actor!==actor||rig.id!==hero.id||rig.cls!==hero.cls||rig.skin!==o.skin||rig.col!==accent(hero,actor)){
        if(rig)release(rig);
        rig=rigFor(actor,hero,o.skin);
        poses.set(slot,rig);
      }
      const phase=(Math.floor(t*8)+(slot??0)*5)&(phases-1);
      return rig.frames[phase]??=shoulder(rig,phase);
    }
    function resize(){
      if(!ctx)return;
      W=cv.clientWidth;H=cv.clientHeight;
      if(!W||!H)return;
      const dpr=Math.min(window.devicePixelRatio||1,2);
      const width=Math.round(W*dpr),height=Math.round(H*dpr);
      if(cv.width!==width||cv.height!==height){
        cv.width=width;cv.height=height;
        if(cinema){cinema.width=1;cinema=null}
      }
      ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    function dispose(){
      for(const rig of poses.values())release(rig);
      poses.clear();
      if(cinema)cinema.width=1;
      W=H=0;ctx=cinema=shadow=cv=o=null;
    }
    function ring(x,y,r,t,tint,gold=false){
      ctx.save();ctx.translate(x,y);ctx.scale(1,.21);
      ctx.rotate(t*.22);ctx.strokeStyle=tint;ctx.fillStyle=tint+'21';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();ctx.stroke();
      ctx.setLineDash(gold?[r*.42,r*.105]:[r*.1,r*.05]);ctx.lineWidth=5;
      ctx.beginPath();ctx.arc(0,0,r*.935,0,TAU);ctx.stroke();
      ctx.restore();
    }
    function contactShadow(x,y,h,lift){
      if(!shadow){
        shadow=ctx.createRadialGradient(0,0,0,0,0,1);
        shadow.addColorStop(0,'#020717ea');shadow.addColorStop(.39,'#03091bc2');
        shadow.addColorStop(.72,'#040c203f');shadow.addColorStop(1,'#040c2000');
      }
      const air=clamp(lift/(h*.22));
      ctx.save();ctx.translate(x,y);ctx.scale(h,h);
      ctx.fillStyle=shadow;ctx.globalAlpha*=1-.66*air;
      const shade=(x,y,rx,ry)=>{
        ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.fillRect(-1,-1,2,2);ctx.restore();
      };
      shade(-.032,.005,.28-.055*air,.056);
      ctx.globalAlpha*=1-air;
      shade(-.074,0,.083,.022);shade(.073,0,.083,.022);
      ctx.restore();
    }
    function field(t,dolly,shake,heave){
      ctx.save();
      const dx=W*(-.06-pan*.041-dolly*.047),dy=-H*(.078+.055*dolly);
      ctx.translate(dx+shake*.42,dy+heave*.42);
      o.land(ctx,W*(1.124+.065*dolly),H*(1.09+.08*dolly),2,1,t);
      ctx.restore();
      const shade=ctx.createLinearGradient(0,0,0,H);
      shade.addColorStop(0,'#081c3540');shade.addColorStop(.5,'#175e860a');shade.addColorStop(.9,'#06122985');shade.addColorStop(1,'#05111ef0');
      ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
      // A foreshortened tide dial surrounds the encounter.
      ctx.save();ctx.translate(W*(.58-.043*pan)+shake,H*(.74+.046*dolly)+heave);
      ctx.scale(1+.124*dolly,.235+.042*dolly);
      ctx.lineWidth=1.4;ctx.strokeStyle='#84c5dd47';
      for(const u of [.414,.42,.455,.495]){
        ctx.beginPath();ctx.arc(0,0,W*u,0,TAU);ctx.stroke();
      }
      ctx.rotate(t*.018);
      for(let n=0;n<90;n++){
        ctx.rotate(TAU/90);ctx.fillStyle=n%5?'#a7eaf554':'#ffe4a678';ctx.fillRect(.46*W,0,(n%5?.009:.029)*W,3);
      }
      ctx.restore();
    }
    function spark(x,y,r,k,col,t){
      ctx.save();ctx.translate(x,y);ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=.77*(1-k);ctx.rotate(-.58);
      const light=ctx.createRadialGradient(0,0,0,0,0,r);
      light.addColorStop(0,'#fff5de');light.addColorStop(.18,col+'86');light.addColorStop(.58,col+'22');light.addColorStop(1,col+'00');
      ctx.fillStyle=light;ctx.fillRect(-r,-r,2*r,2*r);
      for(let i=0;i<16;i++){
        ctx.rotate(2.397);const dx=Math.pow(k,.68)*r*(.5+i*.11);
        ctx.fillStyle=i%2?col:'#fff8df';ctx.fillRect(dx,0,r*(i%4===1?.31:.09),2+i%3);
      }
      ctx.scale(1,.08+k*.12);ctx.rotate(t*.012);
      ctx.fillStyle=light;ctx.fillRect(-r*2,-r,r*4,r*2);
      ctx.restore();
    }
    function render(s,focus,a,t=0,dt=0,markers,dirty){
      if(!W||!H)return;
      const still=o.reduce(),u=a?.u??0,src=a?.from,friend=src?.ally;
      if(still)t=0;
      const contact=a?.contact>0&&a.contact<1?a.contact:.5;
      const wind=clamp(u/contact),after=clamp((u-contact)/(1-contact));
      const peak=still?0:smooth(wind*1.35)*(1-smooth(after));
      const dash=still?0:smooth((wind-.34)/.66)*(1-smooth((after-.26)/.74));
      const impact=!still&&o.shake()&&after>0?(1-smooth(after/.36))*Math.min(6,H*.008):0;
      const shake=impact*Math.sin(after*57),heave=impact*.53*Math.sin(after*39);
      const sel=Math.max(s.target??1,0);
      const moving=Math.abs(sel-1-pan)>.001;
      pan=moving?lerp(pan,sel-1,still?1:1-Math.exp(-dt*8)):sel-1;
      const dolly=peak*(friend?.85:.48);
      field(t,dolly,shake,heave);
      const zoom=1+.119*dolly,cam=friend?pan*.143+peak*.26:lerp(pan*.143,-.09,peak);
      const floor=.393;
      // Translate along the view axis before zooming. Near objects respond more
      // to the dolly and impulse, while target markers use the same projection.
      function project(x,z,scale){
        const focal=zoom/(z-.2*dolly),parallax=.48+1.46*focal;
        return {x:W*(.5+(x-cam)*focal)+shake*parallax,y:H*(floor+.94*focal)+heave*parallax,
          h:H*scale*focal,z,worldX:x,scale,lift:0};
      }
      const enemyCoords=[[-.108,4.36,1.01],[.567,3.59,1.13],[1.47,4.19,1.035]];
      const points=new Map(s.enemies.map((e,i)=>[e,project(...enemyCoords[i])]));
      const hero=friend?src:focus||s.party[0];
      const incoming=a&&!friend;
      const allyView=!incoming?0:still?1:smooth(wind*2.5)*(1-smooth((after-.48)/.52));
      for(const p of s.party){
        const near=p===hero;
        const spot=near?[-.498+.1*pan,2.145,1.153]:[-2.06,2.68,1.1];
        // Keep the recipient in the near lane so a partner cannot hide the hit.
        const flank=p===a?.target?[-.395,2.18,.99]:[-.888,2.68,.99];
        points.set(p,project(...spot.map((v,i)=>lerp(v,flank[i],allyView))));
      }
      const hits=a?.hits||[];
      if(a){
        const p=points.get(src),end=points.get(a.target),r=friend?-.107:.128;
        const q=project(lerp(p.worldX,end.worldX+r*end.z,dash),lerp(p.z,end.z-.28,dash),
          friend?lerp(p.scale,1.08,dash):p.scale);
        q.lift=Math.sin(Math.PI*dash)*H*.075;
        q.y-=q.lift;
        points.set(src,q);
        if(!still&&dash>.15&&dash<.98){
          ctx.save();ctx.globalAlpha=.5*dash;ctx.strokeStyle=friend?accent(src.hero,o.actors.get(src.hero.id)):'#ffac79';
          for(let i=0;i<6;i++){
            ctx.lineWidth=i%3+1;
            ctx.beginPath();ctx.moveTo(p.x,p.y-p.h*(.2+i*.079));ctx.lineTo(q.x,q.y-q.h*(.2+i*.08));ctx.stroke();
          }
          ctx.restore();
        }
      }
      for(const v of s.enemies){
        const pt=points.get(v);
        if(v.hp&&v.slot===s.target&&(!a||friend))ring(pt.x,pt.y,pt.h*.46,t,'#ffdf94',true);
        if(!a&&(moving||dirty)&&markers?.[v.slot]){
          const m=markers[v.slot];
          m.style.left=pt.x+'px';m.style.top=(pt.y-pt.h*(v.kind===2?1.145:1.04))+'px';m.style.setProperty('--body',pt.h*1.12+'px');
        }
      }
      for(const [p,d] of [...points.entries()].sort((a,b)=>b[1].z-a[1].z)){
        const hit=hits.some(h=>h.unit===p),attacker=p===src;
        if((!p.hp&&!hit)||d.x<-d.h||p.ally&&p!==hero&&!incoming)continue;
        let {x,y,h}=d;
        ctx.save();
        if(hit){
          if(!p.hp)ctx.globalAlpha=1-smooth(after*1.6);
          if(!still)x+=Math.sin(after*Math.PI)*h*(p.ally?-.07:.06);
        }
        if(p.ally){
          ring(x,y+d.lift,h*.235,t,p.shield?'#ffdd91':'#a5eeff');
          contactShadow(x,y+d.lift,h,d.lift);
          const actor=o.actors.get(p.hero.id);
          if(actor?.draw&&(attacker&&u>.02||allyView>.28)){
            const pose=!attacker?0:a.burst?3:a.cmd==='q'?1:2;
            const motion=actor?.motions?.[pose];
            const contact=motion?.contact||.46, dur=motion?.duration||1;
            const at=attacker?lerp(0,contact,wind)+after*(dur-contact):t;
            actor.draw(ctx,pose,at,{x,y,height:h,facing:1,weaponSkin:o.skin,effects:!still});
          }else{
            const im=back(p,t),size=h/72;
            // Breathe about the foot pivot (68,84), without lifting the boots.
            const breath=still?0:Math.sin(2.12*t+(p.slot??0)*.78)*.008;
            const sy=size*(1+breath);
            ctx.imageSmoothingEnabled=false;
            ctx.drawImage(im,x-68*size,y-84*sy,im.width*size,im.height*sy);
          }
        }else{
          o.enemy(ctx,{x,y,h,kind:p.kind,seed:p.uid,face:-1,broken:p.broken,hurt:hit?Math.max(0,1-after*2.2):0,
            wind:attacker?1-wind:p.charged?.57+.16*Math.sin(t*3):0,swing:attacker?Math.sin(Math.PI*.55*(wind+after)):0},t);
        }
        ctx.restore();
      }
      if(a&&a.burst&&!still&&u<.54){
        const actor=o.actors.get(src.hero.id);
        if(actor?.scene){
          ctx.save();ctx.globalAlpha=smooth(u*14)*(1-smooth((u-.42)/.12));
          if(!cinema||cinema.width!==cv.width||cinema.height!==cv.height)cinema=sheet(cv.width,cv.height);
          actor.scene(cinema.getContext('2d'),3,(actor.motions?.[3]?.duration||4)*u/.62);
          ctx.drawImage(cinema,0,0,W,H);
          ctx.restore();
        }
      }
      for(const hit of hits){
        const {x,y,h}=points.get(hit.unit);
        const col=hit.unit.ally?'#ffa891':hit.broke?'#ffdf85':accent(src.hero,o.actors.get(src.hero.id));
        const k=still?.35:after;
        if(!still)spark(x,y-h*.49,h*.57,after,col,t);
        ctx.save();ctx.translate(x,y-h*.79-H*(.035+.065*k));ctx.globalAlpha=1-smooth((after-.72)/.28);
        ctx.textAlign='center';ctx.lineWidth=5;ctx.lineJoin='round';ctx.strokeStyle='#081022cf';ctx.fillStyle=col;
        ctx.font='italic 900 '+Math.round(H*(hit.broke?.079:.06))+'px Arial';
        const amount=String(hit.amount);ctx.strokeText(amount,0,0);ctx.fillText(amount,0,0);
        const label=hit.broke?'韧性击破':hit.blocked?'护盾抵消 '+hit.blocked:'';
        if(label){ctx.font='bold 16px "Microsoft YaHei UI"';ctx.strokeText(label,0,-H*.068);ctx.fillText(label,0,-H*.068)}
        ctx.restore();
      }
    }
    resize();
    return {render,resize,dispose};
  }
  return {create};
})();
