'use strict';
// Cabinet textures are built only on entry. They are also the source for the accessible list.
// The shelf geometry is shared with hit testing, so a title can never drift from its box.
window.HallArt=(()=>{
  const cols=6, bays=2, size=1320, tall=1100, margin=59;
  const units={cols,bays,size,tall,margin,origin:3.36,pitch:4.55,width:2.5,height:4.4,eye:1.68,focal:.70,end:34.6};
  const paper=(w,h)=>{const b=document.createElement('canvas');b.width=w;b.height=h;return b};
  const load=src=>new Promise(resolve=>{
    if(!src)return resolve(null);const im=new Image();
    im.onload=()=>resolve(im);im.onerror=()=>resolve(null);im.src=src;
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
  async function poster(item,back){
    const c=paper(388,416),p=c.getContext('2d',{alpha:false}),n=item.index,role=item.kind==='role';
    const [a,b,d]=palettes[(n*7+Math.floor(n/12)*3)%palettes.length];
    const src=role?await TideViews.portrait(item.entry).catch(()=>''):item.poster||'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(item.art.replace(/^<svg\b[^>]*>/i, tag => tag.replace(/\s+(?:xmlns|width|height)="[^"]*"/gi, '')).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="720" height="450" '));
    const im=await load(src);
    fill(p,linear(p,0,0,220,395,a,b,d),0,0,388,416);
    p.globalAlpha=.55;cover(p,back[n%4],0,0,388,416,(n%5)*.25);p.globalAlpha=1;
    if(role){
      p.save();p.translate(194,201);p.rotate(-.32);
      p.strokeStyle='#fff6cdaf';p.lineWidth=3;
      for(let i=0;i<3;i++){p.beginPath();p.arc(0,0,137+9*i,-.42+i,5+i);p.stroke()}
      fill(p,linear(p,-240,0,240,0,a+'10',b+'a6',a+'20'),-242,-81,484,162);
      for(let j=-1;j<=1;j+=2)fill(p,'#ffffff99',-232,j*88,464,1.5);
      p.restore();
      p.fillStyle='#fffff7be';p.font='italic bold 55px Georgia';p.textAlign='center';
      p.fillText(item.entry.nameEn||'',194,70,352);
      p.shadowColor=d;p.shadowBlur=13;p.shadowOffsetY=10;
      if(im)p.drawImage(im,9,11,370,370);
      p.shadowBlur=0;p.shadowOffsetY=0;
    }else{
      p.save();p.globalAlpha=.97;cover(p,im,0,-7,388,392,item.poster?.85:.49);p.restore();
      p.save();p.globalCompositeOperation='overlay';fill(p,linear(p,0,0,300,200,b+'bc',a+'bd'),0,0,388,416);p.restore();
    }
    fill(p,linear(p,0,219,0,416,'#01040900',d+'64',d),0,220,388,196);
    p.textAlign='center';p.fillStyle=n%3===0?'#fff3ba':'#fffefa';
    p.shadowColor='#100b25';p.shadowBlur=9;
    p.font=(n%3===1?'italic 900 63px "Microsoft YaHei"':'900 73px SimSun,serif');
    p.fillText(item.name,194,356,349);p.shadowBlur=0;
    p.font='bold 15px Georgia';p.letterSpacing='4px';p.fillStyle='#fff1ce';
    p.fillText((role?'BLACK SHORES':item.kind==='action'?'TIDAL ARENA':item.kind==='studio3d'?'3D STUDIO':'ATELIER')+'   /   '+String(n+1).padStart(2,'0'),194,392,340);
    rect(p,'#ffedb69c',10,10,368,396,1.6);
    fill(p,linear(p,0,0,26,0,'#100911cc','#f7f8ff77','#37253329','#ffffff00'),0,0,26,416);
    return c;
  }
  const brass=['#483526','#bd9054','#ffe5a2','#9d7042','#3b2217'];
  function wood(p,x,y,w,h,v,rand){
    fill(p,linear(p,x,y,x+(v?w:0),y+(v?0:h),'#241616','#553329','#3b211c','#241718'),x,y,w,h);
    for(let i=0;i<(v?w:h)*.7;i++){
      const t=rand(),col=i%2?'#d89e7715':'#14090c3e';
      fill(p,col,x+(v?w*t:0),y+(v?0:h*t),v?rand()*1.4:w,v?h:rand()*1.5);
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
      const color=rand()>.65?'#d0a8728f':'#af835a54';
      for(const u of [.10,.13,.19,.76,.9,.94])fill(p,color,start+2,by+u*bh,bw-5,1.8);
      if(++k%3!==2)rect(p,color,start+bw*.26,by+bh*.27,bw*.48,bh*.32);
      if(rand()>.3)fill(p,color,start+bw*.45,by+bh*.35,2,bh*.16);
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
  function frame(side,arr){
    const box=paper(size*bays,tall),p=box.getContext('2d',{alpha:false}),rand=random(591+side);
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
      fill(p,'#2c1816',X-5,y-3,w+10,h+6);
      p.drawImage(arr[j],X,y,w,h);
      fill(p,linear(p,X,0,X+10,0,'#e5b28799','#22121332'),X-4,y,7,h);
    }
    for(let i=0;i<bays;i++){
      const x=i*size;
      for(let row=0;row<3;row++){
        const y=458+row*155;
        p.shadowColor='#ffad34';p.shadowBlur=13;
        fill(p,'#ffe496',x+33,y-5,size-66,6);fill(p,'#fffbdc',x+33,y-4,size-66,3);
        p.shadowBlur=0;
        fill(p,linear(p,0,y,0,y+72,'#ffbb646b','#ebb2660a','#ffaa0000'),x+36,y,size-72,72);
      }
      for(let sx of [x,x+size-51]){
        wood(p,sx,0,51,tall,true,rand);
        fill(p,linear(p,sx,0,sx+8,0,...brass),sx+2,0,6,tall);
        rect(p,'#ba7b4d9a',sx+15,83,25,902,1.7);
        for(let y of [35,406,923,1033]){
          wood(p,sx,y,51,34,false,rand);fill(p,linear(p,0,y+6,0,y+14,...brass),sx,y+6,51,8);
        }
      }
      wood(p,x,0,size,31,false,rand);
      fill(p,'#ffffd7',x,26,size,3);fill(p,'#ffe49b',x,402,size,4);
    }
    return box;
  }
  function windowEnd(sky){
    const b=paper(1024,896),p=b.getContext('2d'),r=random(244);
    fill(p,'#423537',0,0,1024,896);
    for(let i=0;i<9;i++)wood(p,114*i,0,114,896,true,r);
    const glass=new Path2D();glass.moveTo(100,818);glass.lineTo(100,476);glass.arc(512,476,412,Math.PI,2*Math.PI);glass.lineTo(924,818);glass.closePath();
    p.lineWidth=44;p.strokeStyle='#241918';p.stroke(glass);p.lineWidth=12;p.strokeStyle='#deae6e';p.stroke(glass);
    p.save();p.clip(glass);fill(p,'#add9ff',0,0,1024,896);
    cover(p,sky,0,-20,1024,900);
    fill(p,linear(p,0,0,0,864,'#83c5ffe6','#b2e0ff7a','#4464a060'),0,0,1024,896);
    p.globalCompositeOperation='screen';aura(p,520,435,466,'#9bbdffac');p.globalCompositeOperation='source-over';
    const iron='#28273a';
    for(let x=0;x<5;x++)fill(p,iron,512+(x-2)*137-6,476,12,378);
    for(let y of [469,485,707,799])fill(p,iron,78,y,854,11);
    p.lineWidth=10;p.strokeStyle=iron;
    for(let i=1;i<=7;i++){
      const phi=i*Math.PI/8;
      p.beginPath();p.moveTo(512,476);p.lineTo(512+430*Math.cos(phi),476-430*Math.sin(phi));p.stroke();
    }
    for(let R of [139,381]){p.beginPath();p.arc(512,476,R,Math.PI,Math.PI*2);p.stroke()}
    p.restore();wood(p,55,818,914,40,false,r);return b;
  }
  function noise(){
    const b=paper(512,512),p=b.getContext('2d'),r=random(432);
    const tile=paper(512,512),ctx=tile.getContext('2d');
    p.fillStyle='#808080';p.fillRect(0,0,512,512);
    for(const scale of [8,16,32,64,128,256,512]){
      const data=ctx.createImageData(scale,scale);
      for(let i=0;i<data.data.length;i+=4){
        data.data[i]=r()*255;data.data[i+1]=r()*255;data.data[i+2]=r()*255;data.data[i+3]=255;
      }
      ctx.putImageData(data,0,0);p.globalAlpha=scale>48?.17:.33;
      p.drawImage(tile,0,0,scale,scale,0,0,512,512);
    }
    return b;
  }
  async function prepare(items,signal){
    const back=await Promise.all(['shores.png','mist.webp','rinascita.jpg','beacon.png'].map(f=>load('../vendor/scenes/'+f)));
    if(signal.aborted)return;
    let i=0;
    const all=[];
    await Promise.all(Array.from({length:5},async()=>{
      while(i<items.length&&!signal.aborted){
        const j=i++;all[j]=await poster(items[j],back);
      }
    }));
    if(signal.aborted)return;
    return {all,textures:[frame(0,all),frame(1,all),windowEnd(back[0]),noise()]};
  }
  return {units,slot,prepare,indexFor};
})();
