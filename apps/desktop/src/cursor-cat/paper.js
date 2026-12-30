'use strict';

// One screen glyph, in its original typeface. There is deliberately no
// text fallback. Only a pre-isolated RGBA mask may enter the choreography.
(() => {
  const styles=['carry','toss','plane'];
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
  const mix=(a,b,t)=>a+(b-a)*t;
  const sin=Math.sin,cos=Math.cos,PI=Math.PI;
  const point=(x,y)=>({x,y});
  function create({x,y,area,scale=1,turn=0,style,origin,reduce=false,start=0,dir,desktop=false,revealed=false}){
    if(!origin?.rgba || origin.rgba.length!==origin.pw*origin.ph*4 || !origin.w || !origin.h)return null;
    const size=clamp(scale,.82,1.28);
    const l=area.x,r=l+area.width,t=area.y,b=t+area.height;
    x=clamp(x,l+24*size,r-24*size);
    y=clamp(y,t+25*size,b-28*size);
    const {x:sx,y:sy}=origin;
    if(sx<l||sx>=r||sy<t||sy>=b)return null;
    dir=dir||((r-x>x-l)?1:-1);
    const reach=(dir>0?r-x:x-l)/size;
    const kind=styles.includes(style)?style:styles[turn%styles.length];
    const distance=Math.hypot(sx-x,sy-y);
    const catchAt=clamp(288+distance*(desktop?1.15:1.91),430,902);
    const arrive=catchAt+clamp(316+distance*1.81,632,964);
    const release=arrive+({carry:285,toss:455,plane:670}[kind]);
    const end=reduce?1280:release+({carry:663,toss:905,plane:1040}[kind]);
    const color='#'+origin.bg.toString(16).padStart(6,'0');
    const light=((origin.bg>>16)*.299+(origin.bg>>8&255)*.587+(origin.bg&255)*.114)>132;
    return {kind,x,y,dir,size,sx,sy,origin,desktop,revealed,color,light,distance,
      reach,above:Math.max(0,(y-t)/size-18),below:Math.max(0,(b-y)/size-20),
      start,catchAt,arrive,release,end,reduce,area};
  }
  // The wrist, paw and flying cutout share a single point of contact.
  function hand(a,ms){
    const {dir:d,size:s,x,y,kind,sy,sx}=a;
    const m=ms-a.arrive;
    if(ms<=a.catchAt){
      const u=smooth((ms-22)/(a.catchAt-65));
      return point(mix(x,sx,u),mix(y,sy,u)-Math.min(25*s,a.distance*.14)*sin(PI*u));
    }
    if(m<=0){
      const rise=smooth((ms-a.catchAt)/177);
      const u=smooth((ms-a.catchAt-113)/(a.arrive-a.catchAt-113));
      const arc=Math.min(38*s,Math.max(0,Math.min(sy,y)-a.area.y-23*s));
      const lift=Math.min(16*s,Math.max(0,sy-a.area.y-16*s));
      return point(mix(sx,x,u)+d*3*s*sin(PI*u),
        mix(sy-lift*rise,y,u)-arc*sin(PI*u)-(!a.desktop?3.6*s*Math.abs(sin(u*PI*3)):0));
    }
    let dx=0,dy=0;
    if(kind==='carry'){
      const tuck=smooth(m/285);
      dx=7*tuck;dy=-6*sin(tuck*PI)+7*tuck;
    }else if(kind==='toss'){
      const pull=smooth((m-18)/245),cast=smooth((m-263)/192);
      dx=-17*pull+42*cast;
      dy=6*sin(PI*clamp(m/126))+7*pull-31*cast;
    }else{
      const fold=clamp((m-64)/407),send=smooth((m-484)/186);
      dx=-6*sin(fold*PI)+21*send;
      dy=5*sin(PI*clamp(m/142))-8*smooth(m/267)+4*sin(fold*4*PI)-9*send;
    }
    return point(x+d*dx*s,y+clamp(dy,-a.above,a.below)*s);
  }
  const polygon=(ctx,pts,fill,edge)=>{
    ctx.beginPath();ctx.moveTo(pts[0],pts[1]);
    for(let i=2;i<pts.length;i+=2)ctx.lineTo(pts[i],pts[i+1]);
    ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(edge){ctx.strokeStyle=edge;ctx.stroke()}
  };
  const box=(ctx,x,y,w,h,r,fill,edge)=>{
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(edge){ctx.strokeStyle=edge;ctx.stroke()}
  };
  function star(ctx,x,y,r,fill){
    ctx.beginPath();ctx.moveTo(x,y-r*1.24);
    for(let j=0;j<4;j++){
      const a=j*PI/2;
      ctx.quadraticCurveTo(x+.17*r*(cos(a)+sin(a)),y+.17*r*(sin(a)-cos(a)),x+r*cos(a),y+1.24*r*sin(a));
    }
    ctx.fillStyle=fill;ctx.fill();
  }
  function burst(ctx,t,dist){
    if(t<=0||t>=1)return;
    ctx.save();ctx.globalAlpha*=sin(PI*t)**.65;
    for(let i=0;i<7;i++){
      const h=(i+.5)*2*PI/7;
      const r=dist*(.3+.75*(1-(1-t)**2))*(.84+.12*(i%3));
      const x=cos(h)*r,y=sin(h)*r+6*t*t;
      star(ctx,x,y,(i%2?3:4.5)*(1-.53*t),'#18486e');
      star(ctx,x,y,(i%2?2.3:3.7)*(1-.53*t),i%2?'#a1f3ff':'#ffdf7f');
    }
    ctx.restore();
  }
  function cutout(a){
    if(!a.bitmap){
      const g=a.origin;
      const image=document.createElement('canvas');
      image.width=g.pw;image.height=g.ph;
      const ctx=image.getContext('2d');
      const px=ctx.createImageData(g.pw,g.ph);
      px.data.set(g.rgba);
      ctx.putImageData(px,0,0);
      a.bitmap=image;
    }
    return a.bitmap;
  }
  function source(ctx,a,ms){
    const {w,h}=a.origin;
    const t=ms-a.catchAt;
    const strength=smooth((t+360)/200)*(1-smooth((t+35)/150));
    if(strength>0&&!a.reduce){
      ctx.save();
      ctx.globalAlpha*=strength;
      const x=w/2+3.1,y=h/2+3.1;
      ctx.strokeStyle=a.light?'#008f9c':'#83eaff';ctx.lineCap='round';ctx.lineWidth=1.45;
      const pad=3*(1-strength);
      for(let side of [-1,1])for(let row of [-1,1]){
        ctx.beginPath();
        ctx.moveTo(side*(x+pad),row*(y-4+pad));
        ctx.lineTo(side*(x+pad),row*(y+pad));ctx.lineTo(side*(x-4+pad),row*(y+pad));
        ctx.stroke();
      }
      ctx.restore();
    }
    if(t<0||a.revealed||a.reduce)return;
    // Erase only on the transparent overlay. The source window is never
    // written to, selected or moved. A new key instantly dismisses this.
    const opacity=1-smooth((t-Math.min(680,a.arrive-a.catchAt-65))/153);
    if(opacity>0){
      ctx.globalAlpha*=opacity;ctx.fillStyle=a.color;
      ctx.fillRect(-w/2,-h/2,w,h);
    }
  }
  // The desktop avatar has a separate, fixed hit target. A telescoping
  // claw reaches across the page without moving that target or the avatar.
  function cord(ctx,a,p){
    const x=p.x-a.x,y=p.y-a.y,dist=Math.hypot(x,y);
    if(dist<6)return;
    ctx.save();ctx.rotate(Math.atan2(y,x));ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(-dist/2,0);
    ctx.quadraticCurveTo(0,-Math.min(29,dist*.14),dist/2,0);
    ctx.strokeStyle='#163850cb';ctx.lineWidth=3.6;ctx.stroke();
    ctx.strokeStyle='#a1e4e2';ctx.lineWidth=1.65;ctx.stroke();
    ctx.setLineDash([2,9]);ctx.strokeStyle='#fff5b3';ctx.lineWidth=1.92;ctx.stroke();
    ctx.restore();
  }
  function claw(ctx,a,ms){
    const k=smooth((ms-a.catchAt+135)/132)*(1-smooth((ms-a.release+52)/103));
    const reach=clamp(Math.max(a.origin.w,a.origin.h)*.53/a.size,8,16);
    const x=reach+8-6*k;
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const d of [-1,1]){
      ctx.save();ctx.scale(d,1);
      ctx.beginPath();ctx.moveTo(0,-reach-7);
      ctx.lineTo(x*.83,-reach-5);ctx.lineTo(x,-3);ctx.lineTo(x-3,3);
      ctx.strokeStyle='#173b59';ctx.lineWidth=5;ctx.stroke();
      ctx.strokeStyle='#fdf4d9';ctx.lineWidth=2.6;ctx.stroke();ctx.restore();
    }
    box(ctx,-6,-reach-11,12,8,3.5,'#e8a34d','#244666');
    star(ctx,0,-reach-7,3,'#fff9df');
  }
  function launch(a,t){
    const p=hand(a,a.release),s=a.size,d=a.dir;
    const up=Math.max(0,a.above+(p.y-a.y)/s);
    const down=Math.max(0,a.below+(a.y-p.y)/s);
    const room=Math.max(8,a.reach-21-Math.abs(p.x-a.x)/s);
    if(a.kind==='toss'){
      const u=clamp(t/.76),v=clamp((t-.76)/.24);
      return point(p.x+d*s*Math.min(room,149)*(.86*u+.14*v),
        p.y+s*(Math.min(45,down)*u*u-Math.min(76,up)*4*u*(1-u)-Math.min(12,up)*4*v*(1-v)));
    }
    return point(p.x+d*s*Math.min(room,248)*(1-(1-t)**1.32),
      p.y+s*(-Math.min(59,up)*sin(t*PI*.84)+Math.min(16,down)*sin(2*t*PI)));
  }
  function flight(ctx,a,ms,p){
    const t=clamp((ms-a.release)/(a.end-a.release));
    if(!t||t>=1)return;
    ctx.save();
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.globalAlpha*=smooth(t/.1)*(1-smooth((t-.72)/.25));
    for(let line=0;line<3;line++){
      ctx.beginPath();
      for(let i=0;i<=12;i++){
        const k=clamp(t-(.04+(12-i)*.013)*(line===1?1.34:1));
        const q=launch(a,k);
        const x=(q.x-p.x)/a.size,y=(q.y-p.y)/a.size+(line-1)*4;
        if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.strokeStyle='#254d716b';ctx.lineWidth=line===1?3.4:2.1;ctx.stroke();
      ctx.strokeStyle=line===1?'#ffe59b':'#a7f4ff';ctx.lineWidth=line===1?2:1.1;ctx.stroke();
    }
    ctx.restore();
  }
  function plane(ctx){
    ctx.lineJoin='round';ctx.lineWidth=1.45;
    polygon(ctx,[-16,-12,21,-2,-10,13,-8,3],'#d1ebff','#215071');
    polygon(ctx,[-16,-12,21,-2,-8,3],'#fffef1','#215071');
    polygon(ctx,[-8,3,-10,13,19,-2],'#6db5d5','#215071');
    polygon(ctx,[-4,6,-2,12,21,-2],'#ffdc81','#215071');
    polygon(ctx,[-8,3,-18,6,-2,12,21,-2],'#fff8e2','#215071');
  }
  function mail(ctx,t){
    const seal=smooth((t-.18)/.37);
    const y=(1-seal)*-16+seal*6;
    ctx.lineWidth=1.35;ctx.lineJoin='round';
    box(ctx,-18,-8,36,21,4,'#eafaff','#225279');
    polygon(ctx,[-17,-7,0,y,17,-7],'#8dd2e9','#225279');
    polygon(ctx,[-17,12,-1,1,17,12],'#d1ecf6','#396583');
    if(seal>.55){
      polygon(ctx,[-17,-7,0,y,17,-7],'#fff9e2','#225279');
      star(ctx,0,5,5.4,'#ac562f');star(ctx,0,5,4,'#ffdd74');
    }
  }
  function paint(a,ms,draw){
    if(!a||ms<0||ms>=a.end)return;
    const {size:s,dir:d,kind,origin:g}=a;
    const layer=(key,x,y,alpha,paintLocal,absolute=false)=>{
      if(alpha<=0)return;
      draw(key,x,y,ctx=>{
        ctx.save();if(!absolute)ctx.scale(s,s);
        ctx.globalAlpha*=clamp(alpha);paintLocal(ctx);ctx.restore();
      });
    };
    if(a.reduce){
      const alpha=smooth(ms/170)*(1-smooth((ms-900)/355));
      layer(1,a.x+d*35*s,a.y,alpha,ctx=>{
        ctx.shadowColor=a.color;ctx.shadowBlur=3;
        const z=clamp(18/g.h,.68,1.3);
        ctx.scale(z,z);ctx.drawImage(cutout(a),-g.w/2,-g.h/2,g.w,g.h);
      });
      return;
    }
    const grip=hand(a,ms),lift=ms-a.catchAt;
    const post=clamp((ms-a.release)/(a.end-a.release));
    if(lift>-364&&lift<840)layer(0,a.sx,a.sy,1,ctx=>source(ctx,a,ms),true);
    if(a.desktop&&ms<a.release+125){
      const alpha=smooth(ms/140)*(1-smooth((ms-a.release-5)/120));
      layer(5,(a.x+grip.x)/2,(a.y+grip.y)/2,alpha,ctx=>cord(ctx,a,grip),true);
      layer(2,grip.x,grip.y,alpha,ctx=>claw(ctx,a,ms));
    }
    if(lift<0)return;
    let px=grip.x,py=grip.y;
    const pluck=smooth(lift/190);
    const settle=sin(PI*clamp(lift/190));
    const walk=smooth((lift-110)/(a.arrive-a.catchAt-110));
    let zoom=mix(1,clamp(22*s/g.h,.72,2.1),pluck)+.12*settle;
    let angle=d*(-.22*settle+.08*sin(walk*PI*4));
    let alpha=1;
    if(kind==='carry'){
      const shut=smooth((ms-a.release+90)/244);
      zoom*=1-.65*shut;alpha*=1-smooth((ms-a.release+31)/177);
    }else if(kind==='toss'){
      angle+=d*(-.54*smooth((ms-a.arrive-44)/225)+.85*smooth((ms-a.arrive-251)/204)+post*6.57);
      if(post){
        const pos=launch(a,post);px=pos.x;py=pos.y;
        zoom*=1-.31*post;alpha*=1-smooth((post-.83)/.17);
      }
    }else{
      const fold=smooth((ms-a.arrive-127)/312);
      zoom*=1-.57*fold;alpha=1-smooth((fold-.44)/.56);angle+=d*fold*.9;
    }
    layer(1,px,py,alpha,ctx=>{
      if(kind==='toss'&&post) {
        ctx.save();ctx.scale(s,s);flight(ctx,a,ms,{x:px,y:py});ctx.restore();
      }
      const image=cutout(a);
      ctx.rotate(angle);ctx.scale(zoom,zoom);
      if(pluck>.07){
        // Keep the original ink. A fine rim from the source background keeps
        // dark text legible as it crosses a similarly dark desktop.
        ctx.save();ctx.shadowColor=a.color;ctx.shadowBlur=2*devicePixelRatio;
        ctx.globalAlpha*=pluck;
        for(let i=0;i<5;i++){
          ctx.shadowOffsetX=cos(i*2*PI/5)*devicePixelRatio;
          ctx.shadowOffsetY=sin(i*2*PI/5)*devicePixelRatio;
          ctx.drawImage(image,-g.w/2,-g.h/2,g.w,g.h);
        }
        ctx.restore();
      }
      ctx.drawImage(image,-g.w/2,-g.h/2,g.w,g.h);
    },true);
    if(lift<326)layer(3,a.sx,a.sy,1,ctx=>burst(ctx,lift/326,27));
    if(kind==='plane'&&ms>a.arrive+228){
      const fold=smooth((ms-a.arrive-228)/235);
      const pos=post?launch(a,post):grip;
      layer(4,pos.x,pos.y,fold*(1-smooth((post-.79)/.21)),ctx=>{
        flight(ctx,a,ms,pos);
        ctx.scale(d,1);ctx.rotate(-.23+.14*cos(post*PI*2));
        const z=(.35+.65*fold)*(1-.43*post);
        ctx.scale(z,z);plane(ctx);
      });
      if(ms>=a.arrive+355&&ms<a.arrive+662)layer(3,grip.x,grip.y,1,ctx=>burst(ctx,(ms-a.arrive-355)/307,30));
    }
    if(kind==='carry'&&ms>a.release-127){
      const u=smooth((ms-a.release+127)/236);
      const pos=hand(a,a.release);
      const mx=pos.x+d*14*s*post,my=pos.y-13*s*post;
      layer(4,mx,my,u*(1-smooth((post-.67)/.33)),ctx=>{
        ctx.translate(0,13*(1-u));ctx.rotate(d*(-.08+.27*post));
        const z=(.6+.4*u)*(1-.58*smooth((post-.47)/.53));
        ctx.scale(z,z);mail(ctx,post);
      });
      if(post>.24)layer(3,mx,my,1,ctx=>burst(ctx,(post-.24)/.76,32));
    }
    if(kind==='toss'&&post>.67){
      const p=launch(a,.76);
      layer(3,p.x,p.y,1,ctx=>burst(ctx,(post-.67)/.33,34));
    }
  }
  function draw(ctx,a,ms){
    paint(a,ms,(_id,x,y,fn)=>{
      ctx.save();ctx.translate(x,y);fn(ctx);ctx.restore();
    });
  }
  function surface(){
    const slots=[];
    function clear(){
      for(const item of slots)if(item){
        item.canvas.hidden=true;
        item.ctx.setTransform(1,0,0,1,0,0);
        item.ctx.clearRect(0,0,item.canvas.width,item.canvas.height);
      }
    }
    function render(a,ms){
      let used=0;
      paint(a,ms,(id,x,y,fn)=>{
        const side=id===5?Math.ceil(a.distance+78):id===0?132:186;
        if(!slots[id]){
          const canvas=document.createElement('canvas');
          canvas.setAttribute('aria-hidden','true');
          canvas.className='paper-layer';
          canvas.style.zIndex=String([1,4,3,6,5,2][id]);canvas.dataset.layer=String(id);
          canvas.style.width=canvas.style.height=side+'px';
          document.body.appendChild(canvas);
          slots[id]={canvas,ctx:canvas.getContext('2d')};
        }
        const {canvas,ctx}=slots[id];
        if(id===5)canvas.style.width=canvas.style.height=side+'px';
        const dpr=devicePixelRatio||1;
        const px=Math.ceil(side*dpr);
        if(canvas.width!==px)canvas.width=canvas.height=px;
        const left=Math.round((x-side/2)*dpr)/dpr,top=Math.round((y-side/2)*dpr)/dpr;
        canvas.style.transform='translate3d('+left+'px,'+top+'px,0)';
        canvas.hidden=false;
        ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,px,px);
        ctx.setTransform(dpr,0,0,dpr,(x-left)*dpr,(y-top)*dpr);
        fn(ctx);used|=1<<id;
      });
      for(let id=0;id<slots.length;id++)if(slots[id]&&!(used&(1<<id)))slots[id].canvas.hidden=true;
    }
    return {render,clear};
  }
  window.ShorePaper={create,hand,paint,draw,surface,styles};
})();

