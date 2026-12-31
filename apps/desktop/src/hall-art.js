'use strict';
// Cabinet textures are built only on entry. They are also the source for the accessible list.
// The shelf geometry is shared with hit testing, so a title can never drift from its box.
window.HallArt=(()=>{
  const cols=6, bays=2, size=1320, tall=1100, margin=59;
  // Finish on a mullion, two complete runs of the catalogue from the entrance.
  const units={cols,bays,size,tall,margin,origin:3.36,pitch:4.55,width:2.5,height:4.4,eye:1.68,focal:.70,end:21.56,
    pier:.157,relief:.105};
  const paper=(w,h)=>{const b=document.createElement('canvas');b.width=w;b.height=h;return b};
  // All of these surfaces are read back by drawImage/texImage2D. Avoid a GPU round trip per cover.
  const paint=b=>b.getContext('2d',{alpha:false,willReadFrequently:true});
  const load=(src,signal)=>new Promise(resolve=>{
    if(!src||signal.aborted)return resolve(null);
    const im=new Image();
    function finish(result){
      signal.removeEventListener('abort',cancel);im.onload=im.onerror=null;resolve(result);
    }
    function cancel(){finish(null);im.removeAttribute('src')}
    signal.addEventListener('abort',cancel,{once:true});
    im.onload=()=>finish(im);im.onerror=()=>finish(null);im.src=src;
  });
  function random(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
  function fill(p,c,x,y,w,h){p.fillStyle=c;p.fillRect(x,y,w,h)}
  function linear(p,x,y,X,Y,...stops){
    const g=p.createLinearGradient(x,y,X,Y);
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g;
  }
  function rect(p,c,x,y,w,h,b=1){p.strokeStyle=c;p.lineWidth=b;p.strokeRect(x,y,w,h)}
  function aura(p,x,y,r,tone){
    const g=p.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,tone);g.addColorStop(1,'transparent');fill(p,g,x-r,y-r,2*r,2*r);
  }
  function star(p,x,y,r,color){
    p.beginPath();p.moveTo(x,y-r);
    for(const [a,b] of [[.18,-.18],[.78,0],[.18,.18],[0,1],[-.18,.18],[-.78,0],[-.18,-.18]])
      p.lineTo(x+a*r,y+b*r);
    p.closePath();p.fillStyle=color;p.fill();
  }
  function cover(p,im,x,y,w,h,anchor=.5){
    if(!im||!im.width)return;
    const s=Math.max(w/im.width,h/im.height);
    p.drawImage(im,(im.width-w/s)*anchor,(im.height-h/s)*.5,w/s,h/s,x,y,w,h);
  }
  const palettes=[
    ['#c94323','#ffd764','#421430'],['#165d8b','#9eeaff','#121945'],['#723a87','#fac3df','#3d154c'],
    ['#384350','#f6c37e','#2e1820'],['#0b716b','#b8ead5','#042235'],['#994049','#ffcba8','#320e29'],
    ['#2b4072','#81a6ff','#211141'],['#8b661e','#feecab','#482422'],['#4272aa','#f9e8cf','#1f3257'],
    ['#1e8199','#bbff74','#17364d'],['#5e2994','#c496ff','#211c6d'],['#dc532b','#fff5be','#912131']
  ];
  async function poster(item,back,signal){
    const n=item.index,role=item.kind==='role';
    const [a,b,d]=palettes[(n*7+Math.floor(n/12)*3)%palettes.length];
    const src=role?await TideViews.portrait(item.entry).catch(()=>''):item.poster||'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(item.art.replace(/^<svg\b[^>]*>/i, tag => tag.replace(/\s+(?:xmlns|width|height)="[^"]*"/gi, '')).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="720" height="450" '));
    const im=await load(src,signal);
    if(signal.aborted)return;
    const c=paper(388,416),p=paint(c);
    fill(p,linear(p,0,0,220,395,a,b,d),0,0,388,416);
    p.globalAlpha=.55;cover(p,back[n%4],0,0,388,416,(n%5)*.25);p.globalAlpha=1;
    if(role){
      p.save();p.translate(194,177);p.rotate(-.32);
      aura(p,0,0,196,b+'cd');
      p.strokeStyle='#fff6cdb5';p.lineWidth=2;
      for(const radius of [135,144,170]){
        p.beginPath();p.arc(0,0,radius,0,Math.PI*2);p.stroke();
      }
      for(let i=0;i<36;i++){
        p.rotate(Math.PI/18);
        if(i%9===0)star(p,0,144,17,'#ffefbd');
        else fill(p,'#fff0cbaa',-.9,144,1.8,i%3?5:11);
      }
      p.restore();
      p.shadowColor=d;p.shadowBlur=16;p.shadowOffsetY=10;
      if(im)cover(p,im,30,4,328,328);
      p.shadowBlur=0;p.shadowOffsetY=0;
    }else{
      p.save();p.globalAlpha=.97;cover(p,im,0,-7,388,392,item.poster?.85:.49);p.restore();
      p.save();p.globalCompositeOperation='overlay';fill(p,linear(p,0,0,300,200,b+'55',a+'5a'),0,0,388,416);p.restore();
    }
    // A varnished face, recessed hinge and two rules of stamped foil.
    fill(p,linear(p,30,0,320,416,'#fff6e823','#fffaff04','#fcebd611','#17193305','#070e273d'),0,0,388,416);
    fill(p,linear(p,0,207,0,410,'#080b1800',d+'70','#0e1123ed','#090c18'),0,207,388,209);
    fill(p,linear(p,0,0,31,0,'#0c0710da','#ffffff65','#0f0c2377','#fcf1d62b','#fff6e100'),0,0,31,416);
    const foil=linear(p,0,0,388,416,'#ffeccf','#c9995a','#fff5d9','#b58251','#ffebae');
    rect(p,foil,12,10,365,396,2.6);rect(p,'#fff1cd75',18,16,353,384,1.2);
    for(const x of [24,365])for(const y of [23,393])star(p,x,y,9,foil);
    p.textAlign='center';p.fillStyle='#fff8e8';
    p.shadowColor='#060416';p.shadowBlur=8;p.shadowOffsetY=3;
    p.font='bold '+Math.min(61,Math.floor(329/Math.max(1,[...item.name].length)))+'px SimSun,serif';
    p.fillText(item.name,194,349,333);p.shadowBlur=p.shadowOffsetY=0;
    const collection=role?'RESONATOR':item.kind==='action'?'TIDAL ARENA':item.kind==='studio3d'?'3D STUDIO':'ATELIER';
    p.font='bold 16px Georgia,serif';p.letterSpacing='2.5px';p.fillStyle='#f3d9a5';
    p.fillText(collection+'   /   '+String(n+1).padStart(2,'0'),194,383,262);
    for(const x of [39,331])fill(p,foil,x,377,19,1.8);
    return c;
  }
  const brass=['#493428','#b58a54','#f5d49a','#986c42','#38251c'];
  function wood(p,x,y,w,h,v,rand){
    fill(p,linear(p,x,y,x+(v?w:0),y+(v?0:h),'#241616','#553329','#3b211c','#241718'),x,y,w,h);
    for(let i=0;i<(v?w:h)*.7;i++){
      const t=rand(),col=i%2?'#d89e7715':'#14090c3e';
      const start=t*(v?w:h),bend=(rand()-.5)*Math.min(10,(v?w:h)*.11);
      p.beginPath();p.moveTo(x+(v?start:0),y+(v?0:start));
      p.quadraticCurveTo(x+(v?start+bend:w*.56),y+(v?h*.46:start+bend),x+(v?start:w),y+(v?h:start));
      p.lineWidth=.5+rand()*1.45;p.strokeStyle=col;p.stroke();
    }
    fill(p,'#f6b37a77',x,y,v?1.8:w,v?h:1.8);
    fill(p,'#120d10c0',v?x+w-4:x,v?y:y+h-4,v?4:w,v?h:4);
  }
  function bindings(p,x,y,w,h,rand,small=false){
    const inks=['#432729','#553332','#223038','#634739','#44302a','#24212a','#312a2b','#21352f','#482322'];
    fill(p,'#110e14',x,y,w,h);
    let start=x+1,k=0;
    while(start<x+w-10){
      const bw=Math.min(w+x-start,(small?12:18)+rand()*(small?17:32)),bh=h*(.68+rand()*.32);
      const by=y+h-bh,t=inks[Math.floor(rand()*inks.length)];
      fill(p,linear(p,start,0,start+bw,0,'#100e16',t,t,'#170f14'),start,by,bw-1,bh);
      fill(p,linear(p,start,0,start+bw,0,'#0000','#ffdaa123','#fff2cc09','#07071760'),start,by+1,bw-1,bh-1);
      const color=rand()>.65?'#d0a8728f':'#af835a54';
      for(const u of [.10,.13,.19,.76,.9,.94])fill(p,color,start+2,by+u*bh,bw-5,1.8);
      if(++k%3!==2)rect(p,color,start+bw*.26,by+bh*.27,bw*.48,bh*.32);
      if(rand()>.3)star(p,start+bw*.5,by+bh*.425,Math.min(10,bw*.24),color);
      if(bw>23){
        fill(p,'#0e0c154d',start+3,by+bh*.62,bw-6,bh*.11);
        for(const u of [.64,.68,.71])fill(p,color,start+bw*.24,by+u*bh,bw*.52,1);
      }
      start+=bw;
    }
    fill(p,linear(p,0,y,0,y+h,'#0d090bcd','#10080d0d','#160c1400','#10060c55'),x,y,w,h);
  }
  // Alternate framed work and leather bindings in the second bay. This ordering is invertible for picking.
  const order=[1,3,5,7,9,11,13,15,17,0,2,4,6,8,10,12,14,16];
  function indexFor(bay,side,col,row){
    const local=col*3+row;
    return bay*cols*6+(bay?order.indexOf(local):local)*2+side;
  }
  function slot(idx){
    const side=idx%2,bay=Math.floor(idx/(cols*6));
    const local=Math.floor(idx/2)%(cols*3),cell=bay?order[local]:local;
    const col=Math.floor(cell/3),row=cell%3;
    const pitch=(size-2*margin)/cols;
    return {side,bay,col,row,x:(side?cols-1-col:col)*pitch+margin+5,y:462+row*155,w:pitch-10,h:137};
  }
  // Two mirrored half-columns meet across the repeating texture seam.
  function pilaster(p,x,side,rand){
    p.save();p.translate(x,0);p.scale(side,1);
    wood(p,0,0,52,tall,true,rand);
    fill(p,linear(p,0,0,52,0,'#df97642e','#090b1570','#fac88921','#110d17b0'),0,0,52,tall);
    for(const u of [6,19,32]){
      fill(p,linear(p,u,0,u+10,0,'#150e13','#382324','#6b4230','#241718'),u,69,10,953);
      fill(p,'#ecc28152',u+8,76,1,940);
    }
    fill(p,linear(p,43,0,50,0,...brass),43,0,7,tall);
    for(const y of [32,405,923,1026]){
      fill(p,linear(p,0,y,0,y+50,'#100c13','#654231','#32201f','#160f16','#1b101100'),0,y,52,50);
      fill(p,linear(p,0,y+6,0,y+15,...brass),0,y+6,52,9);
      fill(p,'#cd995d',0,y+27,52,2);
    }
    for(const y of [112,369,486,877]){
      fill(p,'#1b1015',0,y-19,14,38);
      star(p,0,y,16,'#c59660');star(p,0,y,9,'#ffecbf');
    }
    p.restore();
  }
  function frame(side,arr){
    const box=paper(size*bays,tall),p=paint(box),rand=random(591+side);
    for(let i=0;i<bays;i++){
      p.save();p.translate(i*size,0);
      fill(p,'#150f13',0,0,size,tall);
      for(const y of [32,230]){
        bindings(p,margin,y,size-2*margin,178,rand);
        wood(p,20,y+178,size-40,21,false,rand);
        fill(p,'#f7c982aa',34,y+181,size-68,2);
      }
      for(let z=1;z<4;z++)wood(p,margin+(size-2*margin)*z/4-8,26,16,380,true,rand);
      wood(p,0,410,size,40,false,rand);
      fill(p,linear(p,0,423,0,435,...brass),20,423,size-40,11);
      wood(p,0,920,size,180,false,rand);
      const ww=(size-2*margin)/3;
      for(let j=0;j<3;j++){
        const x=margin+j*ww;
        fill(p,'#1a1114',x,934,ww-2,126);
        wood(p,x+4,937,ww-10,119,false,rand);
        rect(p,'#ad7356a6',x+15,947,ww-32,98,2);rect(p,'#1a0e0ee0',x+21,952,ww-44,88,5);
        const a=x+ww*.5;fill(p,'#1a0e0b90',a-39,975,82,27);
        fill(p,linear(p,0,964,0,991,...brass),a-32,964,64,27);
        fill(p,'#301a12',a-25,969,50,12);
        fill(p,linear(p,0,978,0,991,...brass),a-42,978,84,13);
      }
      wood(p,0,1065,size,34,false,rand);fill(p,'#ca9663',0,1071,size,2);
      for(let row=0;row<3;row++){
        const y=462+row*155;
        bindings(p,margin,y,size-2*margin,138,rand,true);
        wood(p,29,y-18,size-58,17,false,rand);
        fill(p,'#cf9366',35,y-18,size-70,2);
      }
      p.restore();
    }
    for(let j=side;j<arr.length;j+=2){
      const {x,y,w,h,bay}=slot(j);
      if(bay>=bays)break;
      const X=bay*size+x;
      fill(p,'#120e13',X-5,y-3,w+10,h+6);
      fill(p,linear(p,X-4,0,X+w+4,0,...brass),X-4,y-1,w+8,h+2);
      fill(p,'#20171b',X-2,y,w+4,h);
      p.drawImage(arr[j],X+1,y+1,w-2,h-2);
      fill(p,linear(p,X,0,X+14,0,'#150f19b0','#fff3c332','#22121300'),X,y,14,h);
      fill(p,linear(p,0,y+h-14,0,y+h,'#0c0b0e00','#0b071067'),X,y+h-14,w,14);
    }
    for(let i=0;i<bays;i++){
      const x=i*size;
      for(let row=0;row<3;row++){
        const y=458+row*155;
        fill(p,linear(p,0,y-9,0,y-3,...brass),x+33,y-9,size-66,6);
        fill(p,'#e4b778',x+33,y-4,size-66,3);
        fill(p,linear(p,0,y,0,y+64,'#ffbf622b','#ebb26609','#ffaa0000'),x+36,y,size-72,64);
      }
      pilaster(p,x,1,rand);pilaster(p,x+size,-1,rand);
      wood(p,x,0,size,31,false,rand);
      fill(p,'#ffffd7',x,26,size,3);fill(p,'#ffe49b',x,402,size,4);
    }
    return box;
  }
  function windowEnd(sky){
    const b=paper(1024,896),p=paint(b),r=random(244);
    const arch=new Path2D('M82 850V484a430 430 0 0 1 860 0v366Z');
    const stroke=(path,color,width)=>{p.strokeStyle=color;p.lineWidth=width;p.stroke(path)};
    for(let i=0;i<9;i++)wood(p,114*i,0,114,896,true,r);
    fill(p,linear(p,0,0,0,896,'#08091bad','#1a1d336e','#07091887'),0,0,1024,896);
    const rim=linear(p,0,0,0,855,'#ffe2a6','#8c6245','#ffcf81','#a28056','#eed0a3');
    for(const [w,c] of [[108,'#0b0c16'],[95,'#76543a'],[88,'#19121b'],[76,rim],[66,'#38222a'],[44,'#120f1d'],[20,rim]])stroke(arch,c,w);
    p.save();p.translate(512,484);
    for(let i=0;i<=60;i++){
      if(i%10===0)star(p,-457,0,11,'#f8d5a0');
      else fill(p,'#d5ba8b',-463,-1.25,i%5===0?17:9,2.5);
      p.rotate(Math.PI/60);
    }
    p.restore();
    p.save();p.clip(arch);
    fill(p,linear(p,0,0,0,860,'#0c1844','#3766a6','#c2e9ff','#172d63'),0,0,1024,896);
    cover(p,sky,0,-3,1024,906);
    fill(p,linear(p,0,45,0,832,'#071234b9','#0b288439','#80bee526','#071a4880'),0,0,1024,896);
    p.globalCompositeOperation='screen';
    aura(p,512,585,312,'#81e5ff57');aura(p,512,301,186,'#55bcffad');
    for(let i=0;i<250;i++){
      const x=80+864*r(),y=56+436*r();
      if(i%16===0)star(p,x,y,5+r()*8,'#c5ebff');
      else fill(p,'#dceeffb5',x,y,1+r()*2,2);
    }
    p.globalCompositeOperation='source-over';
    // Leave the middle pane clear so the horizon and the reflected sunrise line up.
    const tracery=new Path2D('M119 848V484a393 393 0 0 1 786 0v364M98 774H926M100 794H924');
    for(const side of [-1,1]){
      for(const dx of [124,274]){
        const x=512+side*dx;
        tracery.moveTo(x,856);tracery.lineTo(x,468);
        tracery.quadraticCurveTo(x,365,512+side*69,316);
      }
      tracery.moveTo(512+side*42,255);tracery.lineTo(512+side*155,102);
      tracery.moveTo(512+side*68,298);tracery.lineTo(512+side*352,298);
    }
    stroke(tracery,'#0c142bdf',13);stroke(tracery,'#958469',3);
    const disc=new Path2D();disc.arc(512,302,67,0,Math.PI*2);
    stroke(disc,'#13203c',16);stroke(disc,'#ffde98',5);
    star(p,512,302,118,'#ffce79');star(p,512,302,83,'#ffffe8');
    p.restore();wood(p,32,850,960,46,false,r);
    fill(p,linear(p,0,849,0,864,...brass),32,849,960,15);return b;
  }
  function noise(){
    const b=paper(512,512),p=paint(b),r=random(432);
    const tile=paper(514,514),ctx=paint(tile);
    p.fillStyle='#808080';p.fillRect(0,0,512,512);
    for(const scale of [8,16,32,64,128,256,512]){
      const data=ctx.createImageData(scale,scale);
      for(let i=0;i<data.data.length;i+=4){
        data.data[i]=r()*255;data.data[i+1]=r()*255;data.data[i+2]=r()*255;data.data[i+3]=255;
      }
      // Wrap a one-texel gutter before upsampling so a reflected rail never jumps at a tile edge.
      ctx.putImageData(data,1,1);
      ctx.drawImage(tile,scale,1,1,scale,0,1,1,scale);
      ctx.drawImage(tile,1,1,1,scale,scale+1,1,1,scale);
      ctx.drawImage(tile,0,scale,scale+2,1,0,0,scale+2,1);
      ctx.drawImage(tile,0,1,scale+2,1,0,scale+1,scale+2,1);
      p.globalAlpha=scale>48?.17:.33;
      const unit=512/scale;
      p.drawImage(tile,0,0,scale+2,scale+2,-unit,-unit,512+2*unit,512+2*unit);
    }
    tile.width=tile.height=0;
    return b;
  }
  async function prepare(items,signal,existing=undefined){
    const scenes=existing?['shores.png']:['shores.png','mist.webp','rinascita.jpg','beacon.png'];
    const back=await Promise.all(scenes.map(f=>load('../vendor/scenes/'+f,signal)));
    if(signal.aborted)return;
    const all=existing||[];
    let i=all.length;
    await Promise.all(Array.from({length:5},async()=>{
      while(i<items.length&&!signal.aborted){
        const j=i++;all[j]=await poster(items[j],back,signal);
      }
    }));
    if(signal.aborted){
      for(const c of all)if(c)c.width=c.height=0;
      return;
    }
    return {all,textures:[frame(0,all),frame(1,all),windowEnd(back[0]),noise()]};
  }
  return {units,slot,prepare,indexFor};
})();
