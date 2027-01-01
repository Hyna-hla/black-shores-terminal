'use strict';
// North atrium. Only the standard, full-motion opening takes this route.
// The atlas still owns focus, playback policy, visibility, skipping and home restoration.
window.ShoreCape=(()=>{
  const clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,u)=>a+(b-a)*u;
  const ramp=(a,b,t)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)};
  const {PI,sin,cos,exp}=Math,TAU=PI*2;
  const paper=window.ShorePlans, origin=paper?.lens;
  const plateRoot=new URL('./cape/',document.currentScript.src);
  // Preserve the water and atmosphere clock during the extra wide shot.
  // The wordmark reaches full opacity before the docking glide, then rests for a clear beat.
  const linger=.8, prepare=0, fullTitle=4.02, hold=2;
  const extra=hold-(4.184-fullTitle), duration=5.92+linger+extra;
  const vertex='#version 300 es\nvoid main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }';
  const fragment='#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec2 iResolution;\nuniform float iTime,night,wet,ice,exposure,dusk,portrait,linger;\nuniform vec4 cam;\nuniform sampler2D sky,coast,isle,mirror,reef,grains;\nout vec4 frag;\n'+window.ShoreOptics+'\nvoid main(){mainImage(frag,gl_FragCoord.xy);}';
  const parts=['sky','far','isle','flip','near'];
  const inputs=['sky','coast','isle','mirror','reef','grains'];
  // Steady response of a damped spring to one harmonic of the sea breeze.
  // Evaluate at transport time so a seek, a long pause and dropped frames all
  // return the same fold. No per-frame integration or independent wind clock.
  function mode(rate,natural,damping,phase){
    const r=rate/natural,k=1-r*r,drag=2*damping*r;
    const gain=1/Math.hypot(k,drag),lag=Math.atan2(drag,k);
    return t=>gain*sin(t*rate+phase-lag);
  }
  const swell=mode(1.83,3.2,.84,.72),ripple=mode(4.16,5.1,.92,2.31);
  const breeze=t=>.76*swell(t)+.24*ripple(t);
  const pressure=weather=>weather==='rain'?1:weather==='snow'?.62:.78;
  // One rectilinear zoom around a fixed point on the lantern deck.
  // The integral of the speed curve has zero velocity and acceleration at both ends.
  const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a));return u*u*u*(10+u*(6*u-15))};
  function camera(t,col){
    const portrait=col.night*(col.weather==='clear'?1:.39);
    const aspect=innerWidth/Math.max(1,innerHeight);
    const base=1.183-.097*clamp((aspect-1.29)/.57)+.739*portrait;
    const u=clamp(t/3.628);
    const remaining=(1-u)**4*(1+4*u+10*u*u);
    const zoom=exp((.403-.143*portrait)*remaining);
    const x=.002,y=.535+.159*portrait;
    const pivotX=x+origin[0]*base,pivotY=y+(origin[1]-.568)*base+.054;
    const dx=pivotX+(x-pivotX)*zoom,axis=pivotY+(y-pivotY)*zoom;
    return [base*zoom,dx,axis,zoom,portrait];
  }
  function resolve(col){
    const weights={day:1-col.night-col.dusk-col.dawn,night:col.night,dusk:col.dusk,dawn:col.dawn};
    if(col.weather!=='clear'){
      // Keep the hue of the low sun under the storm layer, even during a shower.
      const w=(col.weather==='rain'?.72:.54)*(1-col.night*.62-.15*(col.dawn+col.dusk));
      for(const key in weights)weights[key]*=1-w;
      weights.storm=w;
    }
    return Object.entries(weights).filter(([,v])=>v>.0001);
  }
  let disabled=false;
  const highQuality=()=>{try{return localStorage.getItem('shore-cape-quality')==='high'}catch{return false}};
  const floor=min=>devicePixelRatio<1.25&&!highQuality()?1:min;
  // The mobile host supplies only ShoreSky.palette and drives its own transport.
  function standalonePlayback(){
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const root=document.documentElement;
    const allowed=()=>!reduce.matches&&!root.matches('[data-motion=off],[data-motion=reduced]');
    return {allowed,visible:()=>allowed()&&!document.hidden&&!root.hasAttribute('data-window-hidden'),observe(listener){
      const monitor=new MutationObserver(listener);
      monitor.observe(root,{attributes:true,attributeFilter:['data-motion','data-window-hidden']});
      document.addEventListener('visibilitychange',listener);
      reduce.addEventListener('change',listener);
      return ()=>{
        monitor.disconnect();
        document.removeEventListener('visibilitychange',listener);
        reduce.removeEventListener('change',listener);
      };
    }};
  }
  function create(el,tone,manual){
    const playback=window.ShoreSky.playback?.(el)??standalonePlayback();
    if(!playback.allowed())return {still:true,playback,resize(){},dispose(){}};
    if(disabled||!window.WebGL2RenderingContext||!paper||!window.ShoreOptics)return null;
    const context=()=>el.getContext('webgl2',{alpha:false,preserveDrawingBuffer:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'});
    const visible=playback.visible();
    let gl=visible?context():null,program;
    if(visible&&!gl)return null;
    const col=ShoreSky.palette(tone);
    const weights=resolve(col),wind=pressure(col.weather);
    const tex=[],loc={};
    let dead=false,ready=false,last=-1,limit=1,slow=0,latest=0;
    let retry=null,decoded=null,failure=null;
    const pending=new Set();
    const root=el.parentElement;
    function cancelRetry(){
      if(retry!==null)clearTimeout(retry);
      retry=null;
    }
    const onLoss=e=>{e.preventDefault();fallback('graphics context lost')};
    function fallback(reason){
      cancelRetry();
      if(dead||!root.isConnected||root.style.pointerEvents==='none'||disabled)return;
      if(!playback.visible()){failure=reason;return}
      console.warn('Opening · reverting to the built-in harbour',reason);
      disabled=true;
      const t=latest;
      window.ShoreOpening?.replay({manual});
      if(manual)window.ShoreOpening?.seek(t);
    }
    el.addEventListener('webglcontextlost',onLoss);
    function attach(type,src){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    function plate(part){
      return Promise.all(weights.map(async ([key])=>{
        const image=new Image();
        pending.add(image);
        image.decoding='async';image.src=new URL(key+'-'+part+'.webp',plateRoot).href;
        try{await image.decode();return image}finally{pending.delete(image)}
      }));
    }
    function begin(){
      // An opening requested while minimized does not acquire a GPU or decode plates.
      gl??=context();
      if(!gl)return fallback('WebGL2 unavailable');
      program=gl.createProgram();
      attach(gl.VERTEX_SHADER,vertex);
      const debug=manual&&[2,5].includes(window.ShoreCape.debug)?window.ShoreCape.debug:0;
      attach(gl.FRAGMENT_SHADER,debug?fragment.replace('#define DEBUG_MODE 0','#define DEBUG_MODE '+debug):fragment);
      gl.linkProgram(program);
      Promise.all(parts.map(plate)).then(images=>{
        if(dead)return;
        decoded=images;resume();
      }).catch(fallback);
    }
    function bind(i,src){
      gl.activeTexture(gl.TEXTURE0+i);
      const handle=gl.createTexture();tex.push(handle);
      gl.bindTexture(gl.TEXTURE_2D,handle);
      const noise=i===5;
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,noise?gl.REPEAT:gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,noise?gl.REPEAT:gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!noise);
      if(noise)gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,256,256,0,gl.RG,gl.UNSIGNED_BYTE,src);
      else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
    }
    function render(t){
      if(dead||!Number.isFinite(t)||!playback.visible())return;
      latest=t;
      if(!ready||last===t)return;
      const [m,dx,axis,zoom,portrait]=camera(t,col);
      gl.uniform1f(loc.iTime,t);gl.uniform4f(loc.cam,m,dx,axis,zoom);gl.uniform1f(loc.portrait,portrait);
      gl.uniform2f(loc.capeWind,wind*breeze(t),wind*breeze(t-.34));
      gl.drawArrays(gl.TRIANGLES,0,3);last=t;
    }
    function resize(){
      if(dead||!ready||!playback.visible())return;
      const d=Math.min(2,Math.max(devicePixelRatio,floor(1.3)),3456/innerWidth,2160/innerHeight,
        Math.sqrt(4200000/(innerWidth*innerHeight)))*limit;
      const w=Math.max(1,Math.round(innerWidth*d)),h=Math.max(1,Math.round(innerHeight*d));
      if(w!==el.width||h!==el.height){el.width=w;el.height=h;last=-1}
      gl.viewport(0,0,w,h);
      gl.uniform2f(loc.iResolution,w,h);
    }
    function watch(dt,t){
      if(dead||!ready||t<.38||limit<=.72||dt>.16||!playback.visible())return;
      if(dt>.031)slow++;else slow=Math.max(0,slow-1);
      if(slow>=7){slow=0;limit=Math.max(.72,limit-.1);resize()}
    }
    function dispose(){
      if(dead)return;
      dead=true;ready=false;cancelRetry();disconnect();decoded=null;result.onready=null;
      for(const image of pending)image.removeAttribute('src');
      pending.clear();
      el.removeEventListener('webglcontextlost',onLoss);
      if(!gl)return;
      for(const target of tex)gl.deleteTexture(target);
      if(program)gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    const result={cape:true,palette:col,playback,render,resize,dispose,watch,get ready(){return ready},onready:null};
    function prepare(){
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
        throw new Error(gl.getProgramInfoLog(program)+' '+gl.getAttachedShaders(program).map(sh=>gl.getShaderInfoLog(sh)).join('\n'));
      }
      // Composition waits for visibility, even if decoding completed in the
      // background. Reuse one premultiplied scratch surface for all five uploads.
      const scratch=weights.length>1?document.createElement('canvas'):null;
      try{
        decoded.forEach((layers,i)=>{
          if(!scratch){bind(i,layers[0]);return}
          scratch.width=layers[0].width;scratch.height=layers[0].height;
          const ctx=scratch.getContext('2d');
          ctx.globalCompositeOperation='lighter';
          layers.forEach((image,j)=>{ctx.globalAlpha=weights[j][1];ctx.drawImage(image,0,0)});
          bind(i,scratch);
        });
      }finally{
        if(scratch)scratch.width=scratch.height=1;
        decoded=null;
      }
      gl.useProgram(program);
      for(const name of ['iTime','iResolution','night','wet','ice','dusk','dawn','capeWind','portrait','linger','cam','exposure',...inputs])
        loc[name]=gl.getUniformLocation(program,name);
      let seed=0x234a91;
      const noise=new Uint8Array(256*256*2);
      for(let i=0;i<noise.length;i++)noise[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24;
      bind(5,noise);
      inputs.forEach((v,i)=>gl.uniform1i(loc[v],i));
      gl.uniform1f(loc.linger,linger);gl.uniform1f(loc.dusk,col.dusk);gl.uniform1f(loc.dawn,col.dawn);
      gl.uniform1f(loc.night,col.night);gl.uniform1f(loc.wet,col.weather==='clear'?0:1);
      gl.uniform1f(loc.ice,col.weather==='snow'?1:0);
      gl.uniform1f(loc.exposure,tone==='low'?.878:tone==='bright'?1.087:1);
      if(gl.getError()!==gl.NO_ERROR)throw new Error('GPU texture upload');
      // Submit one warm-up frame. The transport already waits for stable
      // presentation before advancing time, so no second frame is needed.
      ready=true;resize();render(latest);
      gl.flush();
      root.dataset.cape='ready';result.onready?.();
    }
    function resume(){
      if(dead||!playback.visible()||root.style.pointerEvents==='none')return cancelRetry();
      if(failure)return fallback(failure);
      if(ready){resize();render(latest);return}
      if(!decoded){
        if(retry===null)retry=setTimeout(()=>fallback('texture timeout'),3500);
        if(!program)try{begin()}catch(error){fallback(error)}
        return;
      }
      cancelRetry();
      try{prepare()}catch(error){fallback(error)}
    }
    const disconnect=playback.observe(resume);
    resume();
    return result;
  }
  // Signed camera-space coordinates. First the girder endpoints, then the finer mullions.
  function pen(){
    let seed=0x4f123e2;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const [x0,y0]=origin;
    const groups=[[],[],[],[]],sparks=[];
    for(const [a,b,c,d,tier] of paper.lines){
      let x=a/8192,y=b/8192,u=c/8192,v=d/8192;
      if(Math.hypot(x-x0,y-y0)>Math.hypot(u-x0,v-y0))[x,y,u,v]=[u,v,x,y];
      const distance=Math.hypot(x-x0,(y-y0)*1.16),l=Math.hypot(u-x,v-y);
      const t0=.055+.82*(1-exp(-3.41*distance))+.092*(3-tier)+rand()*.114;
      groups[tier].push([x,y,u,v,t0,.065+Math.min(.41,2.49*l)+rand()*.091]);
      if(rand()<.36||l>.043)sparks.push([mix(x,u,rand()),mix(y,v,rand()),rand(),rand(),rand(),rand()]);
    }
    const drift=Array.from({length:106},()=>[rand(),rand(),rand(),rand()*TAU]);
    const line=(g,x,y,u,v)=>{g.moveTo(x,y);g.lineTo(u,v)};
    function dial(g,t){
      const alpha=ramp(0,.28,t)*(1-ramp(.61,1.49,t));
      if(alpha<.001)return;
      const k=ramp(.015,.65,t);
      g.save();g.translate(x0,y0);
      g.globalAlpha=.42*alpha;g.strokeStyle='#a4d9eb';g.lineWidth=.00083;
      g.setLineDash([.002,.002,.006,.002]);g.beginPath();
      line(g,-k*.563,0,.538*k,0);line(g,0,-k*.324,0,.442*k);g.stroke();
      g.setLineDash([]);
      for(let i=0;i<3;i++){
        const r=[.089,.167,.18][i],angle=i*.61+.3*t;
        g.globalAlpha=alpha*(i===1?.53:.241);g.beginPath();
        for(let j=0;j<4;j++){
          const a=angle+j*PI/2;
          g.moveTo(r*cos(a),r*sin(a));g.arc(0,0,r,a,a+ramp(.033*i,.71,t)*(i===2?.83:1.526));
        }
        g.stroke();
      }
      g.globalAlpha=alpha*.74;g.beginPath();
      for(let j=0;j<120*k;j++){
        const a=j*TAU/120,r=j%10?.17:.176;
        line(g,.166*cos(a),.166*sin(a),r*cos(a),r*sin(a));
      }
      g.stroke();
      g.beginPath();g.lineWidth=.00154;g.strokeStyle='#ffdf9b';g.arc(0,0,.162,t*4.24-2.16,t*4.24-.77);g.stroke();
      g.restore();
    }
    function construction(g,t){
      if(t>1.883)return;
      dial(g,t);
      let tips=[];
      g.lineJoin='round';g.lineCap='round';
      const weight=Math.min(1.04,1.33/camera(t,g.palette)[0]);
      for(let k=1;k<=3;k++){
        g.lineWidth=[0,.00064,.00093,.00126][k]*weight;g.strokeStyle=k===3?'#e6f9ff':'#a5d9f6';
        g.globalAlpha=[0,.52,.77,.962][k]*(1-ease(.737,1.872,t));g.beginPath();
        for(const [x,y,u,v,start,span] of groups[k]){
          if(t<=start)continue;
          const p=ramp(start,start+span,t),U=mix(x,u,p),V=mix(y,v,p);
          line(g,x,y,U,V);
          if(p<1&&k>1&&Math.abs(x-u)+Math.abs(y-v)>.016)tips.push([U,V]);
        }
        g.stroke();
      }
      g.fillStyle='#ffe299';g.globalAlpha=.965*(1-ramp(.84,1.65,t));
      for(const [x,y] of tips)g.fillRect(x-.00081,y-.00081,.00162,.00162);
    }
    function light(g,t){
      const alpha=ramp(1.05,1.86,t)*(1-ramp(2.841,3.771,t-linger));
      if(alpha<.01)return;
      g.save();g.globalCompositeOperation='screen';
      for(const [x,y,r] of paper.lamps){
        if(r<.22||x<-.264)continue;
        const w=.0056+Math.min(.48,r)*.017;
        const gr=g.createRadialGradient(x,y,0,x,y,w);
        gr.addColorStop(0,'#fff6dc');gr.addColorStop(.115,'#ffc98679');gr.addColorStop(1,'#ffab4200');
        g.fillStyle=gr;g.globalAlpha=alpha*(Math.min(.46,r)+.032);
        g.fillRect(x-w,y-w,2*w,2*w);
        g.fillStyle='#fff7da';g.fillRect(x-.0008,y-.00081,.0016,.00162);
      }
      g.restore();
    }
    function ash(g,t,width){
      if(t<2.92||t>4.74)return;
      const k=ramp(2.965,3.946,t),fade=1-ramp(3.835,4.736,t);
      // The centre stays pinned. The hem follows the same delayed gust as the
      // foreground folds, with enough margin for a portrait preview.
      const force=pressure(g.palette.weather),now=t+linger;
      const lead=force*breeze(now),tail=force*breeze(now-.34);
      const reach=Math.min(.36,width*.38);
      for(let j=0;j<3;j++){
        const phase=j*1.11;
        g.lineWidth=j===1?.0011:.00071;
        g.globalAlpha=k*fade*(j===1?.56:.31);
        g.strokeStyle=j===1?'#f4d397':'#b2dcff';g.beginPath();
        for(let h=0;h<=144;h++){
          const a=TAU*h/144,u=cos(a),flex=u*u;
          const z=.31*sin(a+phase*.19),p=2.2/(2.2-z);
          const lift=flex*mix(lead,tail,.5+.5*u);
          const x=reach*u*(1+.075*sin(2*a+phase)+.033*lift)*p;
          const y=.524+p*(.112*sin(2*a)+.054*flex*cos(a+t*1.53+phase*.25)+.042*lift);
          g.lineTo(x,y);
        }
        g.stroke();
      }
      g.globalCompositeOperation='lighter';
      const [m,dx,axis]=camera(t+linger,g.palette);
      for(const [x,y,h,j,q,b] of sparks){
        const a=ramp(2.969+h*.356,4.194+h*.464,t);
        if(a<=0||a>=1)continue;
        const curve=sin(a*PI),ang=j*TAU,q1=q*1.19+.26;
        const U=mix(dx+x*m,(j-.5)*width*.89,a)+curve*.101*cos(ang+t*1.6);
        const V=mix(axis+(y-.568)*m,.516+.13*sin(ang*2+t*2),a)-curve*(.112+.149*q)*sin(ang*2.76+t*1.9);
        const r=(.00069+.00133*b)*q1;
        g.fillStyle=h<.27?'#fcd49e':'#b3e8ff';g.globalAlpha=curve*(.25+.43*b)*fade;
        g.beginPath();g.arc(U,V,r*.69,0,TAU);g.fill();
      }
      g.globalCompositeOperation='source-over';
    }
    function atmosphere(g,w,t,col){
      const fade=ramp(.41,1.52,t)*(1-ramp(2.94,3.993,t-linger));
      if(fade<=0)return;
      if(col.weather!=='clear'){
        g.save();g.scale(.001,.001);
        window.ShoreSky.fall(g,w*1000,t,col,fade*(col.weather==='rain'?.91:.89));
        g.restore();return;
      }
      g.fillStyle='#eefaff';
      for(let j=0;j<3;j++){
        g.globalAlpha=fade*.315*(1-j*.165);
        g.beginPath();
        for(let i=j;i<drift.length;i+=3){
          const [a,b,f,q]=drift[i],z=.37+j*.42;
          const r=.00041+.00112*f*f;
          const x=(a-.5)*w+t*.006*z+.009*sin(q+t*z),y=b*.96-t*.012*z;
          g.moveTo(x+r,y);g.arc(x,y,r,0,TAU);
        }
        g.fill();
      }
    }
    return (g,t)=>{
      const {width:w,height:h}=g.canvas;
      g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);
      if(t>=4.74+linger)return;
      g.save();g.setTransform(h,0,0,h,w*.5,0);
      const [m,dx,axis]=camera(t,g.palette);
      g.save();g.translate(dx,axis);g.scale(m,m);g.translate(0,-.568);
      construction(g,t);light(g,t);
      g.restore();atmosphere(g,w/h,t,g.palette);ash(g,t-linger,w/h);g.restore();
    };
  }

  function flight({logo,home,stage,skip,progress,renderer},setCovered){
    const root=stage.parentElement;
    root.classList.add('cape');root.style.background='#091a2b';root.dataset.cape='loading';
    const overlay=document.createElement('canvas');
    overlay.className='cape-ink';overlay.setAttribute('aria-hidden','true');
    stage.after(overlay);
    const g=overlay.getContext('2d');g.palette=renderer.palette;
    const lines=pen(),ice=logo.cloneNode(false);
    ice.alt='';ice.src='../vendor/logo-frost.svg';ice.setAttribute('aria-hidden','true');logo.after(ice);
    let last=0,markW,markH,box,previous=-1,gone=false,needsLayout=true;
    const marks=[logo,ice];
    const playback=renderer.playback??window.ShoreSky.playback?.(stage)??standalonePlayback();
    const active=()=>!gone&&root.isConnected&&root.style.pointerEvents!=='none'&&playback.visible();
    function layout(){
      needsLayout=true;
      if(!active()||!renderer.ready)return;
      box=home.getBoundingClientRect();
      if(!box.width||box.left<0)box={left:15,top:17,width:112,height:112*366/1327};
      markW=Math.max(1,Math.min(innerWidth*.455,innerHeight*.731,1100));
      markH=markW*366/1327;
      for(const el of marks){el.style.width=markW+'px';el.style.height=markH+'px'}
      const ratio=Math.min(2,Math.max(floor(1.35),devicePixelRatio),3400/innerWidth,2048/innerHeight,
        Math.sqrt(4200000/(innerWidth*innerHeight)));
      const w=Math.max(1,Math.round(innerWidth*ratio)),h=Math.max(1,Math.round(innerHeight*ratio));
      if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
      previous=-1;needsLayout=false;
    }
    function show(t){
      if(!active()||!Number.isFinite(t))return;
      last=t;
      // Let the host lay out the home page behind the cover. Its particle loop
      // sleeps until the travelling mark is ready, and the modal lock stays on.
      const revealTime=t-linger;
      const outTime=Math.min(revealTime,Math.max(fullTitle,revealTime-extra));
      setCovered(outTime<4.122);
      if(!renderer.ready){
        stage.style.opacity=overlay.style.opacity=logo.style.opacity=ice.style.opacity='0';
        progress.style.transform='scaleX(0)';
        return;
      }
      if(needsLayout)layout();
      // The final frame of the environment is held only once the camera has come to rest.
      const time=Math.min(4.48+linger,t);
      renderer.render(time);
      if(previous!==Math.min(4.75+linger,t)){lines(g,t);previous=Math.min(4.75+linger,t)}
      const enter=ramp(0,.409,t),exit=ramp(4.387,5.878,outTime);
      root.style.background=t<.414?'rgba(9,26,43,.997)':'';
      // Prevent Chromium from deferring the first home paint until the midpoint of the fade.
      stage.style.opacity=String((.002+.996*enter)*(1-exit));overlay.style.opacity=String(.002+.998*enter);
      const mask=ramp(3.178,fullTitle,revealTime);
      const travel=.63*ramp(4.184,5.834,outTime)+.37*ease(4.184,5.834,outTime),sweep=sin(PI*travel);
      const scale=mix(1+.036*(1-mask),box.width/markW,travel)-.025*sweep;
      const x=mix(innerWidth*.5,box.left+box.width*.5,travel)+innerWidth*.018*sweep;
      const y=mix(innerHeight*.497,box.top+box.height*.5,travel)-innerHeight*.052*sweep;
      const transform='translate('+(x-scale*markW*.5).toFixed(3)+'px,'+(y-scale*markH*.5).toFixed(3)+'px) scale('+scale.toFixed(6)+')';
      for(const m of marks)m.style.transform=transform;
      ice.style.opacity=String(ramp(3.224,3.842,outTime)*(1-ramp(4.902,5.41,outTime)));
      logo.style.opacity=String(ramp(3.70,4.08,outTime));
      ice.style.maskImage=mask>=1?'none':'linear-gradient(103deg,#000 '+(mask*162-62)+'%,transparent '+(mask*162-1)+'%)';
      skip.style.opacity=String(1-ramp(4.59,4.98,outTime));
      progress.style.transform='scaleX('+clamp(t/duration)+')';
      progress.style.opacity=String(1-ramp(4.25,5.31,outTime));
    }
    let warm=0,stable=0,started=false;
    renderer.onready=()=>{
      if(!active())return;
      layout();
      show(last);
      if(last===0){lines(g,.74);previous=-1}
      warm=performance.now();
    };
    function next(t,dt){
      if(!active()||!Number.isFinite(dt))return t;
      if(!renderer.ready)return 0;
      if(!started){
        stable=dt<.022?stable+1:0;
        const waiting=performance.now()-warm;
        if((stable<5||waiting<93)&&waiting<376)return 0;
        started=true;return 0;
      }
      renderer.watch(dt,t);
      return t+Math.min(Math.max(dt,0),.054);
    }
    function dispose(){
      if(gone)return;
      gone=true;renderer.onready=null;
      overlay.width=overlay.height=1;overlay.remove();ice.remove();
    }
    return {duration,prepare,layout,show,next,freeze(){stable=0},dispose};
  }
  return {create,flight};
})();
