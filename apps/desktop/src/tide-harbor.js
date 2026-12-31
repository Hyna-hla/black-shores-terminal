'use strict';
// Paint the surrounding reefs, gardens and tide pools on separate planes. The original lighthouse mesh, roof,
// deck, windows, cliffs, bridge, piers and wire paths are always drawn by the base renderer.
self.ShoreHarbor=(()=>{
  // The water samples the actual, lit island. A pair of travelling waves changes the
  // source height and slope independently. The projected horizon stays fixed.
  function reflect(g,w,t,c,s,fill,source){
    const time=c.elapsed??t,sea=scenery(c,w),wet=c.weather!=='clear';
    g.save();g.translate(-w*.042,631);
    if(fill>.002){
      const power=wet?1.34:1;
      const base=fill*(.35+.165*c.night)*(wet?.71:1);
      for(let j=0;j<260;j++){
        const y=j*(.94+.00181*j),z=y/370;
        const a=Math.sin(y*.29-time*3.1),b=Math.sin(y*.776+time*2.21);
        const wave=.47*a+.24*b+.18*Math.cos(j*2.247-time*2.9)+.11*Math.sin(j*11.133+time*5.3);
        const dx=power*(2.6+z*38)*(wave+.46*Math.cos(y*.195-time*.97));
        const yy=619-y*1.24/s+(6+42*z)*wave*power;
        if(yy<1||yy>684)continue;
        g.globalAlpha=base*(1-z*.83)*(.84+.15*b);
        g.drawImage(source,0,yy,1920,4+z*9,-1304*s+dx,y,1920*s,1.13+j*.0037);
      }
    }
    // Small steep slopes carry the sky, shallow slopes reveal a darker pool.
    g.translate(-w*.458,0);
    for(let j=0;j<92;j++){
      const a=j*4.04,b=.56+2.21*a/370;
      const drift=b*(Math.sin(.82*j-time*1.8)+.48*Math.sin(j*2.33+time*1.71));
      g.globalAlpha=.73;
      g.drawImage(sea.slope,8+drift,a,sea.slope.width-16,4.14,0,a,w,4.16);
    }
    g.restore();
  }
  function tide(g,w,t,c,scale,fill){
    const sea=scenery(c,w),time=c.elapsed??t;
    if(fill>.002){
      g.save();g.translate(-w*.042,631);g.scale(scale,scale);
      // Every streak lines up with its lamp. Distant reflections break into tiny points.
      g.globalCompositeOperation='screen';
      const dark=c.night,bright=fill*(.51+dark*.47+.19*c.dusk);
      for(const [x,reach,width,k] of [[-416,169,69,1],[-319,116,38,.39],[14,340,33,.88],[74,213,64,.45],[270,144,29,.83],[397,95,27,.46],[-793,95,25,.53],[-41,464,29,.24]]){
        const sx=x*(1+.0014*Math.cos(time+x));
        for(let j=0;j<58;j++){
          const phase=(j*.75487766+x*.024)%1;
          const v=Math.abs(phase)**1.83;
          const wave=1.1*Math.sin(j*.678+x*.21+time*2.9)+.7*Math.cos(j*.947+time*3);
          const position=sx+(Math.sin(3.71*j+.6*x)+.23*wave)*width*(.18+.62*v);
          const y=reach*(.012+v)+wave*(.41+.9*v);
          const brilliance=.5+.5*Math.sin(1.63*j+time*3.91+x*.46);
          const strength=k*bright*(1-v)**.62*(.08+.85*brilliance*brilliance);
          if(strength<.036)continue;
          g.globalAlpha=strength;
          const a=(.28+brilliance)*(.84+.65*v),length=(1.6+j%7*.54)*a;
          g.drawImage(sea.spark,position-length*2.9,y-a*2.3,length*5.8,a*4.6);
        }
      }
      // At low light, a broken glimmer from the bridge rides the left-hand current.
      if(dark>.03||c.dusk>.04){
        for(let j=0;j<238;j++){
          const d=((j*173)%239)/239;
          const wave=j*2.459+time*2.39;
          const x=-862+d*515+Math.cos(wave)*2;
          const z=(j*313%449)/449;
          const y=34+z*z*67+Math.sin(d*11+time*.81)*11;
          const a=Math.max(0,Math.sin(wave*.89));
          g.globalAlpha=(dark*.73+c.dusk*.55)*fill*a;
          if(a>.02)g.drawImage(sea.spark,x,y,4+12*a,2+5*a);
        }
      }
      g.restore();
    }
    window.ShoreLight.scatter(g,w,t,c,scale,fill);
    g.save();
    const z=.054*(1-Math.exp(-t*1.8));
    g.globalAlpha=.94+.06*fill;
    g.drawImage(sea.near,-w*(.5+z*.5),501+z*86,w*(1+z),528);
    g.restore();
  }

  // Caustic texture is built once per viewport. Perspective stretches wave crests in the foreground.
  function surface(w,c,noise){
    const slope=makeCanvas(),spark=makeCanvas();
    const width=slope.width=Math.min(1650,Math.ceil(w*.824))+16,height=slope.height=376;
    const g=slope.getContext('2d'),image=g.createImageData(width,height),p=image.data;
    const night=c.night,storm=c.weather!=='clear';
    const sky=[191-53*night,231-64*night,255-51*night];
    const base=[7,15,35];
    for(let j=0;j<height;j++){
      const z=j/height,y=63*Math.log(1+z*4),hz=1/(.52+z*.84);
      const vertical=(1.3-z*.31)*(storm?1.24:1);
      for(let i=0;i<width;i++){
        const x=(i-width*.5)*hz*.029,u=x*.37,q=y*.43;
        const h=noise(u,q),r=noise(x,y+h*1.35),f=noise(x*2.7,y*2.03+r*1.72);
        const slope=(h-.5)*.65+(r-.5)*.73+(f-.5)*.38;
        const glow=Math.max(0,slope-.21);
        const l=slope>0?sky:base,o=4*(j*width+i);
        p[o]=l[0];p[o+1]=l[1];p[o+2]=l[2];
        p[o+3]=vertical*(Math.abs(slope)*(slope>0?75:143)+glow*glow*185)*(.96-.45*night);
      }
    }
    g.putImageData(image,0,0);
    spark.width=60;spark.height=20;
    const b=spark.getContext('2d');b.translate(30,10);b.scale(30,10);
    const rad=b.createRadialGradient(0,0,0,0,0,1);
    for(const [p,color] of [[0,'#fffce3'],[.12,'#ffe0bcd9'],[.32,'#ffc69171'],[.6,'#ffad5523'],[1,'#ffba6900']])rad.addColorStop(p,color);
    b.fillStyle=rad;b.fillRect(-1,-1,2,2);
    return {spark,slope};
  }

  // Two independently projected landscape planes, kept only while this opening is active.
  const cache=new WeakMap();
  const makeCanvas=()=>typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
  const jobs=new WeakMap();
  function pending(c){return jobs.has(c)}
  function stop(c){
    const job=jobs.get(c);
    if(!job)return;
    jobs.delete(c);clearTimeout(job.timer);job.worker.terminate();
  }
  function prepare(tone,manual){
    const colors=self.ShoreSky.palette(tone);
    if(manual||!self.Worker||!self.OffscreenCanvas)return colors;
    const d=Math.min(2,Math.max(1.25,devicePixelRatio),2400/innerWidth,1550/innerHeight);
    const width=Math.round(innerWidth*d)*1000/Math.max(1,Math.round(innerHeight*d));
    try{
      const worker=new Worker('./tide-prepaint.js',{name:'Shore light'});
      jobs.set(colors,{worker,timer:setTimeout(()=>stop(colors),5000)});
      worker.onerror=e=>{e.preventDefault();stop(colors)};
      worker.onmessage=({data})=>{
        if(data.error){stop(colors);return}
        if(!jobs.has(colors))return;
        try{
          const cached={w:data.w};
          for(const [key,im] of Object.entries(data.images)){
            const canvas=makeCanvas();canvas.width=im.width;canvas.height=im.height;
            canvas.getContext('2d').putImageData(im,0,0);
            cached[key]=canvas;
          }
          cache.set(colors,cached);
        }finally{stop(colors)}
      };
      worker.postMessage({colors,width});
    }catch{stop(colors)}
    return colors;
  }
  function release(layer){
    for(const image of [layer.near,layer.far,layer.slope,layer.spark]){
      image.width=image.height=1;
    }
  }


  const pi=Math.PI,full=pi*2;
  function dispose(c){
    stop(c);
    const layers=cache.get(c);
    if(!layers)return;
    release(layers);
    cache.delete(c);
  }
  function scenery(c,w){
    stop(c);
    const saved=cache.get(c);
    if(saved)return saved;

    let seed=29313;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const wet=c.weather!=='clear',ice=c.weather==='snow',sky=c.night,r=sky*.73+c.dusk*.26;
    const align=(f)=>Math.round(f);
    const tone=(a,b,v=r)=>{
      const color=x=>[1,3,5].map(i=>Number.parseInt(x.substring(i,i+2),16));
      const u=color(a),z=color(b);
      return '#'+u.map((x,i)=>Math.round(x*(1-v)+z[i]*v).toString(16).padStart(2,'0')).join('');
    };
    const stone=tone('#263650','#050a1c'),edge=tone('#7185a3','#223657'),black=tone('#101e32','#030815'),mid=tone('#3a526e','#0e1d35');
    const snow=ice?'#e1ecff':tone('#a6bed4','#3d5575'),iris=tone('#b3abeb','#837ddd'),warm=tone('#fff3d6','#ffd688');
    const light=tone('#b9cce4','#719bc7'),dim=tone('#7477b7','#414284');
    const k=Math.min(1.28,2220/w);
    function layer(height,top){
      const image=makeCanvas();image.width=align(w*k);image.height=align(height*k);
      const a=image.getContext('2d',{willReadFrequently:typeof document==='undefined'});a.scale(k,k);a.translate(0,-top);
      a.lineCap='round';a.lineJoin='round';return a;
    }
    let g=layer(715,0);const far=g.canvas;
    const polygon=(color,...p)=>{
      g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.closePath();g.fillStyle=color;g.fill();
    };
    const line=(color,width,...p)=>{
      g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.strokeStyle=color;g.lineWidth=width;g.stroke();
    };
    const fade=(x,y,u,v,...colors)=>{
      const brush=g.createLinearGradient(x,y,u,v);
      colors.forEach((z,i)=>brush.addColorStop(i/(colors.length-1),z));return brush;
    };
    const glow=(x,y,rx,ry,hue,opacity)=>{
      g.save();g.globalAlpha*=opacity;g.translate(x,y);g.scale(rx,ry);
      const light=g.createRadialGradient(0,0,0,0,0,1);
      light.addColorStop(0,hue);light.addColorStop(.5,hue+'61');light.addColorStop(1,hue+'00');
      g.fillStyle=light;g.fillRect(-1,-1,2,2);g.restore();
    };
    function ellipse(x,y,rx,ry,angle,color){
      g.beginPath();g.ellipse(x,y,rx,ry,angle,0,full);g.fillStyle=color;g.fill();
    }
    // Split stone markers, interrupted edges and the light slits between them.
    function pillar(u,y,height,scar){
      const width=height*.061;
      g.save();g.translate(u,y);g.scale(width,height);
      polygon(fade(0,-1,0,0,edge,stone,edge),-.39,0,-.35,-.79,-.19,-.8,-.19,-.941,.09,-.941,.09,-1,.27,-1,.25,-.81,.37,-.81,.33,0);
      polygon(fade(-.4,0,.4,0,black,mid,stone),-.38,0,-.32,-.758,.04,-.783,.04,0);
      for(let i=0;i<29;i++){
        let a=rand()-.52,b=-.95+.68*rand();
        g.fillStyle=scar&&i%6===0?'#89364f':i%2?stone:edge;
        g.fillRect(a,b,.16+rand()*.22,.008+rand()*.048);
      }
      g.fillStyle=c.sky[1]+'b3';g.fillRect(-.73,-.71,1.3,.01);g.fillRect(.26,-.43,.18,.012);
      g.fillStyle=scar?'#fa767a':light;g.fillRect(-.38,-.647,.043,.16);g.fillRect(.28,-.91,.035,.126);
      g.restore();
    }
    function rocks(x,y,span,h,fill,rim){
      g.save();g.translate(x,y);
      const pts=[0,0],n=10+Math.floor(span/35),blocks=[];
      for(let i=0;i<=n;i++){
        const v=i/n,xx=span*v,yy=-h*(.5+.48*Math.sin(v*3.36+.15))*(.78+rand()*.23);
        if(i>0)pts.push(xx-span/n*.15,blocks.at(-1)[1]+rand()*3);
        pts.push(xx,yy);blocks.push([xx,yy]);
      }
      polygon(fade(0,-h,0,0,fill,stone,black),...pts,span,0);
      g.clip();
      for(const [u,v] of blocks){
        const a=rand()*19-7;
        polygon(rand()>.45?mid:fill,u,v,u+span/n,v-1,u+span/n*.78+a,0,u+a,0);
        polygon(fill+'77',u,v,u+span/n*.43,v+2,u+span/n*.78+a,0,u+a*.5,v*.3);
        line(black+'d4',1.5,u,v,u-3,v*.6,u+a,0);
        line(edge+'96',.88,u+3,v,u+4,v*.61);
        line(rim,1.6,u,v+1.3,u+span/n*.81,v+2.2);
      }
      for(let i=0;i<span*.92;i++){
        const a=rand()*span,b=-rand()*h;
        line(i%2?edge+'50':black+'73',.4+rand(),a,b,a-1+rand()*6,b+3+rand()*21);
      }
      g.restore();
    }
    function shrub(x,y,s){
      g.save();g.translate(x,y);g.scale(s,s);
      line(black,5,1,0,-4,-13,2,-25,-3,-41,4,-50);
      for(let j=0;j<7;j++){
        const a=j%2?1:-1,m=(34-j*3.65+rnd(4))*a,b=-26-j*4.2;
        line(stone,2.6,0,b+13,m*.45,b+6,m,b);
        for(let i=0;i<21;i++){
          const u=m+(rand()-.5)*(35-j*1.6),v=b+(rand()-.5)*10;
          ellipse(u,v,3+rand()*5,2.4+rand()*2,-.25,rand()>.45?dim:mid);
          if(i%2)ellipse(u+2,v-3,3.8,1.7,-.1,rand()>.5?iris:snow);
        }
      }
      g.restore();
    }
    const rnd=n=>rand()*n;
    function atmosphere(){
      // Layered cloud sheet. Turbulence and a side sample shade both thin cirrus and storm banks.
      const v=makeCanvas();v.width=Math.min(920,Math.ceil(w*.56));v.height=360;
      const q=v.getContext('2d'),pixels=q.createImageData(v.width,v.height),d=pixels.data;
      const sat=x=>Math.max(0,Math.min(x,1));
      const sun=c.dusk*.8+c.dawn*.35;
      const storm=wet?(ice?.48:.82):0;
      const mistA=[65-33*sky,94-56*sky,126-60*sky],mistB=[255-139*sky,249-101*sky-54*sun,246-55*sky-108*sun];
      for(let j=0;j<v.height;j++){
        const y=j/v.height,z=1/(1.42-y);
        for(let i=0;i<v.width;i++){
          const x=i/v.width,u=(x-.48)*4.7*z,hi=z*5.3;
          const warp=noise(u+131,hi-45)-.58;
          const a=u+warp*.52,b=hi+warp*.7;
          const n=.46*noise(a,b)+.236*noise(a*2.14,b*2.14)+.17*noise(a*4.35,b*4.35)+.083*noise(a*8.94,b*8.94)+.051*noise(a*19.5,b*19.5);
          const alpha=sat((n-.39+storm*.149)*4.6)*sat((.98-y)*6.5);
          if(alpha<.01)continue;
          const rim=sat(.3+(n-.46)*2.6);
          const shade=sat(.85-storm*.61+.12*Math.sin(x*5+y*6)+rim*.16-.31*noise(a-.11,b+.1));
          const f=(j*v.width+i)*4;
          for(let ch=0;ch<3;ch++)d[f+ch]=mistA[ch]+shade*(mistB[ch]-mistA[ch]);
          d[f+3]=alpha*(wet?186:103-sky*74);
        }
      }
      q.putImageData(pixels,0,0);g.drawImage(v,0,-2,w,567);v.width=v.height=1;
      if(storm){
        g.fillStyle=fade(0,0,0,631,'#0b1527a8','#16233939','#7892b100','#8f87af08');
        g.fillRect(0,0,w,631);
      }
      glow(.386*w,475,w*.257,98,wet?'#829cc4':warm,wet?.12:.17*(1-sky));
    }
    if(sky<1||wet)atmosphere();

    // The Milky Way supplies the cold rim light at night. Keep the sky free of ornament.
    self.ShoreLight.firmament(g,w,c,noise);
    const P=w*.261,Q=w*.808;
    g.save();g.globalAlpha=wet?.61:.51;
    pillar(P,606,436,false);pillar(Q,608,337,true);
    g.restore();
    // Cliffs at different distances, with white stairs and a low angular annex across the water.
    g.save();g.globalAlpha=.93;
    rocks(w*.701,647,w*.308,77,mid,light);
    rocks(w*.749,610,w*.159,84,edge,light);
    const x=w*.835;
    polygon(shade(),x-54,571,x-51,537,x+5,521,x+38,525,x+38,562);
    function shade(){return fade(x-54,534,x+31,571,snow,edge,mid)}
    polygon(stone,x-66,534,x+7,510,x+54,539,x+6,521);
    for(let j=0;j<7;j++)line(j%3?mid:warm,2,x-41+7*j,538,x-41+7*j,556);
    for(let j=0;j<20;j++)line(j%3?light:edge,2,x-124+j*3.7,593-j*1.38,x-109+j*3.7,593-j*1.38);
    shrub(x-54,562,.57);shrub(x+32,550,.84);
    rocks(-20,637,w*.18,151,stone,snow);
    rocks(-12,645,w*.207,65,mid,edge);
    // Low outcrop under the existing island. It never covers the original deck or beacon.
    rocks(.108*w,644,w*.522,83,mid,light);
    rocks(.118*w,642,w*.214,110,stone,light);
    rocks(.415*w,644,w*.212,102,mid,edge);
    rocks(.205*w,609,w*.132,101,mid,light);
    rocks(.53*w,631,w*.104,116,mid,light);
    shrub(w*.107,536,.94);shrub(w*.268,538,.79);
    shrub(w*.564,554,.78);shrub(w*.598,562,.52);
    g.restore();
    g.fillStyle=fade(0,399,0,661,c.water[0]+'00',c.water[0]+'0f',c.water[1]+'6b');g.fillRect(0,399,w,242);
    glow(Q,633,w*.18,38,c.water[1],.31);
    for(let i=0;i<1240;i++){
      const x=rand()*w,y=626+rand()*24,a=rand()*42;
      line(i%5?c.water[1]+"2f":edge+"66",.6+rand()*1.2,x,y,x+a,y+rand());
    }
    g.save();g.globalCompositeOperation="destination-in";
    g.fillStyle=fade(0,616,0,651,"#ffffff","#fffffff0","#ffffff00");g.fillRect(0,0,w,715);g.restore();
    // Low viewing angle over the intertidal pools. Near shapes move faster than the coast.
    g=layer(528,501);const near=g.canvas;
    g.fillStyle=fade(0,633,0,1029,stone+'00',mid+'20',stone+'96');g.fillRect(0,633,w,396);
    for(let j=0;j<260;j++){
      const x=rnd(w),y=640+rnd(362);
      line(j%4===0?light+'36':mid+'29',.3+rand()*1.2,x,y,x+4+rand()**3*41,y-.54);
    }
    // Render deterministic, clustered fracture and light patterns only once per viewport.
    function hash(x,y){
      let a=Math.imul(179424673,x)^Math.imul(7368799,y);
      a=Math.imul(a^(a>>>13),1597334677);return ((a>>>13)^a)>>>0;
    };
    function noise(x,y){
      const i=Math.floor(x),j=Math.floor(y);let a=x-i,b=y-j;
      a*=a*(3-2*a);b*=b*(3-2*b);
      return ((hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b)*2.3283064365386963e-10;
    }
    function shoal(){
      // Mask the closest shelves by the tideline. Low grazing light picks out edges and wet strata.
      const width=near.width,height=near.height;
      const grain=g.createImageData(width,height),raw=grain.data;
      const c0=tone('#080f20','#010518'),c1=tone('#2a3f5f','#122036'),c2=tone('#596c90','#243e64');
      const colors=[c0,c1,c2,ice?'#d9dfff':tone('#a7afcb','#546b9d')].map(a=>[1,3,5].map(x=>parseInt(a.slice(x,x+2),16)));
      const west=[[0,.047],[631,.092],[689,.335],[746,.452],[778,.171],[824,.055],[879,.278],[949,.412],[1040,.145]];
      const east=[[0,1],[626,1],[705,.935],[749,.679],[785,.411],[820,.51],[855,.815],[900,.76],[958,.47],[1029,.56]];
      function spline(p,y){
        for(let i=1;i<p.length;i++){
          if(y>p[i][0])continue;
          const t=(y-p[i-1][0])/(p[i][0]-p[i-1][0]);
          return p[i-1][1]+(p[i][1]-p[i-1][1])*t*t*(3-2*t);
        }
        return p.at(-1)[1];
      }
      for(let j=align((657-501)*k);j<height;j++){
        const y=501+j/k,d=(y-636)/390,n=(.5+d*.9),left=spline(west,y),right=spline(east,y),ay=y*.082,wy=y*.019;
        for(let i=0;i<width;i++){
          const x=i/k,u=i/width,index=(j*width+i)*4;
          const mid=Math.max(left-u,u-right),f=noise(x*.007,wy),m=noise(x*.022,ay);
          const q=mid+.185*(f-.5)+.082*(m-.5)+.021*(noise(x*.126,y*.39)-.5);
          if(q<-.014)continue;
          if(q<.0002){
            raw[index]=133;raw[index+1]=177;raw[index+2]=206;
            raw[index+3]=(1+q/.014)*(.3+m*.7)*149;
            continue;
          }
          const coarse=noise(x*.044-y*.056,y*.134);
          const rough=noise(x*.165,y*.45),jitter=hash(i,j)*2.3283064365386963e-10;
          const l=.41*f+.38*coarse+.21*rough;
          const shelf=noise(x*.019+wy,y*.022);
          const b=.16+.37*l+.17*m+(q<.012?.05:.15)+.26*shelf;
          let light=(b*b*4.35+.33*(jitter-.5)+Math.round((l-.46)*6)*.116)*(.60+.43*(1-d));
          if(ice)light+=.8*(l>.53);
          if(q<.004)light+=.35;
          const v=Math.min(2.999,Math.max(0,light)),z=v|0;
          const a=colors[z],b1=colors[z+1],gain=v-z;
          raw[index]=a[0]+gain*(b1[0]-a[0]);raw[index+1]=a[1]+gain*(b1[1]-a[1]);raw[index+2]=a[2]+gain*(b1[2]-a[2]);
          raw[index+3]=Math.min(235,145+330*q+44*d);
        }
      }
      const temp=makeCanvas();temp.width=width;temp.height=height;temp.getContext('2d').putImageData(grain,0,0);
      g.drawImage(temp,0,501,w,528);temp.width=temp.height=1;
    }
    shoal();
    function outcrop(x,y,s,h,wet=true){
      g.save();g.translate(x,y);
      const tilt=-.31+rand()*.48;
      const z=rnd(6),deepX=s*(.42+.18*rand()),y0=-h*.6-h*.29*rand();
      const rim=[0,-h*.33,s*.2,y0+z,deepX,-h,s*.87,-h*.68,s,-h*.38];
      polygon(black,0,-h*.33,...rim,s-4,-h*.06,s*.71,1,s*.1,-2);
      polygon(fade(0,-h,s,-h*.5,stone,mid,edge,mid),...rim,s*.53,y0+z+6);
      polygon(fade(0,y0,s*.1,0,mid,stone,black),0,-h*.33,s*.53,y0+z+6,s*.62,0,s*.14,-1);
      polygon(black+'91',s*.53,y0+z+6,s,-h*.38,s*.69,-h*.32,s*.62,0);
      line((ice?snow:light)+'b2',ice?2.7:1.2,0,-h*.33,s*.2,y0+z,deepX,-h,s*.87,-h*.68,s,-h*.38);
      for(let i=0;i<18;i++){
        const a=rnd(s)*.63+s*.2,v=-h*(.51+.24*rand());
        line(i%2?snow+'30':mid+'8e',.96,a,v,a+rnd(12),v+tilt*13);
      }
      if(wet){
        ellipse(s*.53,-2,s*.61,3.1,0,black+'83');
        for(let i=0;i<16;i++){
          const a=rnd(s*1.3)-s*.21,v=rand()*6;
          line(i%2?edge+'7a':snow+'6e',.5+rand(),a,v,a+2+rnd(11),v+rand());
        }
      }
      g.restore();
    }
    // Negative space in the centre leads the eye back to the stair on the lighthouse island.
    for(const [x,y,s,h] of [[.041,711,123,33],[.32,705,46,12],[.42,713,30,7],[.514,805,94,17],[.47,799,31,7],[.71,767,74,19],[.014,908,89,37],[.724,925,101,32],[.675,946,143,24],[.321,882,64,24],[.36,899,54,19],[.29,955,97,23]]){
      outcrop(w*x,y,s,h);
    }

    rocks(w*.947,802,w*.074,363,stone,edge);
    polygon(black,-4,806,.222*w,892,.243*w,948,.285*w,1029,-4,1029);
    polygon(black,w*.826,816,w,698,w,1029,w*.747,1029,w*.788,891);
    rocks(-35,1006,w*.256,199,mid,snow);
    rocks(w*.807,994,w*.269,222,black,light);
    outcrop(-85,934,w*.37,121,false);outcrop(w*.022,900,w*.242,90,false);
    outcrop(-78,1004,w*.42,95,false);outcrop(w*.81,973,w*.212,134,false);
    outcrop(w*.889,827,w*.17,88,false);outcrop(.908*w,926,w*.18,149,false);
    // Radial gills on the foreground sea fans have alternating facets.
    function fan(x,y,scale,flip=1,lean=0){
      g.save();g.translate(x,y);g.rotate(lean);g.scale(flip*scale,scale);
      const lavender=tone('#ffc5fc','#b18edc'),frost=tone('#aafafa','#699ed2');
      const cap=(a,f=1)=>{
        const edge=1+.064*Math.sin(5*a+1.4)+.026*Math.cos(11*a)+.014*Math.sin(27*a+1);
        return [89*f*edge*Math.cos(a),-81*f+9*Math.sin(a)*f-4*Math.sin(a*4+1)*f-8*f*Math.cos(a)+1.8*Math.sin(a*9)*f];
      };
      glow(5,-60,112,83,'#539aff',.24);
      // The stipe joins the gills and is occluded by the nearer rock.
      const stalk=fade(-30,0,20,-5,stone,dim,iris,mid);
      g.fillStyle=stalk;g.beginPath();g.moveTo(-15,0);
      g.bezierCurveTo(-3,-18,-9,-27,-28,-47);g.lineTo(24,-55);g.bezierCurveTo(12,-29,3,-20,15,0);g.fill();
      for(let i=0;i<114;i++){
        const a=(i/114-1)*pi;const b=a+pi/114;
        polygon(tone('#3951a0','#8bcbd8',.43+.16*Math.cos(9*a)+.09*Math.sin(a*52)+.09*Math.sin(a*118)),0,-49,...cap(a),...cap(b));
      }
      const top=[];
      for(let i=0;i<=100;i++)top.push(...cap(-pi+i*pi/100));
      const front=fade(0,-98,-4,-27,'#92c8ed','#756ddb',tone('#334a95','#2b397a'),dim);
      const ridge=(a)=>{const [u,v]=cap(a);return [u,v+(1+Math.cos(a*1.36))*.34]};
      g.fillStyle=front;g.beginPath();g.moveTo(-8,-21);
      const a0=ridge(pi);g.bezierCurveTo(-17,-39,-41,-53,...a0);
      for(let i=0;i<=120;i++)g.lineTo(...ridge(pi-i*pi/120));
      g.bezierCurveTo(49,-49,19,-43,4,-22);g.fill();
      for(let i=0;i<=102;i++){
        const [u,v]=ridge(pi-i*pi/102),d=rand();
        g.beginPath();g.moveTo(i/102*6-3,-25);
        g.bezierCurveTo(.08*u,-44,.51*u,v+13,u,v);
        g.strokeStyle=i%13===0?lavender+'b6':i%2?frost+'69':'#47328591';
        g.lineWidth=.54+d*.64;g.stroke();
      }
      glow(8,-73,76,26,"#67bcff",.24);glow(6,-36,28,38,"#cf7fff",.18);
      const frontLip=[];
      for(let i=0;i<=124;i++)frontLip.push(...ridge(pi-i*pi/124));
      line('#acd9ff5c',3.5,...top);line(frost+'bc',1.1,...top);
      line(lavender+'52',3.3,...frontLip);line(lavender+'cb',1.15,...frontLip);
      for(let i=0;i<11;i++){
        const a=rand()*pi;
        const [x,y]=cap(a);ellipse(x,y,2.5,1.4,-.14,'#fff6ff');
      }
      g.restore();
    }
    // Pale branching meadow plants and short luminous blades on horizontal outcrops.
    function grass(x,y,s,amount=13){
      const tips=[iris,snow,dim,light,tone('#99b5e1','#739ee4')];
      const dark=tone('#323d75','#161c52');
      for(let i=0;i<amount;i++){
        const u=x+(rand()-.5)*19*s,v=y+rand()*2*s;
        const lean=(rand()-.5)*1.8,l=(3+rand()*19)*s;
        const fx=u+lean*l,fy=v-l*(1-Math.abs(lean)*.48);
        const tip=tips[i%tips.length];
        polygon(tip,u,v,(fx+u)/2-1.5*s,(fy+v)/2,fx,fy,fx+1.4*s,fy-1.8*s,(fx+u)/2+2.35*s,(fy+v)/2,u+2.1*s,v);
        ellipse(fx,fy,1.55*s,3.3*s,lean,tip);
        line(dark+'c0',s*.98,u+s,v,u+lean*l*.67+s,v+(fy-v)*.65,fx,fy);
        line((i%3?tip:'#c4e7ff')+'c9',.9*s,fx,fy,fx+.64,fy+1.4*s);
      }
    }
    function grove(x,y,span,h,s){
      for(let i=0;i<Math.floor(span/(s*4.4));i++){
        const v=rand(),u=x+v*span;
        grass(u,y-(.3+Math.sin(pi*v)*.7)*h+rand()*(h*.6),s*(.35+rand()*.7),10);
      }
    }
    grove(25,697,.151*w,26,.76);grove(w*.748,745,w*.15,23,.72);
    grove(w*.59,811,w*.289,48,.77);
    grove(0,883,w*.209,46,1.16);grove(0,981,w*.342,43,1.55);
    grove(w*.79,949,w*.17,32,1.42);
    // Shore cairn with offset glancing light.
    ellipse(w*.151,834,38,6,-.03,black+"99");
    for(let j=0;j<3;j++){
      const x=w*.151+[1,-3,3][j],y=821-j*17,a=[31,23,19][j],h=[10,11,7][j];
      g.save();g.translate(x,y);g.rotate([-.12,.05,-.14][j]);
      const rock=g.createRadialGradient(a*.25,-h*.63,2,0,0,a*.95);
      rock.addColorStop(0,light);rock.addColorStop(.57,edge);rock.addColorStop(1,black);
      ellipse(0,0,a,h,0,rock);g.clip();
      g.fillStyle=fade(0,-h,0,h,light+"44",stone+"36",black+"dc");g.fillRect(-a,-h,2*a,2*h);
      for(let i=0;i<145;i++){const u=(rand()-.5)*a*2,v=rand()*h*2-h;ellipse(u,v,.25+rand()*.75,.74,.31,i%2?stone+"82":light+"9c")}
      g.restore();
    }
    fan(.917*w,766,1.71,-1,.16);fan(.852*w,796,.98,1,-.1);fan(.973*w,791,.77);
    outcrop(.837*w,854,w*.228,113,false);outcrop(.79*w,869,w*.1,78,false);grove(.826*w,810,.128*w,33,1.13);
    fan(.046*w,961,1.21,1,.24);fan(.115*w,965,.7,1,.17);
    fan(.734*w,793,.28,-1,.12);
    outcrop(.799*w,980,w*.225,112,false);outcrop(.91*w,1016,w*.205,213,false);grove(w*.87,891,w*.137,36,1.72);
    outcrop(-.05*w,1010,w*.235,71,false);
    for(let i=0;i<22;i++)outcrop(w*(.02+rand()*.282),951+rnd(48),26+rnd(39),9+rnd(21),false);
    glow(.915*w,749,139,101,"#846bff",.12);glow(.071*w,889,139,74,"#67b7ff",.17);
    grove(w*.65,995,w*.32,42,1.37);grove(0,1011,w*.363,38,1.35);
    g.save();g.globalCompositeOperation="source-atop";
    if(sky>.01){
      g.globalAlpha=sky*.97;
      g.fillStyle=fade(0,649,0,1015,"#0c142693","#090f1bbc","#050815db");g.fillRect(0,530,w,510);
    }
    if(c.dusk>.01||c.dawn>.01){
      g.globalAlpha=c.dusk*.39+c.dawn*.22;g.fillStyle=fade(0,617,0,980,"#f3966355","#5e457e82","#191830b0");g.fillRect(0,583,w,457);
    }
    g.restore();
    if(ice){
      g.save();g.globalAlpha=.19;
      g.globalCompositeOperation='source-atop';g.fillStyle='#e1ecff';g.fillRect(0,584,w,445);g.restore();
    }
    const result={w,far,near,...surface(w,c,noise)};cache.set(c,result);return result;
  }

  function far(g,w,t,c){
    const layer=scenery(c,w);
    g.save();g.translate(-w/2,0);
    const drift=4*Math.sin(t*.78);
    g.drawImage(layer.far,-5+drift,0,w+10,715);
    if(c.night>.04&&c.weather==="clear"){
      g.fillStyle="#d3e5ff";
      for(let i=0;i<85;i++){
        const x=w*(.16+(i*47%311)*.00162),y=(i*151%355);
        g.globalAlpha=c.night*(.21+.19*Math.sin(2.72*t+i*1.6));g.fillRect(x,y,.8+i%3*.26,1.25);
      }
    }
    g.restore();
  }
  // Carry the star field behind the type instead of cutting to an unrelated blue.
  function title(g,w,t,c,alpha){
    const sky=cache.get(c)?.far;
    if(!sky)return;
    g.save();
    const r=Math.min(1,Math.max(0,(t-1.72)/1.26));
    g.globalAlpha=.58*alpha;
    g.drawImage(sky,0,0,sky.width,sky.height*.725,-w*.5*(1+.11*r),-18*r,w*(1+.11*r),660+113*r);
    const fade=g.createLinearGradient(0,0,0,712);
    fade.addColorStop(0,'#25345315');fade.addColorStop(.6,'#15233e52');fade.addColorStop(.86,'#13203c9c');fade.addColorStop(1,'#14223f');
    g.globalAlpha=alpha;g.fillStyle=fade;g.fillRect(-w*.5,0,w,713);
    g.fillStyle='#14223f';g.fillRect(-w*.5,712,w,289);
    g.restore();
  }
  return {prepare,pending,tide,far,reflect,dispose,scenery,title};
})();

// 沉钟遗港 · presentation only. The opening also imports this file in a worker.
// Both desktop arenas keep their simulation in private closures. Decorate just
// the active canvas instance, at the existing draw calls, and release it on
// exit. There is no second input listener, simulation, audio source or RAF.
(() => {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const doc = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2, {sin,cos} = Math;
  const clamp = (x,a=0,b=1) => Math.min(b,Math.max(a,x));
  const set = (node,txt) => { if (node.textContent !== txt) node.textContent = txt; };
  const styles = document.createElement('link');
  styles.rel='stylesheet';styles.href='./island-studio.css';
  const blade = new Path2D('M-94 15Q-27 -51 89 6Q-16 -33 -94 15Z');
  const edge = new Path2D('M-74 3Q-18 -36 89 6');
  const shard = new Path2D('M-8 -2 2 -5 10 0 -3 4Z');
  const facet = new Path2D('M-8 -2 10 0 -3 4Z');
  const makeCanvas = (w,h) => {
    const tile=document.createElement('canvas');tile.width=w;tile.height=h;
    return tile.getContext('2d');
  };
  function haze() {
    const c=makeCanvas(640,100);
    for(let i=0;i<67;i++) {
      const x=i*197%640,y=52+14*sin(i*2.13),r=38+20*cos(i*5);
      for (const offset of [-640,0,640]) {
        if (x+offset+r<0 || x+offset-r>640) continue;
        const g=c.createRadialGradient(x+offset,y,0,x+offset,y,r);
        g.addColorStop(0,'#b5dcf33a');g.addColorStop(1,'#88b5d900');
        c.fillStyle=g;c.fillRect(x+offset-r,y-r,2*r,2*r);
      }
    }
    return c.canvas;
  }
  // The atlas paintings meet at source row 461. Only move the distant
  // plate, leaving the quay, character shadows and combat coordinates fixed.
  function skyline(c,raw,port,src,t) {
    const [sx,sy,sw,sh,,,w,h]=src;
    const margin=w*.008, offset=margin*sin(t*.27);
    const clipMoon=sx<540 && sy>11;
    const height=clipMoon ? Math.min(sh,345) : sh;
    raw.drawImage(port,sx,461-height,sw,height,offset-margin,0,w+2*margin,h);
    if (clipMoon && sx===0) {
      // Reframe the moon from the same local painting instead of showing
      // a cut disc along the HUD border in a short, landscape viewport.
      const r=Math.min(w*.042,h*.113), x=w*.293+offset,y=h*.24;
      const halo=c.createRadialGradient(x,y,r,x,y,4.3*r);
      halo.addColorStop(0,'#ffedc78a');halo.addColorStop(1,'#c2deff00');
      c.save();c.fillStyle=halo;raw.fillRect(x-r*5,y-r*5,r*10,r*10);
      const moon=new Path2D();moon.arc(x,y,r,0,tau);c.clip(moon);
      raw.drawImage(port,455,20,82,82,x-r,y-r,r*2,r*2);
      c.fillStyle='#ffeac455';raw.fillRect(x-r,y-r,r*2,r*2);c.restore();
    }
    if (Math.abs(port.width-sx-sw)<.5) {
      const x=(1534-sx)/sw*(w+margin*2)+offset-margin,y=(304-461+height)*h/height;
      const shaft=c.createLinearGradient(x,y,x,h*1.29);
      shaft.addColorStop(0,'#ffcf8d56');shaft.addColorStop(1,'#ffc16c00');
      c.save();c.fillStyle=shaft;
      const rays=new Path2D();
      for(let i=0;i<7;i++) {
        const start=x+(i-3)*w*.012, foot=start+(.065*i-.31)*w;
        rays.moveTo(start,y);rays.lineTo(start+w*.009,y);
        rays.lineTo(foot+w*(.017+.016*(i%3)),h*1.29);rays.lineTo(foot,h*1.29);rays.closePath();
      }
      c.fill(rays);c.restore();
    }
  }
  function sunset(c,raw,tile,w,h,t,room,quiet) {
    c.save();
    const lamp=room===2?.81:room===1?.48:.18;
    const sky=c.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#0d143b50');sky.addColorStop(.29,'#7666a307');
    sky.addColorStop(.47,'#ffc38d23');sky.addColorStop(.55,'#0a163128');sky.addColorStop(1,'#020c2087');
    c.fillStyle=sky;raw.fillRect(0,0,w,h);
    const glow=c.createRadialGradient(w*lamp,h*.27,2,w*lamp,h*.27,h*.53);
    glow.addColorStop(0,'#ffac6757');glow.addColorStop(.48,'#ffae7722');glow.addColorStop(1,'#ff945000');
    c.fillStyle=glow;raw.fillRect(0,0,w,h*.84);
    // Distant mist passes behind the piers. Ground fog and slanting rain
    // travel at separate depths, never in front of bodies or attack zones.
    for(let i=0;i<2;i++) {
      const span=Math.max(w,h*1.6),phase=.51+i*.33+t*(i?-.022:.009);
      const dx=span*(phase-Math.floor(phase));
      const y=h*(i?.43:.29),height=h*(i?.115:.205);
      c.globalAlpha=i?.39:.26;
      raw.drawImage(tile,dx-span,y,span,height);raw.drawImage(tile,dx,y,span,height);
    }
    if(!quiet) {
      for(let j=0;j<2;j++) {
        const rain=new Path2D(),count=Math.min(130,Math.ceil(w*(j?.045:.105)));
        for(let i=0;i<count;i++) {
          const p=(i*.754877+t*(j?.91:.49)+j*.41)%1;
          const x=w*((i*.618+(j?.37:.06)+.16*(1-p))%1),y=p*h*.92;
          const len=(j?16:8)*(1+.31*sin(i*17));
          rain.moveTo(x,y);rain.lineTo(x-len*.31,y+len);
        }
        c.globalAlpha=j?.19:.15;c.strokeStyle='#d0ebfb';c.lineWidth=j?1.1:.78;raw.stroke(rain);
      }
      c.strokeStyle='#b6e2f6';c.lineWidth=.85;
      for(let i=0;i<28;i++) {
        const p=(i*.382+t*.94)%1;
        if(p>.61)continue;
        const ring=new Path2D();
        ring.ellipse(w*((i*.732)%1),h*(.54+.45*((i*.317)%1)),2+p*15,.4+p*2.4,0,0,tau);
        c.globalAlpha=.25*(1-p/.61);raw.stroke(ring);
      }
    }
    c.restore();
  }
  function warning(c,raw,shape,gold) {
    // The native outline is the exact hit area. Keep all secondary marks
    // outside it, including for the full-width rectangular beam.
    const {x,y,rx,ry,line}=shape;
    if(rx<8 || ry<3)return;
    const ink=gold?'#fff1a6':'#ff9376';
    c.save();c.translate(x,y);
    const marks=new Path2D();
    for (const sign of [-1,1]) {
      const edge=sign*(rx+7);
      if(line) {
        for (const v of [-1,1]) {
          for (let i=0;i<4;i++) {
            const u=sign*rx*(.21+.21*i);
            marks.moveTo(u-6,v*(ry+10));marks.lineTo(u,v*(ry+5));marks.lineTo(u+6,v*(ry+10));
          }
        }
      } else {
        marks.moveTo(edge+sign*7,-8);marks.lineTo(edge,0);marks.lineTo(edge+sign*7,8);
        if(gold) {
          marks.moveTo(edge+sign*15,-8);marks.lineTo(edge+sign*8,0);marks.lineTo(edge+sign*15,8);
        }
        const a=sign>0?0:Math.PI;
        for(const v of [-1,1]) {
          const begin=a+v*.52;
          marks.moveTo((rx+6)*cos(begin),(ry+6)*sin(begin));
          marks.ellipse(0,0,rx+6,ry+6,0,begin,a+v*1.21,v<0);
        }
      }
    }
    c.lineCap=c.lineJoin='round';c.strokeStyle='#24192b';c.lineWidth=4.5;raw.stroke(marks);
    c.strokeStyle=ink;c.lineWidth=gold?2.5:1.8;raw.stroke(marks);c.restore();
  }
  function cut(c,raw,heavy) {
    const life=c.globalAlpha, age=1-life;
    c.save();
    // Hold the contact pose for the first 35 ms of the existing slash,
    // then let the two thinner echoes follow it. No game clock is slowed.
    const t=clamp((age-.16)/.84);
    c.rotate(-.55+t*.82);c.scale((heavy?1.36:1)*(.87+.37*t),heavy?1.16:.88);
    const color=heavy?'#ffcd7a':'#8aeee9';
    const tail=c.createLinearGradient(-80,0,70,0);
    tail.addColorStop(0,color+'00');tail.addColorStop(.62,color+'bf');tail.addColorStop(1,'#fffde4');
    for(let j=2;j>=0;j--) {
      c.save();c.rotate(j*.085);c.translate(-j*4,j*6);
      c.globalAlpha=life*(j?.23:.96);c.fillStyle=tail;c.fill(blade);
      c.lineWidth=j?1:1.8;c.strokeStyle=j?color:'#fffef0';raw.stroke(edge);c.restore();
    }
    c.restore();
  }
  function fracture(c,raw,x,y,scale,age) {
    if(age<0 || age>.53)return;
    const f=clamp((age-.035)/.495),spread=1-(1-f)**3;
    c.save();c.translate(x,y);c.scale(scale,scale);
    const ring=new Path2D();
    for(let i=0;i<7;i++) {
      const a=i*tau/7+.26*spread,rx=21+74*spread,ry=16+53*spread;
      ring.moveTo(rx*cos(a),ry*sin(a));ring.ellipse(0,0,rx,ry,0,a,a+.58);
    }
    c.globalAlpha=(1-f)**2;c.lineWidth=3;c.strokeStyle='#fff4b8';raw.stroke(ring);
    for(let i=0;i<19;i++) {
      const a=i*2.39996,d=(.6+.39*sin(i*3.3))*(40+115*spread);
      const u=d*cos(a),v=d*sin(a)*.92+f*f*88-25*spread;
      c.save();c.translate(u,v);c.rotate(a+(i%2?4:-5)*f);
      c.globalAlpha=clamp((1-f)*2.5);
      c.scale((.55+.51*(i%3))*(1-f*.64),1-f*.67);
      c.fillStyle=i%3?'#dfa357':'#91c6d4';c.fill(shard);
      c.strokeStyle='#fff5d1';c.lineWidth=1.2;raw.stroke(shard);
      c.fillStyle='#34485b';c.fill(facet);c.restore();
    }
    c.restore();
  }
  function dress(canvas,host,arcade) {
    const c=canvas.getContext('2d'),tile=haze(),raw={},restore=[];
    const pick=s=>host.querySelector(s);
    const stage=canvas.parentElement, boss=pick('.portBoss'), juice=pick('#v38aBtnJuice');
    const calls=document.createElement('div');
    calls.className='bellCalls';
    calls.innerHTML='<span class="bellWave"></span><span class="bellCue" role="status"></span>';
    stage.append(calls);
    const wave=calls.firstElementChild,cue=calls.lastElementChild;
    let guard,mask,clock=0,last=0,room=0,shape,alert=0,broken=false,brokeAt=-1;
    let quiet=false,firstMove=false,flushing=false,armored=false;
    const stamps=[], bars=[];
    const target=pick('#v38aM3K');
    if(arcade) {
      host.setAttribute('data-bell','');
      guard=document.createElement('div');guard.className='bellGuard';guard.hidden=true;
      guard.innerHTML='<i></i>';pick('#v38aM3Box').append(guard);
      set(pick('#v38aM2K'),'终式能量');
      set(target,'目标生命');
    }
    const still=()=>motion.matches||doc.matches('[data-motion=off],[data-motion=reduced]')||
      host.classList.contains('portReduced') || juice?.getAttribute('aria-pressed')==='false';
    const stopped=()=>document.hidden||doc.matches('[data-window-hidden],[data-game-paused]');
    function flush() {
      flushing=false;
      if(arcade && !armored) {
        broken=false;guard.hidden=true;set(target,'目标生命');
      }
      const state=alert===2?'gold':alert?'wind':broken?'break':'';
      if(cue.dataset.signal!==state) {
        cue.dataset.signal=state;
        set(cue,({gold:'金圈 · 空格闪避',wind:'蓄力 · 注意落点',break:'破甲 · 失衡'})[state]||'');
      }
    }
    function begin(w,h) {
      const now=performance.now();
      quiet=!!still();alert=0;armored=false;stamps.length=bars.length=0;
      if(!stopped())clock+=last?clamp((now-last)/1000,0,.067):0;
      last=now;
      if(!flushing){flushing=true;queueMicrotask(flush);}
      if(!arcade) {
        room=Number(pick('.portClock b').textContent.slice(0,2))-1;
        broken=!!boss?.classList.contains('portBroken');
      }
      if(!broken)brokeAt=-1;
      sunset(c,raw,tile,w,h,quiet?0:clock,room,quiet);
    }
    function shatter(x,y,k) {
      if(brokeAt<0)brokeAt=clock;
      if(!quiet)fracture(c,raw,x,y,k,clock-brokeAt);
    }
    function tap(name,fn) {
      const method=c[name],own=Object.hasOwn(c,name);
      raw[name]=method.bind(c);
      c[name]=fn;
      restore.push(()=>{if(c[name]===fn){if(own)c[name]=method;else delete c[name];}});
    }
    // These are the two existing paint contracts, not a copy of either
    // attack timer. A gold stroke can only be produced by the host's tell.
    const tells=arcade?{'#ff6854':1,'#ffe694':2}:{'#ff5d43':1,'#ffdf69':2};
    tap('ellipse',function(x,y,rx,ry,...args) {
      shape={x,y,rx,ry,line:false};raw.ellipse(x,y,rx,ry,...args);
    });
    if(!arcade)tap('rect',function(x,y,w,h) {
      shape={x:x+w/2,y:y+h/2,rx:w/2,ry:h/2,line:true};raw.rect(x,y,w,h);
    });
    tap('stroke',function(...args) {
      const color=c.strokeStyle,signal=tells[color];
      if(signal && shape && !args.length && (!arcade || (shape.rx===74 && shape.ry===22))) {
        alert=Math.max(alert,signal);
        c.save();c.strokeStyle='#2b1834';c.lineWidth+=3;raw.stroke();c.restore();
        warning(c,raw,shape,signal===2);
        if(arcade){c.save();c.strokeStyle=signal===2?'#ffe486':'#ff7964';c.lineWidth=signal===2?4:2.5;raw.stroke();c.restore();return;}
      }
      if(arcade && !quiet && ['#94faf0','#96faf0','#ffe69e','#fff0c2'].includes(color) &&
        Math.abs(c.lineWidth-4.5*c.globalAlpha)<.001) cut(c,raw,color==='#ffe69e'||color==='#fff0c2');
      raw.stroke(...args);
    });
    tap('drawImage',function(img,...a) {
      if(arcade && a.length===8 && a[1]+a[3]===461 && a[4]===0 && a[5]===0) {
        return skyline(c,raw,img,a,still()?0:clock);
      }
      const sprite=a.length===8 && a[2]===512 && a[3]===512;
      if(arcade && sprite && quiet && c.filter.startsWith('brightness(')) {
        c.save();c.filter='none';raw.drawImage(img,...a);c.restore();return;
      }
      raw.drawImage(img,...a);
      if(arcade && a.length===8 && a[1]===461 && a[3]===384 && a[4]===0) {
        begin(a[6],a[5]+a[7]);
      } else if(!arcade && a.length===4 && a[0]===0 && a[1]===0 && img.width===canvas.width && img.height===canvas.height) {
        begin(a[2],a[3]);
      } else if(sprite) {
        if(!arcade && broken && a[0]===0 && a[1]===0)shatter(0,-56,.84);
        if(arcade && c.filter.startsWith('brightness(')) {
          const intensity=parseFloat(c.filter.slice(11))-1;
          if(quiet || intensity<.99)return;
          if(!mask) {
            const g=makeCanvas(img.width/2,img.height/2);
            g.drawImage(img,0,0,g.canvas.width,g.canvas.height);
            g.globalCompositeOperation='source-in';g.fillStyle='#fffce8';
            g.fillRect(0,0,g.canvas.width,g.canvas.height);mask=g.canvas;
          }
          c.save();c.filter='none';c.globalAlpha*=clamp((intensity-.99)*2.4,0,.89);
          raw.drawImage(mask,a[0]/2,a[1]/2,256,256,...a.slice(4));c.restore();
        }
      }
    });
    tap('fillRect',function(x,y,w,h) {
      if(arcade && h===6 && c.fillStyle==='#070f1d' && (w===92 || w===48)) {
        bars.push({x:x+w/2,y,half:w*.7});
      }
      if(arcade && h===3.5 && (c.fillStyle==='#ffd878'||c.fillStyle==='#92faf0')) {
        const amount=clamp(w/92);
        armored=true;broken=c.fillStyle==='#92faf0';guard.hidden=false;
        guard.toggleAttribute('data-broken',broken);
        guard.firstChild.style.transform='scaleX('+amount+')';
        set(target,broken?'守港人 · 失衡':'生命 · 韧性 '+Math.round(100*amount));
        if(broken)shatter(x+46,y+63,1);
        w=amount*92;
      }
      // Respect reduced motion for the original arcade's small free sparks.
      if(arcade && quiet && w===h && w>2 && w<5.5)return;
      raw.fillRect(x,y,w,h);
    });
    if(arcade) {
      // The first translation following the frame's DPR transform is the
      // legacy camera impulse. Limit only that translation, never a body.
      tap('setTransform',function(...a) {
        firstMove=a.length===6 && !a[1] && !a[2] && !a[4] && !a[5] && pick('#v38aBtnSkipFilm').hidden;
        raw.setTransform(...a);
      });
      tap('translate',function(x,y) {
        if(firstMove) {
          firstMove=false;
          const k=still()?0:.32;
          x=clamp(x*k,-3,3);y=clamp(y*k,-2,2);
        }
        raw.translate(x,y);
      });
      let label;
      tap('strokeText',function(txt,x,y,...a) {
        if(c.strokeStyle==='#050d1a' && c.textAlign==='center') {
          const half=c.measureText(txt).width/2+5;
          x=clamp(x,half,canvas.clientWidth-half);
          // Anchor damage numbers above the whole group. A tall boss must
          // not lose its face or its armor meter under a rapid combo.
          for(const bar of bars) {
            if(Math.abs(x-bar.x)<half+bar.half && y>bar.y-9 && y<bar.y+170)y=bar.y-9;
          }
          while(y>75 && stamps.some(p=>Math.abs(x-p.x)<p.half+half && Math.abs(y-p.y)<20))y-=21;
          label={txt,x,y,half};stamps.push(label);
        }
        raw.strokeText(txt,x,y,...a);
      });
      tap('fillText',function(txt,x,y,...a) {
        if(typeof txt==='string' && txt.startsWith('◆ 战区：')) {
          const name=txt.slice(5);
          room=Number(name.slice(0,2))-1;
          set(wave,name.replace(' · ✦ 极限闪避增伤 +40%',' · 反击 +40%'));
          return;
        }
        if(label?.txt===txt){x=label.x;y=label.y;label=null;}
        raw.fillText(txt,x,y,...a);
      });
    }
    return () => {
      for(const reset of restore)reset();
      calls.remove();guard?.remove();tile.width=tile.height=1;
      if(mask)mask.width=mask.height=1;
      if(arcade)host.removeAttribute('data-bell');
    };
  }
  let arcade, trial;
  function watch(host,main) {
    let canvas,release,controls;
    const footer=main && host.querySelector('#v38aFootControls');
    function sync() {
      const running=main ? !host.hidden && host.dataset.view==='arena' && window.ShoreArcadeV38?.getState().runningMode==='harbor'
        : !host.hidden && host.classList.contains('portOpen');
      const next=running?host.querySelector(main?'#v38aGameCv':'.portLand canvas'):null;
      // Retry can reuse the same canvas but creates a new button row.
      if(next===canvas && controls===footer?.firstElementChild)return;
      controls=footer?.firstElementChild;
      release?.();canvas=next;release=null;
      if(canvas)release=dress(canvas,host,main);
    }
    const observer=new MutationObserver(sync);
    observer.observe(host,{childList:true,attributes:true,attributeFilter:['class','hidden','data-view']});
    if(footer)observer.observe(footer,{childList:true});
    sync();
    return sync;
  }
  window.addEventListener('isle-play',()=>{
    const arena=document.getElementById('v38ArcadeOverlay');
    if(!arena)return;
    if(!styles.isConnected)document.head.append(styles);
    arcade??=watch(arena,true);
    arcade();
  });
  window.addEventListener('pet-page',()=>{
    const combat=document.getElementById('omni-atlas')?.shadowRoot?.getElementById('combat');
    if(combat)trial??=watch(combat,false);
  });
})();
