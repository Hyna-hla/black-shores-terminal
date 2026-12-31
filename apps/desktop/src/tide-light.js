'use strict';
// Diffuse irradiance measured on the unobstructed sky only. No photographic layer.
self.ShoreLight=(()=>{
  const grid=[
    '1a2130 1e2434 212a3c 262f44 2d3951 425576 6a80a7 6e86af 516387 35425c 293348 242c40 212a3d 1d2537 192030 171d2c 141a28',
    '1a202e 1c2333 21283b 283146 2f3d56 435678 657ba2 677da6 4e6186 3c4a66 2d384e 242d41 222a3d 1e2537 191f2f 161d2c 141b28',
    '1a202f 1c2333 222a3d 2b354b 32405a 3f5171 556a91 6a7ca0 4a5d80 3e4d69 323e57 283348 232b3f 1e2536 181f2f 161c2b 131a28',
    '1b2232 1e2434 252d40 2b354b 33405a 3d4c6b 495c7f 5d6f91 495b7d 3f4e6b 35425c 2c364c 242d41 1e2537 181f2e 151c2a 131a28',
    '1d2333 1f2537 262f42 2c364c 35415b 3b4966 425171 4c5b7c 485877 3f4f6c 35415b 2c364c 252e43 1f2639 191f2f 151c2a 131a28',
    '1d2335 1f2739 293146 2e394f 35415b 3b4865 3f4e6d 445472 445371 3e4d69 36425c 2d374c 283044 21283b 1a2130 161c2a 141b29',
    '1f2537 20283b 293247 2f3950 35405a 3a4763 3f4d6b 42516e 414f6c 3e4a65 36425a 2e394e 2a3348 222a3c 1b2232 171e2c 161d2b',
    '20283a 21293d 293248 2e3950 343f59 3a4661 3e4b68 3e4b67 3e4a66 3b4660 323e55 2e384d 2c354a 272e41 202638 1a2131 1a2131',
    '21293d 232b3f 293145 2d374d 333d56 38435d 3d4863 3c4761 3b455f 37415a 313c53 303b53 2c364b 283043 242c3f 1f2638 1c2233',
    '242c40 262e42 2c354a 313a50 353f57 354058 354057 344056 344055 333f54 36415b 343f59 2f3951 2a3349 252d41 202739 1c2233',
    '2a3348 2d374c 343f57 37425c 39455f 354058 354057 344056 344055 333f54 36415b 343f59 2f3951 2a3349 252d41 202739 1c2233'
  ].map(row=>row.split(' ').map(rgb=>[0,2,4].map(c=>parseInt(rgb.slice(c,c+2),16))));
  const mix=(a,b,k)=>a+(b-a)*k;
  const sat=x=>x<0?0:x>1?1:x;
  const cubic=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  const H=grid.length-1,W=grid[0].length-1;
  const smooth=t=>{const u=sat(t);return u*u*(3-2*u)};
  const cover=c=>c.weather==='rain'||c.weather==='storm'?1:c.weather==='snow'?.72:c.weather==='cloudy'?.55:0;
  const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const dither=(x,y)=>(bayer[(y&3)*4+(x&3)]-7.5)/16;
  function sheet(w,h){
    if(typeof document==='undefined')return new OffscreenCanvas(w,h);
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;return canvas;
  }

  // Integrate subpixel stars into the sky at bake time. The catalogue has its own
  // stream and a fixed stride: neither dust resolution nor cloud cover moves a star.
  function stars(p,w,h,cloud,noise){
    let seed=3044729;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const clusters=[[.333,.143],[.447,.257],[.39,.061],[.514,.415],[.182,.301],[.758,.114]];
    const ice=[.68,.83,1],pearl=[.88,.94,1],amber=[1,.79,.52],blue=[.43,.69,1];
    const scale=Math.min(1,w/1110);
    function point(x,y,power,color,bright){
      const ix=Math.floor(x),iy=Math.floor(y),reach=bright?4:1;
      for(let j=Math.max(0,iy-reach);j<=Math.min(h-1,iy+reach);j++){
        const dy=(j-y)**2;
        for(let i=Math.max(0,ix-reach);i<=Math.min(w-1,ix+reach);i++){
          const d=(i-x)**2+dy;
          const flux=power*(1/(1+2.35*d)**2+(bright?.14/(1+.44*d)**2:0));
          if(flux<.55)continue;
          const k=4*(j*w+i);
          for(let ch=0;ch<3;ch++)p[k+ch]+=flux*color[ch]*(1-p[k+ch]/255);
        }
      }
    }
    for(let i=0;i<15700;i++){
      const y=rand()**1.38*.91,spread=rand()+rand()+rand()-1.5;
      const u=rand(),x=i%4?.35+.32*y+spread*(.285-.072*y):u;
      const mag=rand()**8,hue=rand(),gain=.48+.52*rand();
      if(x<0||x>=1)continue;
      const air=1-smooth((y-.28)/.61);
      const transmission=cloud?1-cloud*(.73+.26*smooth((noise(x*12+31,y*7)-.24)*2)):1;
      const power=(12+mag*152+mag**6*138)*gain*air*transmission*scale;
      if(power>1)point(x*w,y*h,power,hue<.14?amber:hue<.53?pearl:ice,mag>.74);
    }
    // Small OB associations sit off the main dust lane, with a sparse blue halo.
    for(const [cx,cy] of clusters)for(let i=0;i<46;i++){
      const a=rand()*Math.PI*2,r=rand()**1.45*28;
      const power=(9+rand()**4*161)*(1-.93*cloud)*scale;
      point(cx*w+Math.cos(a)*r,cy*h+Math.sin(a)*r*.74,power,blue,i<5);
    }
  }

  function galaxy(canvas,cloud,noise){
    const {width:w,height:h}=canvas,g=canvas.getContext('2d');
    const frame=g.createImageData(w,h),p=frame.data;
    const levels=Array.from({length:3},()=>new Float32Array(W+1));
    for(let y=0;y<h;y++){
      const v=y/h,iy=v*H,j=iy|0,air=1-smooth((v-.32)/.57);
      for(let k=0;k<3;k++)for(let x=0;x<=W;x++)levels[k][x]=cubic(
        grid[Math.max(0,j-1)][x][k],grid[j][x][k],grid[j+1][x][k],grid[Math.min(H,j+2)][x][k],iy-j);
      for(let x=0;x<w;x++){
        const u=x/w,ix=u*W,i=ix|0,index=(y*w+x)*4;
        const nx=u*14.2,ny=v*5.64,f=noise(nx,ny),q=noise(nx*2.1+.7*f,ny*2.14+.58*f);
        const axis=u-.35-v*.32+.031*(f-.47)+.019*(q-.5);
        const lane=smooth(1-Math.abs(axis)*4.45)*air;
        let dust=0,core=0,rift=0;
        if(lane>0){
          // Warp the two banks separately. Smaller octaves break up the dust
          // boundary without sharpening the broad sky or the low marine haze.
          const a=nx*3.3+.63*f+.52*q,b=ny*3.7-.53*q+.29*f;
          const n=.32*noise(a,b)+.24*noise(a*2.2,b*2.2)+.19*noise(a*4.7,b*4.7)+
            .13*noise(a*9,b*9)+.08*noise(a*19,b*19)+.04*noise(a*34,b*34);
          const spine=axis+.033*(n-.5)+.018*(q-.5);
          const main=smooth(1-Math.abs(spine+.006)*31),fork=smooth(1-Math.abs(spine-.041+.055*v)*58);
          const clumps=smooth((.73-n)*2.9);
          rift=(main+.56*fork)*clumps*lane;
          dust=((n-.49)*99+(q-.5)*16)*lane;
          core=smooth(1-Math.abs(axis+.015)*8.8)*smooth(1-Math.abs(v-.12)*3.9);
        }
        const z=v+.04*(f-.5)+.019*(q-.5),low=smooth((v-.55)/.41);
        const mist=low*((noise(u*5.2+3,z*16)-.5)*16+9*smooth(1-Math.abs(z-.93)*13));
        const grain=((Math.imul(x,130069)^Math.imul(y,73291))&255)/255-.5;
        const variation=dither(x,y)*1.2+grain*(1.25+3.4*lane)+(f+q-1)*2;
        const light=dust-34*rift+core*12;
        const bank=cloud*(.64+.27*q);
        for(let k=0;k<3;k++){
          const row=levels[k];
          const sky=cubic(row[Math.max(0,i-1)],row[i],row[i+1],row[Math.min(W,i+2)],ix-i);
          const tint=k===0?core*9-3*lane:k===1?lane*3:lane*12-4*core;
          const diffused=14+v*26+k*(10+v*5)+10*(q-.5)+6*(f-.5);
          p[index+k]=mix(sky+light+tint,diffused,bank)+mist+variation;
        }
        p[index+3]=255;
      }
    }
    stars(p,w,h,cloud,noise);
    g.putImageData(frame,0,0);
  }

  // Match the harbour's projected cloud coordinates. Only the thin sunward
  // edges and the shadow directly above them are added to the existing sheet.
  function cloudLight(canvas,cloud,warm,noise){
    const {width:w,height:h}=canvas,g=canvas.getContext('2d');
    const frame=g.createImageData(w,h),p=frame.data;
    for(let y=0;y<h;y++){
      const v=y/h,z=1/(1.42-v),hi=z*5.3;
      for(let x=0;x<w;x++){
        const u=x/w,along=(u-.48)*4.7*z,warp=noise(along+131,hi-45)-.58;
        const a=along+.52*warp,b=hi+.7*warp;
        const mass=.5*noise(a,b)+.29*noise(a*2.14,b*2.14)+.15*noise(a*4.35,b*4.35)+.06*noise(a*8.94,b*8.94);
        const toward=noise(a+(.69-u)*.61,b+.19);
        const edge=smooth((mass-.32+.07*cloud)*6)*(1-smooth((mass-.57)*5));
        const gain=smooth((mass-toward+.12)*2.25);
        const sun=smooth(1-Math.abs(.69-u)*1.4);
        const k=4*(y*w+x),rim=gain*edge;
        p[k]=mix(42+32*warm,237+17*warm,rim);
        p[k+1]=mix(61,238-46*warm,rim);
        p[k+2]=mix(99,250-110*warm,rim);
        p[k+3]=(1-smooth((v-.76)*4.4))*(edge*(1-gain)*20+rim*(29+40*warm)*(1-.48*cloud)*(.4+.6*sun))+dither(x,y);
      }
    }
    g.putImageData(frame,0,0);
  }

  // One pair of plates per live destination. Night is a blend weight, never a seed.
  const plates=new WeakMap();
  function firmament(ctx,w,c,noise){
    if(!(w>0))return;
    const night=sat(c.night||0),cloud=cover(c),warm=sat((c.dusk||0)+.55*(c.dawn||0));
    const width=Math.max(1,Math.min(1380,Math.round(w*.79)));
    let plate=plates.get(ctx);
    if(!plate||plate.width!==width||plate.noise!==noise||plate.cloud!==cloud){
      plate={width,noise,cloud};plates.set(ctx,plate);
    }
    ctx.save();
    const opacity=ctx.globalAlpha;
    if(night<1||cloud){
      if(!plate.air)plate.air=sheet(Math.min(width,680),270);
      if(plate.warm!==warm){
        cloudLight(plate.air,cloud,warm,noise);
        plate.warm=warm;
      }
      ctx.globalAlpha=opacity*(1-night*(1-cloud*.44));
      ctx.drawImage(plate.air,0,-2,w,567);
    }
    if(night>0){
      if(!plate.sky){
        plate.sky=sheet(width,512);
        galaxy(plate.sky,cloud,noise);
      }
      ctx.globalAlpha=opacity*night*(1-cloud*.52);
      ctx.drawImage(plate.sky,0,0,w,652);
    }
    ctx.restore();
  }

  // Shade the existing cliff backing through its material colour. Nothing here edits the silhouette.
  function strata(frame){
    const {width:w,height:h,data:p}=frame;
    for(let y=484;y<Math.min(h,640);y++){
      const v=sat((y+.5-408)/218),r=72+74*v,g=50+93*v,b=76+89*v;
      for(let x=478;x<Math.min(w,1696);x++){
        const i=4*(y*w+x);
        if(!p[i+3]||Math.abs(p[i]-r)>2||Math.abs(p[i+1]-g)>2||Math.abs(p[i+2]-b)>2)continue;
        const j=(x*.88+y*.51)|0,k=(y*.7-x*.26)|0;
        const face=((Math.imul(j>>5,201119)+Math.imul(k>>4,40013))&1023)/1024;
        const grain=((Math.imul(j>>2,23791)^Math.imul(k,13043))&127)/128;
        const ledge=(k+(j>>5)*3)&15;
        const value=13+face*15+grain*6+smooth((y-585)/54)*8+(ledge<2?4:ledge===15?-3:0);
        p[i]=p[i+1]=p[i+2]=value;
      }
    }
    return p;
  }
  // Lighting only. Work in original texture coordinates, preserve every source alpha.
  function illuminate(frame,c){
    const {width:w,height:h,data:p}=frame;
    const night=c.night||0,dusk=c.dusk||0,dawn=c.dawn||0,dim=night*.88+dusk*.43+dawn*.26;
    const cloud=cover(c),warm=(dusk+.61*dawn)*(1-.55*cloud);
    const wet=c.weather==='rain',snow=c.weather==='snow';
    const b=new Uint8ClampedArray(w*h);
    for(let i=0;i<b.length;i++)b[i]=p[i*4+3]?p[i*4+1]:0;
    // The three sources under the ledges cast grazing light down the facade.
    const lamps=[
      // x, y, horizontal and vertical reach, luminous strength
      [1301,144,23,27,.89],[1283,168,63,27,.5],
      [1274,292,52,34,.29],[1321,419,51,42,.55],[1391,439,77,24,.43],
      [892,369,54,43,.57],[914,371,106,46,.27],[979,310,32,20,.45],
      [511,404,56,35,.34],[1582,425,36,57,.52],[1587,442,60,31,.42],
      [1087,557,50,40,.41],[1705,420,54,19,.32],[780,407,34,103,.21],
      [1210,248,44,80,.49],[1262,375,68,75,.28],[1286,148,9,25,.43],
      [847,396,53,43,.32],[920,395,53,67,.29],[1168,516,24,33,.74]
    ];
    const field=new Float32Array(w*h);
    for(const [x,y,rx,ry,s] of lamps){
      const left=Math.max(0,x-rx*2),right=Math.min(w,x+rx*2);
      for(let j=Math.max(0,y-2*ry);j<Math.min(h,y+2*ry);j++){
        const dy=((y-j)/ry)**2;if(dy>4)continue;
        for(let i=left;i<right;i++){
          const d=dy+((i-x)/rx)**2;
          if(d<4)field[j*w+i]+=(1-d*.25)**3*s;
        }
      }
    }
    const base=[10,15,25],lit=[104,135,184],lamp=[255,183,110],sun=[56,24,5];
    // Albedo responds to a cool overhead key. Contact edges retain the blue bounce.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const o=y*w+x,i=4*o;if(!p[i+3])continue;
      const l=b[o],u=b[o-w]||0,v=b[o+w]||0;
      const fx=(x?b[o-1]:0)-(x+1<w?b[o+1]:0),fy=v-u;
      const local=((x>=4?b[o-4]:0)+(x+4<w?b[o+4]:0)+(b[o-4*w]||0)+(b[o+4*w]||0)+4*l)*.125;
      const rim=sat((l-local)*.018+fy*.0037-fx*.0014);
      const occult=sat((local-l)*.021);
      const upper=sat((365-y)/253),ambient=(.44+.42*upper+.10*sat((x-720)/720))*(1-.18*cloud);
      const strength=field[o];
      // Keep the dark mullions in silhouette. Cool facets above the lens reflect the sky.
      const glass=y<176&&x>=1236&&x<=1367&&y>=79;
      // Sky reflections differ on the two glass facets, with a narrow lens core.
      const split=glass?((x-1276)*.87+(y-108)*.64):0;
      const pane=glass?(.27+.2*sat((y-107)/56)+.15*sat((x-1239)/113)+
          .35*sat(1-Math.abs(split-51)*.043)+.21*sat(1-Math.abs(split-82)*.24)):1;
      const roof=x>1117&&x<1449&&y>171&&y<=240&&
        y>=Math.max(173+(1195-x)*.311,172+(x-1365)*.315)&&
        y<Math.min(199+(x-1119)*.221,205+(1447-x)*.25);
      const metal=roof?(.13+.36*sat((x-1195)/192)+.18*sat(1-Math.abs(y-.31*(x-1216)-166)/10))*sat((l-18)/15):0;
      const halo=glass?sat((l-44)*.02)*sat(1-Math.abs(x-1303)/7)*sat(1-Math.abs(y-139)/23):0;
      const grain=((Math.imul(x,130069)^Math.imul(y,73291))&511)/511-.5;
      const luster=grain*sat((l-14)/44)*(glass?.066:.027);
      const glaze=metal+luster+halo*.73;
      const underEaves=y>194&&y<420&&x>778&&x<1295;
      const indirect=underEaves?.191:sat((l-4)/22)*.11;
      const bounce=(indirect+(.98-indirect)*sat((l-13)*.006))*strength;
      let diffuse=sat(l*.006+(l-75)*.00035);
      diffuse=diffuse*(.33+.67*diffuse)*(.73+.22*upper)+rim*(.091+.22*upper);
      const spec=(wet?.23:snow?.28:.10)*rim*(.23+upper*.77);
      const grazing=warm*sat(.53*rim+.004*(fy+fx))*(.43+.57*upper);
      const diffuseDay=1-.23*occult-.047*dim-.11*sat((l-166)/72)-.052*cloud;
      for(let ch=0;ch<3;ch++){
        const raw=p[i+ch],skyLit=base[ch]+lit[ch]*(ambient*diffuse*pane+spec+glaze)*(1-.66*occult);
        const radiance=skyLit+lamp[ch]*bounce+Math.max(0,l-166)*.22*strength;
        // Roll off each highlight smoothly, keeping a small white core and the glass rib highlights.
        const light=radiance<150?radiance:150+104*(radiance-150)/(radiance-150+104);
        const incident=spec*lit[ch]+grazing*sun[ch]+bounce*lamp[ch]*(.09+.22*dim);
        const colored=raw*diffuseDay+incident*(1-.83*(raw/255)**2);
        p[i+ch]=mix(colored,light,night);
      }
    }
  }
  // The glow kernels do not depend on a scene, viewport or clock. One small
  // strip serves both prepaint and the live Canvas path, including pin lights.
  let kernels;
  const kernelSize=128;
  function glowStrip(){
    const colors=['#ffb47c','#ffebc5','#6c93cd','#abd7ff','#ef996a'];
    const tile=sheet(kernelSize*colors.length,kernelSize),g=tile.getContext('2d');
    const r=kernelSize/2;
    colors.forEach((color,i)=>{
      const a=g.createRadialGradient(i*kernelSize+r,r,0,i*kernelSize+r,r,r);
      for(const [stop,alpha] of [[0,'ff'],[.11,'cb'],[.29,'76'],[.51,'32'],[.76,'0b'],[1,'00']])
        a.addColorStop(stop,color+alpha);
      g.fillStyle=a;g.fillRect(i*kernelSize,0,kernelSize,kernelSize);
    });
    return tile;
  }
  const windows=[[1299,392,89,78,.235],[873,600,116,72,.28],[874,617,122,32,.53],[1355,674,94,43,.28],
    [1577,672,74,29,.34],[1170,463,24,76,.19],[763,650,44,56,.2],[1279,771,48,71,.16]];
  const rail=[[436,646,.41],[607,639,.48],[754,635,.58],[792,818,.38],[1060,810,.42],
    [1170,749,.88],[1362,747,.49],[1571,655,.72],[1706,642,.59]];
  function scatter(g,w,t,c,scale,fill){
    if(fill<.015)return;
    const night=c.night||0,dusk=c.dusk||0,dawn=c.dawn||0,cloud=cover(c);
    const q=g.globalAlpha*fill*(.09+.81*night+.45*dusk+.23*dawn);
    const clock=c.elapsed??t,spread=1+.33*cloud;
    kernels??=glowStrip();
    g.save();g.translate(-w*.042,631);g.scale(scale,scale);g.translate(-1304,-860);
    g.globalCompositeOperation='screen';
    const glow=(x,y,rx,ry,channel,a)=>{
      g.globalAlpha=sat(a*q);
      g.drawImage(kernels,channel*kernelSize,0,kernelSize,kernelSize,x-rx,y-ry,2*rx,2*ry);
    };
    for(const [x,y,rx,ry,s] of windows){
      glow(x,y,rx*spread,ry*spread,0,s*(1-.19*cloud));
      glow(x,y,rx*.23,ry*.23,1,.44*s);
    }
    const low=smooth((night+dusk+dawn)*4);
    if(low>0){
      // Grazing, elongated reflections stay under their source as the tide moves.
      const swell=Math.sin(clock*1.37);
      glow(787,816,559,114,2,.09*low);glow(1499,851,430,96,2,.14*low);
      glow(1198,494,54,139,4,.12*low);glow(776,654,123,136,4,.16*low);
      glow(1340,858+2*swell,485,37*spread,3,low*(.064+.035*cloud));
      for(const [x,y,a] of rail){
        const energy=a*low*(.94+.052*Math.sin(clock*3.7+x));
        glow(x,y,26*spread,33*spread,0,energy*.43);
        glow(x,y,4.6,7.9,1,energy*.91);
        if(y>700)glow(x,866+3*Math.sin(x+clock),34+6*swell,5.4,0,energy*.17);
      }
      const angle=Math.sin((t-1.48)*1.94);
      glow(1303,378,8,24,1,(.49+.15*angle)*low);
      glow(1303+42*angle,354,13,43,3,.24*low);
      glow(1372,449,132,8,3,.21*low);
    }
    g.restore();
  }
  // Both renderers sample this same cone. The aperture follows the actual
  // endpoints (-260, +62), even when the sweep reverses through zero.
  const cones=new WeakMap();
  function beam(g,x,y,length,c){
    if(Math.abs(length)<.01)return '#ffffff00';
    const cloud=cover(c),night=c.night||0,warm=(c.dusk||0)+.52*(c.dawn||0);
    const w=480,h=162;
    let cached=cones.get(g);
    if(!cached||cached.cloud!==cloud||cached.night!==night||cached.warm!==warm){
      const lamp=sheet(w,h),s=lamp.getContext('2d'),image=s.createImageData(w,h),p=image.data;
      for(let i=0;i<w;i++){
        const u=(i+.5)/w,travel=Math.exp(-u*(1.54+.91*cloud))*(1-smooth((u-.43)/.57));
        const extinction=travel*(.76+.53*cloud-.04*night);
        const softness=.42+.31*u+.23*cloud;
        for(let j=0;j<h;j++){
          const k=(j*w+i)*4;
          const v=((j+.5)/h-260/322)/u+260/322;
          if(v<=0||v>=1)continue;
          const edge=Math.abs(2*v-1),penumbra=smooth((1-edge)/softness);
          const axial=1/(1+17*(v-.55)**2);
          const rays=.043*Math.cos(39*v)+.018*Math.cos(96*v);
          const haze=(.044+.033*cloud)*Math.sin(i*.059+j*.094)*Math.sin(i*.021-j*.12);
          const radiance=extinction*penumbra*(.38+.54*axial+rays+haze);
          p[k]=255-21*night-17*edge-11*cloud;
          p[k+1]=244+5*night-14*warm-9*edge;
          p[k+2]=218+37*night-30*warm+16*edge+11*cloud;
          p[k+3]=255*radiance+dither(i,j);
        }
      }
      s.putImageData(image,0,0);
      cached={cloud,night,warm,brush:g.createPattern(lamp,'no-repeat')};
      cones.set(g,cached);
    }
    // DOMMatrix2DInit also works in a worker with no DOMMatrix constructor.
    cached.brush.setTransform({a:length/w,d:322/h,e:x,f:y-260});
    return cached.brush;
  }

  // During the transition the same sky diffuses through the title. Fade the ridgeline before the type.
  function veil(ctx,w,t,c){
    if(c.night<=.04)return;
    const a=smooth((t-1.74)/.76)*c.night;
    if(a<.001)return;
    const cloud=cover(c),opacity=ctx.globalAlpha*a;
    ctx.save();ctx.globalAlpha=.93*opacity;
    const field=ctx.createRadialGradient(-w*.07,139,0,0,400,w*.66);
    field.addColorStop(0,cloud?'#415676':'#536e99');field.addColorStop(.31,'#2e3e5a');
    field.addColorStop(.68,'#192741');field.addColorStop(1,'#101728');
    ctx.fillStyle=field;ctx.fillRect(-w*.5,0,w,1000);
    self.ShoreHarbor?.title?.(ctx,w,t,c,opacity);
    ctx.fillStyle='#d7e8ff';
    for(let i=0;i<369;i++){
      const u=i*953%1367/1367-.5,v=i*113%971/971;
      const r=.58+1.17*((i*79%233)/233)**4;
      const depth=1-v*.92;
      ctx.globalAlpha=opacity*depth*(1-.74*cloud)*(.065+.24*(.5+.5*Math.cos(i*.74+t*1.67)));
      ctx.fillRect(u*w+(t-2.4)*depth*3.4,1000*v,r,r*1.33);
    }
    ctx.restore();
  }

  return {firmament,strata,illuminate,scatter,beam,veil};
})();
