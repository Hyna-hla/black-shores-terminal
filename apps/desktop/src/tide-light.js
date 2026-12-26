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
  const star=(ctx,x,y,l,r,g,b,a)=>{
    ctx.fillStyle='rgba('+r+','+g+','+b+','+a+')';ctx.beginPath();
    ctx.ellipse(x,y,l*.65,l,.35,0,Math.PI*2);ctx.fill();
  };
  function firmament(ctx,w,c,noise){
    if(c.night<.003)return;
    // Celestial sampling must not reseed the reefs or gardens when switching sky or weather.
    let seed=3044729;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const canvas=typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
    const width=canvas.width=Math.min(1180,Math.round(w*.69)),height=canvas.height=465;
    const surface=canvas.getContext('2d'),frame=surface.createImageData(width,height),dst=frame.data;
    const storm=c.weather!=='clear',stars=storm?.13:1;
    const levels=Array.from({length:3},()=>new Float32Array(W+1));
    // A low-frequency sky, followed by a broken lane of bright stellar dust and dark molecular filaments.
    for(let y=0;y<height;y++){
      const ny=y/height,iy=ny*H,j=iy|0;
      for(let k=0;k<3;k++)for(let x=0;x<=W;x++)levels[k][x]=cubic(
        grid[Math.max(0,j-1)][x][k],grid[j][x][k],grid[j+1][x][k],grid[Math.min(H,j+2)][x][k],iy-j);
      for(let x=0;x<width;x++){
        const nx=x/width,ix=nx*W,i=ix|0,index=(y*width+x)*4;
        const u=nx-.385-ny*.178,v=ny;
        const lane=sat(1-Math.abs(u)*3.4)**3*sat(1-ny*1.43)*stars;
        const x1=nx*14.2,y1=ny*5.64,f=noise(x1,y1),q=noise(x1*2.1+.7*f,y1*2.14+.58*f);
        let dust=0;
        if(lane>.015){
          const a=x1*2.5+f+.85*q,b=y1*2.9-q+.3*f;
          const n=.35*noise(a,b)+.24*noise(a*2.2,b*2.2)+.17*noise(a*4.7,b*4.7)+
            .12*noise(a*8,b*8)+.08*noise(a*16,b*16)+.04*noise(a*31,b*31);
          dust=((n-.487)*84+Math.max(0,q-.7)*37-.86*sat(1-Math.abs(u+.036*(f-.4))*58)*17)*lane;
        }
        // A soft cold core, then a thinner and darker region across its southern edge.
        const core=sat(1-Math.abs(nx-.411)*9);
        const veil=sat(1-Math.abs(nx-.54)*6);
        const grade=stars*(20*core*sat(1-Math.abs(ny-.139)*11)-16*veil*sat(1-Math.abs(ny-.277)*7)-19*sat(1-Math.abs(u)*4.1)*sat(1-ny*10));
        // Soft horizontal banks of mist catch more skylight on the horizon.
        let mist=0;
        if(ny>.54){
          const h=ny+.036*(f-.47)+.014*(q-.53);
          const cloud=noise(nx*4.2+3,h*14.6);
          mist=(cloud-.5)*11*sat((ny-.54)*3.4)+
            (sat(1-Math.abs(h-.94)*12)**2*12-sat(1-Math.abs(h-.846)*10)**2*5)*(.29+.71*cloud);
        }
        const dustBacklight=8*sat(1-Math.abs(nx-.463)*16)*sat(1-Math.abs(ny-.182)*18);
        const d=grade-.63+dustBacklight+mist+dust+(rand()-.5)*(1.65+5*lane)+(f-.5)*(2+lane*12)+(q-.5)*1.82;
        for(let k=0;k<3;k++){
          const row=levels[k];
          dst[index+k]=cubic(row[Math.max(0,i-1)],row[i],row[i+1],row[Math.min(W,i+2)],ix-i)+d*(1-.125*k);
        }
      }
    }
    for(let i=3;i<dst.length;i+=4)dst[i]=255;
    surface.putImageData(frame,0,0);
    ctx.save();ctx.globalAlpha=c.night*(storm?.62:1);ctx.drawImage(canvas,0,0,w,652);canvas.width=canvas.height=1;
    if(!storm){
      // Point, line and pale diffraction lobes at different apparent magnitudes.
      ctx.globalCompositeOperation='screen';ctx.globalAlpha=c.night;
      const count=Math.round(w*12.85);
      for(let j=0;j<count;j++){
        const v=rand()**1.54,x0=.385+.178*v;
        const scatter=(rand()+rand()+rand()-1.5);
        const x=(j%6?x0+scatter*(.26-.069*v):rand())*w,y=v*551;
        const brightness=rand()**6,r=(.29+.55*rand()**2+.6*brightness)*Math.min(1.1,w/1290);
        const a=(.075+brightness*.45)*(1-v*.93)*(.46+.54*rand());
        if(a<.035)continue;
        if(j%6)star(ctx,x,y,r,178,204,244,a);
        else star(ctx,x,y,r,255,223,151,a*1.22);
        if(brightness>.89){star(ctx,x,y,r*1.8,159,196,255,a*.24);star(ctx,x,y,r*3.1,172,194,255,a*.07)}
      }
    }
    ctx.restore();
  }

  // Shade the existing cliff backing through its material colour. Nothing here edits the silhouette.
  function strata(frame){
    const {width:w,height:h,data:p}=frame;
    for(let y=484;y<Math.min(h,640);y++){
      const v=sat((y+.5-408)/218),r=72+74*v,g=50+93*v,b=76+89*v;
      for(let x=478;x<1696;x++){
        const i=4*(y*w+x);
        if(Math.abs(p[i]-r)>2||Math.abs(p[i+1]-g)>2||Math.abs(p[i+2]-b)>2)continue;
        const j=(x*.88+y*.51)|0,k=(y*.7-x*.26)|0;
        const face=((Math.imul(j>>5,201119)+Math.imul(k>>4,40013))&1023)/1024;
        const grain=((Math.imul(j>>2,23791)^Math.imul(k,13043))&127)/128;
        const value=12+face*16+grain*8+sat((y-594)/47)*8;
        p[i]=p[i+1]=p[i+2]=value;
      }
    }
    return p;
  }
  // Lighting only. Work in original texture coordinates, preserve every source alpha.
  function illuminate(frame,c){
    const {width:w,height:h,data:p}=frame;
    const night=c.night,dusk=c.dusk,dawn=c.dawn,dim=night*.88+dusk*.43+dawn*.26;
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
    const base=[11,15,24],lit=[103,130,177],lamp=[255,187,116];
    // Albedo responds to a cool overhead key. Contact edges retain the blue bounce.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const o=y*w+x,i=4*o;if(!p[i+3])continue;
      const l=b[o],u=b[o-w]||0,v=b[o+w]||0;
      const fx=(b[o-1]||0)-(b[o+1]||0),fy=v-u;
      const local=((b[o-4]||0)+(b[o+4]||0)+(b[o-4*w]||0)+(b[o+4*w]||0)+4*l)*.125;
      const rim=sat((l-local)*.018+fy*.0037-fx*.0014);
      const occult=sat((local-l)*.021);
      const upper=sat((365-y)/253),ambient=.44+.42*upper+.10*sat((x-720)/720);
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
      const spec=(wet?.27:snow?.35:.11)*rim*(.23+upper*.77);
      for(let ch=0;ch<3;ch++){
        const raw=p[i+ch],skyLit=base[ch]+lit[ch]*(ambient*diffuse*pane+spec+glaze)*(1-.66*occult);
        const radiance=skyLit+lamp[ch]*bounce+Math.max(0,l-166)*.22*strength;
        // Roll off each highlight smoothly, keeping a small white core and the glass rib highlights.
        const light=radiance<152?radiance:152+104*(radiance-152)/(radiance-152+93);
        const colored=raw*(1-.23*occult-.047*dim-.11*sat((l-166)/72))+spec*lit[ch]+bounce*lamp[ch]*(.09+.22*dim);
        p[i+ch]=mix(colored,light,night);
      }
    }
  }
  function scatter(g,w,t,c,scale,fill){
    const q=.11+.86*c.night+.42*c.dusk+.2*c.dawn;
    if(fill<.015)return;
    g.save();g.translate(-w*.042,631);g.scale(scale,scale);g.translate(-1304,-860);
    g.globalCompositeOperation='screen';
    const glow=(x,y,rx,ry,color,a)=>{
      g.save();g.translate(x,y);g.scale(rx,ry);
      const gradient=g.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,color);gradient.addColorStop(.23,color+'91');gradient.addColorStop(.57,color+'2b');gradient.addColorStop(1,color+'00');
      g.globalAlpha=a*fill*q;g.fillStyle=gradient;g.fillRect(-1,-1,2,2);g.restore();
    };
    for(const [x,y,rx,ry,s] of [[1299,392,89,78,.235],[873,600,116,72,.28],[874,617,122,32,.53],[1355,674,94,43,.28],[1577,672,74,29,.34],[1170,463,24,76,.19],[763,650,44,56,.2],[1279,771,48,71,.16]]){
      glow(x,y,rx,ry,'#ffbf8d',s);glow(x,y,rx*.25,ry*.25,'#ffedd0',.48*s);
    }
    if(c.night>.03||c.dusk>.03){
      const clock=c.elapsed??t;
      // Seawater diffuses weak blue light into the rock, stronger beneath the right opening.
      glow(787,816,559,114,'#657da7',.086);glow(1499,851,430,96,'#5b85c9',.112);
      glow(1198,494,54,139,'#ffaf7f',.131);glow(776,654,123,136,'#ffb679',.175);
      // Pin lights along the existing handrail and the bent stair, with restrained halos.
      for(const [x,y,a] of [[436,646,.41],[607,639,.48],[754,635,.58],[792,818,.38],[1060,810,.42],[1170,749,.88],[1362,747,.49],[1571,655,.72],[1706,642,.59]]){
        const energy=a*(.94+.052*Math.sin(clock*3.7+x));
        glow(x,y,26,33,'#ffb875',energy*.45);
        glow(x,y,4.6,7.9,'#fff4d7',energy*.92);
      }
      const angle=Math.sin((t-1.48)*1.94);
      glow(1303,378,8,24,'#ffe4b4',.52+.17*angle);
      glow(1303+42*angle,354,13,43,'#a8d4ff',.24);
      glow(1372,449,132,8,'#9ac4fa',.26);
    }
    g.restore();
  }
  // Map the light falloff onto the two existing rays. The lamp, sweep and ray endpoints are unchanged.
  const cones=new WeakMap();
  function beam(g,x,y,length,c){
    if(Math.abs(length)<.01)return '#ffffff00';
    let brush=cones.get(g);
    if(!brush){
      const lamp=document.createElement('canvas'),w=lamp.width=480,h=lamp.height=162;
      const s=lamp.getContext('2d'),image=s.createImageData(w,h),p=image.data;
      const wet=c.weather!=='clear';
      const density=(wet?1.18:.92)-.11*c.night;
      const tint=[255-14*c.night,252-6*c.night,226+29*c.night];
      for(let i=0;i<w;i++){
        const u=(i+.5)/w,extinction=(1-u)**1.52*density;
        const spread=1/(u+.018);
        for(let j=0;j<h;j++){
          const k=(j*w+i)*4;
          const v=((j+.5)/h-260/322)*spread+.5;
          const off=Math.abs(v),roll=sat((.5-off)*5.2);
          const penumbra=roll*roll*(3-2*roll);
          const beam=.46+.42*sat(1-off*2.25)**2+.046*Math.cos(v*42)+.024*Math.cos(v*117);
          const haze=.075*(.5+.5*Math.sin(i*.094+j*.037)+.28*Math.sin(i*.22+j*.31));
          p[k]=tint[0];p[k+1]=tint[1];p[k+2]=tint[2];
          p[k+3]=255*extinction*penumbra*(beam+haze);
        }
      }
      s.putImageData(image,0,0);
      brush=g.createPattern(lamp,'no-repeat');cones.set(g,brush);
    }
    brush.setTransform(new DOMMatrix([length/480,0,0,322/162,x,y-260]));
    return brush;
  }

  // During the transition the same sky diffuses through the title. Fade the ridgeline before the type.
  function veil(ctx,w,t,c){
    if(c.night<=.04)return;
    const a=sat((t-1.74)/.76)*c.night;
    if(a<.001)return;
    ctx.save();ctx.globalAlpha=.93*a;
    const field=ctx.createRadialGradient(-w*.07,139,0,0,400,w*.66);
    field.addColorStop(0,'#556b91');field.addColorStop(.31,'#2e3e5a');
    field.addColorStop(.68,'#192741');field.addColorStop(1,'#101728');
    ctx.fillStyle=field;ctx.fillRect(-w*.5,0,w,1000);
    self.ShoreHarbor.title(ctx,w,t,c,a);
    ctx.fillStyle='#d7e8ff';
    for(let i=0;i<369;i++){
      const u=i*953%1367/1367-.5,v=i*113%971/971;
      const r=.58+1.17*((i*79%233)/233)**4;
      const depth=1-v*.92;
      ctx.globalAlpha=a*depth*(.08+.28*(.5+.5*Math.cos(i*.74+t*1.67)));
      ctx.fillRect(u*w+(t-2.4)*depth*3.4,1000*v,r,r*1.33);
    }
    ctx.restore();
  }

  return {firmament,strata,illuminate,scatter,beam,veil};
})();
