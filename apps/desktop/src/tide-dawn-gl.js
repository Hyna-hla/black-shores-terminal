'use strict';
// One GPU instance per textured strip, line or light in the original 1000-unit
// coordinate system. The 2D path stays available for devices without WebGL2.
window.ShoreDawnGL=(()=>{
  const {sin,cos,exp,PI,min,max,abs}=Math,TAU=2*PI;
  const clamp=n=>min(1,max(0,n)),mix=(x,y,a)=>x+(y-x)*a;
  const ramp=(a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x)};
  const sky=window.ShoreSky;
  const vertex=`#version 300 es
    precision highp float;
    layout(location=0) in vec4 rect;
    layout(location=1) in vec4 uvOrColour;
    layout(location=2) in vec2 mode;
    uniform vec2 viewport;
    uniform float pixel;
    out vec2 uv;
    flat out vec4 tint;
    flat out vec2 shape;
    flat out float kind;
    void main(){
      vec2 q=vec2(gl_VertexID & 1, gl_VertexID >> 1);
      vec2 p;
      kind=mode.y;
      shape=vec2(0.);
      if(kind<0.){
        p=rect.xy+q*rect.zw;
        uv=uvOrColour.xy+q*uvOrColour.zw;
        tint=vec4(mode.x);
      }else{
        vec2 dif=rect.zw-rect.xy;
        float len=length(dif);
        vec2 tangent=len>0.0001 ? dif/len : vec2(1.,0.);
        vec2 normal=vec2(-tangent.y,tangent.x);
        float pad=mode.x+pixel;
        uv=vec2(mix(-pad,len+pad,q.x),mix(-pad,pad,q.y));
        p=rect.xy+tangent*uv.x+normal*uv.y;
        shape=vec2(len,mode.x);
        tint=vec4(uvOrColour.xyz*uvOrColour.w,uvOrColour.w);
      }
      gl_Position=vec4(p/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    }`;
  const fragment=`#version 300 es
    precision highp float;
    precision highp int;
    uniform sampler2D painting;
    uniform float pixel;
    uniform vec2 mark;
    uniform vec4 haze;
    in vec2 uv;
    flat in vec4 tint;
    flat in vec2 shape;
    flat in float kind;
    out vec4 colour;
    // Screen-locked Bayer thresholds. Zero mean, less than one 8-bit step
    // in either direction, even while the sky texture tracks the camera.
    float bayer2(ivec2 p){
      return float(((p.x ^ p.y) & 1)*2+(p.y & 1));
    }
    float dither(){
      ivec2 p=ivec2(gl_FragCoord.xy);
      return (4.*bayer2(p)+bayer2(p >> 1)-7.5)*(1.5/(16.*255.));
    }
    void main(){
      if(kind<0.){
        vec4 ink=texture(painting,uv);
        if(kind < -3.5){
          // Only the two backing plates meet at y=631. Scatter through a
          // shallow layer of spray and a wider veil, behind the silhouettes.
          if(kind > -5.5){
            float depth=369.-gl_FragCoord.y*pixel;
            float height=abs(depth)*(depth>0. ? 1.43 : 1.);
            float spray=1.-smoothstep(0.,27.,height);
            float air=1.-smoothstep(0.,102.,height);
            ink.rgb=mix(ink.rgb,haze.rgb*ink.a,haze.a*(.35*spray+.11*air));
          }
          // Roll the RGB triplet together, keeping the premultiplied edge
          // of the solar disk, lantern and mist completely transparent.
          float peak=max(ink.r,max(ink.g,ink.b));
          float knee=max(peak-.8*ink.a,0.);
          ink.rgb*=1.-knee*knee/max(.0001,ink.a*(knee+.77*ink.a));
          ink.rgb=clamp(ink.rgb+ink.a*dither(),vec3(0.),vec3(ink.a));
        }else if(kind < -1.5){
          float sweep=uv.x*.945+uv.y*.055;
          float reveal=1.-smoothstep(mark.x*1.45-.4,mark.x*1.45-.06,sweep);
          float wipe=kind < -2.5 ? smoothstep(mark.y-.002,mark.y+.002,uv.x) : 1.;
          ink*=reveal*wipe;
        }
        colour=tint*ink;
      }else{
        float dx=uv.x-clamp(uv.x,0.,shape.x);
        float d=length(vec2(dx,uv.y));
        float a=clamp((shape.y-d)/pixel+.5,0.,1.);
        if(kind>.5)a*=exp(-4.*d*d/max(.00001,shape.y*shape.y));
        colour=tint*a;
      }
    }`;
  function compile(gl){
    const program=gl.createProgram();
    try{
      for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const shader=gl.createShader(type);
        try{
          gl.shaderSource(shader,code);gl.compileShader(shader);
          if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('Dawn shader: '+gl.getShaderInfoLog(shader));
          gl.attachShader(program,shader);
        }finally{gl.deleteShader(shader)}
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Dawn program: '+gl.getProgramInfoLog(program));
      return program;
    }catch(error){
      gl.deleteProgram(program);
      throw error;
    }
  }
  function painted(w,h,paint){
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const g=canvas.getContext('2d',{willReadFrequently:true});
    paint(g,w,h);
    return canvas;
  }
  // Replays can reuse one tiny drawing surface without a synchronous context
  // loss on the handoff frame. All per-screen textures are released each time.
  let spare=null;
  function create({renderer,stage,logo,night,playback=sky.playback(stage),onContextChange}){
    const layers=renderer.layers, c=renderer.palette;
    if(!playback.visible()||!layers?.draft?.geometry||!window.WebGL2RenderingContext)return null;
    const canvas=spare||document.createElement('canvas');spare=null;
    canvas.setAttribute('aria-hidden','true');
    canvas.dataset.dawn='webgl2';
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,depth:false,stencil:false,antialias:false,powerPreference:'high-performance'});
    if(!gl||gl.isContextLost())return null;
    const {groups,pins,anchors,strokes}=layers.draft.geometry;
    const data=new Float32Array(10*max(8192,4096+layers.embers.length*4));
    let program,buffer,view,pixel,mark,images={};
    let k,px,ox,used=0,prepared=false,dead=false;
    function init(){
      program=compile(gl);buffer=gl.createBuffer();
      view=gl.getUniformLocation(program,'viewport');pixel=gl.getUniformLocation(program,'pixel');
      mark=gl.getUniformLocation(program,'mark');
      gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
      for(let i=0;i<3;i++){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,i===2?2:4,gl.FLOAT,false,40,i*16);
        gl.vertexAttribDivisor(i,1);
      }
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      const mist=[1,3,5].map(i=>mix(parseInt(c.sky[4].slice(i,i+2),16),
        parseInt(c.sky[3].slice(i,i+2),16),.28+.12*c.dawn)/255);
      gl.uniform4f(gl.getUniformLocation(program,'haze'),...mist,1-.26*c.night);
      resize();
    }
    function lost(event){
      event.preventDefault();
      program=buffer=view=pixel=mark=null;
      images={};prepared=false;used=0;
      onContextChange?.(false);
    }
    function restored(){
      // Rebuild lazily on the next visible frame, including manual replay.
      onContextChange?.(true);
    }
    function texture(key,source,mips=false){
      const tex=gl.createTexture();images[key]=tex;
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      if(mips)gl.generateMipmap(gl.TEXTURE_2D);
    }
    function resize(){
      if(canvas.width!==stage.width||canvas.height!==stage.height){
        canvas.width=stage.width;canvas.height=stage.height;
      }
      px=1000/canvas.height;k=canvas.width*px;ox=.458*k;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(view,k,1000);gl.uniform1f(pixel,px);
    }
    function bake(){
      const harbor=window.ShoreHarbor.scenery(c,k);
      for(const key of ['sky','water','beacon'])texture(key,layers[key]);
      for(const key of ['far','near','spark','slope'])texture(key,harbor[key]);
      texture('sun',painted(720,830,g=>sky.horizon(g,360,631,0,k,c,true)));
      if(c.night>.29)texture('moon',painted(320,320,g=>sky.moon(g,160,160,c)));
      texture('ray',painted(480,162,g=>{
        g.scale(1,162/322);
        g.fillStyle=window.ShoreLight.beam(g,0,260,480,c);g.fillRect(0,0,480,322);
      }));
      texture('glow',painted(768,384,g=>{
        const gr=g.createRadialGradient(384,192,0,384,192,192);
        gr.addColorStop(0,'#fff8e1');gr.addColorStop(.046,'#ffedc7df');
        gr.addColorStop(.15,'#ffdf9662');gr.addColorStop(.36,'#ffcc7b28');
        gr.addColorStop(.68,'#ffce8b0b');gr.addColorStop(1,'#ffda8100');
        g.fillStyle=gr;g.fillRect(192,0,384,384);
        const edge=g.createLinearGradient(0,0,768,0);
        edge.addColorStop(0,'#fff3d500');edge.addColorStop(.5,'#fff3d5dc');edge.addColorStop(1,'#fff3d500');
        g.fillStyle=edge;g.fillRect(0,191,768,2);
        g.beginPath();
        for(let j=0;j<8;j++){
          const r=192*(j%2?.02:j%4?.21:.49);g.lineTo(384+cos(j*PI/4)*r,192+sin(j*PI/4)*r);
        }g.fill();
      }),true);
      texture('scatter',painted(1920,850,g=>{
        g.translate(1304,860-192-631);window.ShoreLight.scatter(g,0,1.48,c,1,1);
      }));
      texture('fog',painted(768,512,(g,w,h)=>{
        g.scale(w/k,h/1000);
        const gr=g.createLinearGradient(k*.31,0,k*.69,1000);
        gr.addColorStop(0,c.fog[0]);gr.addColorStop(.42,c.fog[1]);
        gr.addColorStop(.56,c.fog[1]);gr.addColorStop(1,c.fog[2]);
        g.fillStyle=gr;g.fillRect(0,0,k,1000);
      }));
      if(c.night>.04){
        texture('nightSky',painted(768,512,(g,w,h)=>{
          g.scale(w/k,h/1000);
          const gr=g.createRadialGradient(.43*k,139,0,k*.5,400,k*.66);
          gr.addColorStop(0,'#556b91');gr.addColorStop(.31,'#2e3e5a');
          gr.addColorStop(.68,'#192741');gr.addColorStop(1,'#101728');
          g.fillStyle=gr;g.fillRect(0,0,k,1000);
        }));
        texture('nightMist',painted(4,1000,(g,w,h)=>{
          const gr=g.createLinearGradient(0,0,0,712);
          gr.addColorStop(0,'#25345315');gr.addColorStop(.6,'#15233e52');gr.addColorStop(.86,'#13203c9c');gr.addColorStop(1,'#14223f');
          g.fillStyle=gr;g.fillRect(0,0,w,h);
        }));
      }
      if(c.weather!=='clear'){
        texture('skyVeil',painted(4,512,(g,w,h)=>sky.veil(g,0,w,h,c)));
      }
      const brand=filter=>painted(1596,440,(g,w,h)=>{
        g.filter=filter;g.drawImage(logo,0,0,w,h);
      });
      texture('logo',brand(getComputedStyle(logo).filter),true);
      if(night>0)texture('white',brand('brightness(.35) invert(1) hue-rotate(180deg) saturate(1.3) drop-shadow(0 4px 8px #0a18377a)'),true);
      prepared=true;
    }
    function flush(key='sky'){
      if(!used)return;
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used);
      gl.bindTexture(gl.TEXTURE_2D,images[key]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,used/10);
      used=0;
    }
    function rect(x,y,w,h,a=1,u=0,v=0,du=1,dv=1,kind=-1){
      data[used++]=x;data[used++]=y;data[used++]=w;data[used++]=h;
      data[used++]=u;data[used++]=v;data[used++]=du;data[used++]=dv;
      data[used++]=a;data[used++]=kind;
    }
    // -2/-3 are reserved for the wordmark. Only large gradients and light
    // sources need colour work; leave masks, geometry and strip batches alone.
    const plates={sky:-4,water:-5,sun:-6,glow:-6,fog:-6,nightSky:-6};
    function layer(key,x,y,w,h,a=1){
      rect(x,y,w,h,a,0,0,1,1,plates[key]);flush(key);
    }
    function line(x,y,u,v,w,color,a,kind=0){
      if(a<.001)return;
      if(used===data.length)flush();
      data[used++]=x;data[used++]=y;data[used++]=u;data[used++]=v;
      data[used++]=(color>>16)/255;data[used++]=((color>>8)&255)/255;data[used++]=(color&255)/255;
      data[used++]=a;data[used++]=w*.5;data[used++]=kind;
    }
    const dot=(x,y,d,col,a,glow=0)=>line(x,y,x,y,d,col,a,glow);
    function arc(x,y,r,scale,start,extent,width,col,alpha){
      const steps=Math.ceil(max(1,extent*Math.sqrt(r)*.8));
      let x0=x+r*cos(start),y0=y+r*scale*sin(start);
      for(let j=1;j<=steps;j++){
        const a=start+extent*j/steps,u=x+r*cos(a),v=y+r*scale*sin(a);
        line(x0,y0,u,v,width,col,alpha);x0=u;y0=v;
      }
    }

    // The horizon, two wave trains and the slopes use the same sources and
    // phase as the canvas version. The reflection strips share one draw.
    const wet=c.weather!=='clear',p=c.beam;
    const lamps=[[-416,169,69,1],[-319,116,38,.39],[14,340,33,.88],[74,213,64,.45],[270,144,29,.83],[397,95,27,.46],[-793,95,25,.53],[-41,464,29,.24]];
    function coast(t,clock,s,fill){
      const width=max(1820,k*1.1),sun=.689*k;
      layer('sky',(k-width)*.5-7*t,0,width+48,632);
      layer('water',(k-width)*.5,631,width,369);
      layer('sun',sun-360,0,720,830,1-.045*c.dawn);
      layer('far',-5+4*sin(t*.78),0,k+10,715);
      if(c.night>.29)layer('moon',sun-160,21,320,320);
      if(c.night>.04&&!wet)for(let i=0;i<85;i++){
        dot(k*(.16+(i*47%311)*.00162),i*151%355,1+i%3*.26,0xd3e5ff,c.night*(.21+.19*sin(2.72*t+i*1.6)));
      }
      if(fill>.002){
        const power=wet?1.34:1,base=fill*(.35+.165*c.night)*(wet?.71:1);
        for(let j=0;j<260;j++){
          const y=j*(.94+.00181*j),z=y/370,b=sin(y*.776+clock*2.21);
          const wave=.47*sin(y*.29-clock*3.1)+.24*b+.18*cos(j*2.247-clock*2.9)+.11*sin(j*11.133+clock*5.3);
          const dx=power*(2.6+z*38)*(wave+.46*cos(y*.195-clock*.97));
          const yy=619-y*1.24/s+(6+42*z)*wave*power;
          if(yy<1||yy>684)continue;
          rect(ox-1304*s+dx,631+y,1920*s,1.13+j*.0037,base*(1-z*.83)*(.84+.15*b)*(.7+.3*ramp(0,21,y)),0,yy/700,1,(4+z*9)/700);
        }
        flush('beacon');
      }
      const sw=min(1650,Math.ceil(k*.824))+16;
      for(let j=0;j<92;j++){
        const a=j*4.04,b=.56+2.21*a/370,drift=b*(sin(.82*j-clock*1.8)+.48*sin(j*2.33+clock*1.71));
        rect(0,631+a,k,4.16,.47+.26*ramp(0,52,a),(8+drift)/sw,a/376,1-16/sw,4.14/376);
      }
      flush('slope');
      sky.glints(sun,631,clock,c,(x,y,len,h,col,a)=>{
        const depth=ramp(631,740,y);
        line(x,y,x+len*(.76+.24*depth),y,h,col,a*(.68+.32*depth));
      });
      for(let i=0;i<layers.stars.length;i++){
        const [z,v,ph,j]=layers.stars[i],x=sun+(z-.5)*(100+v*600),y=631+300*v*v;
        const distance=.61+.39*ramp(0,.38,v);
        line(x,y,x+(1+j*34)*distance,y,.82+v*.86,0xffefd3,(1-c.night*.97)*p*(.5+.5*sin(ph+t*3))*.46*distance*(1-v*.55));
      }
      if(!wet&&c.night<.39)for(let j=0;j<8;j++){
        const x=k*.735-45*t-j*22,y=257+sin(j*1.4)*24+j*6-7*t,f=sin(t*4.5+j)*6;
        for(let dir=-1;dir<=1;dir+=2){
          let sx=x,sy=y+2;
          for(let i=1;i<=5;i++){
            const r=i/5,u=x+dir*(r*r*10+2*r*(1-r)*(dir<0?4:3)),v=y+2*(1-r)**2-6*r*(1-r)-r*r*f*(dir<0?1:.8);
            line(sx,sy,u,v,1.5,0x386397,.58);sx=u;sy=v;
          }
        }
      }
      flush();
    }
    function foreground(t,clock,s,fill){
      if(fill>.002){
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_COLOR);
        const bright=fill*(.51+c.night*.47+.19*c.dusk);
        for(const [x,reach,width,factor] of lamps){
          const sx=x*(1+.0014*cos(clock+x));
          for(let j=0;j<58;j++){
            const v=abs((j*.75487766+x*.024)%1)**1.83;
            const wave=1.1*sin(j*.678+x*.21+clock*2.9)+.7*cos(j*.947+clock*3);
            const brilliance=.5+.5*sin(1.63*j+clock*3.91+x*.46);
            const strength=factor*bright*(1-v)**.62*(.08+.74*brilliance*brilliance);
            if(strength<.036)continue;
            const pos=sx+(sin(3.71*j+.6*x)+.23*wave)*width*(.18+.62*v);
            const y=reach*(.012+v)+wave*(.41+.9*v);
            const a=(.28+brilliance)*(.84+.65*v),length=(1.6+j%7*.54)*a;
            rect(ox+(pos-length*2.9)*s,631+(y-a*2.3)*s,length*5.8*s,a*4.6*s,strength);
          }
        }
        if(c.night>.03||c.dusk>.04)for(let j=0;j<238;j++){
          const d=(j*173%239)/239,wave=j*2.459+clock*2.39,x=-862+d*515+cos(wave)*2;
          const z=(j*313%449)/449,y=34+z*z*67+sin(d*11+clock*.81)*11,a=max(0,sin(wave*.89));
          if(a>.02)rect(ox+x*s,631+y*s,(4+12*a)*s,(2+5*a)*s,(c.night*.73+c.dusk*.55)*fill*a);
        }
        flush('spark');
        layer('scatter',ox-1304*s,631-668*s,1920*s,850*s,fill*(.88+.08*c.night));
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      }
      const zoom=.054*(1-exp(-t*1.8));
      layer('near',-k*zoom*.5,501+zoom*86,k*(1+zoom),528,.94+.06*fill);
    }
    function weather(clock){
      if(!wet)return;
      const snow=c.weather==='snow',tint=snow?0xf5fcff:0xd9efff;
      layer('skyVeil',0,0,k,1000);
      let opacity;
      sky.precipitation(k,clock,c,(_j,_w,a)=>{opacity=a},(x,y,u,v,d,j)=>{
        if(j===2)line(x,y,u,v,d*2.52,tint,opacity*.27,1);
        line(x,y,u,v,d,tint,opacity);
      },()=>{});
      if(!snow)sky.rings(k,clock,(x,y,r,a,alpha)=>arc(x,y,r,.14,a,TAU-a,1.03,tint,alpha));
      flush();
    }

    const ink=parseInt(c.ink.slice(1),16),fine=parseInt(c.fine.slice(1),16),gold=parseInt(c.gold.slice(1),16);
    const bright=c.night>.5?0xbeeeff:0xe4f7ff;
    const weights=[.94,.59,.76,.49,.67,.37],widths=[2.38,1.94,1.58,1.24,1.02,.89];
    const cornerLights=[[1413,501],[1553,549],[1056,495],[1237,765],[934,837],[1563,655],[790,646]];
    function drawPlan(t,s,fill,fade){
      const a=ox-1304*s,b=631-860*s,x=ox,y=b+362*s;
      const guide=ramp(0,.2,t)*(1-ramp(.77,1.52,t));
      if(guide>.005){
        const reach=ramp(0,.5,t)*s;
        line(x,y-251*reach,x,y+480*reach,1.25*s,bright,.53*guide);
        line(x-671*reach,y,x+656*reach,y,1.25*s,bright,.53*guide);
        for(let i=1;i<pins.length;i++){
          const [u,v,r]=pins[i],f=r*ramp(.13+i*.052,.55+i*.072,t)*s;
          const xx=a+u*s,yy=b+v*s;
          for(let d=-f;d<f;d+=12*s){
            line(xx+d,yy,xx+min(f,d+6*s),yy,s,ink,.66*guide);
            line(xx,yy+d*1.18,xx,yy+min(f,d+6*s)*1.18,s,ink,.66*guide);
          }
        }
        for(let j=0;j<3;j++){
          const r=(j===0?107:j===1?154:241)*s,f=ramp(j*.08,.82+j*.05,t),start=-.5*PI+.8*j+.29*t;
          for(let i=0;i<4;i++)arc(x,y,r,1,start+i*PI/2,f*(i%2===0?1.34:1.56),s*(j===0?1.7:1.22),j===1?ink:bright,guide*(j===2?.32:.77));
        }
        for(let i=0;i<96*reach/s;i++){
          const theta=-PI/2+TAU*i/96,r=i%12===0?175:i%4===0?166:161,u=cos(theta)*s,v=sin(theta)*s;
          line(x+157*u,y+157*v,x+r*u,y+r*v,1.24*s,ink,guide*.63);
        }
        arc(x,y,149*s,1,t*3.7-2.47,1.74,2.3*s,gold,guide);
      }
      const dry=(1-fill*.92)*(1-fade);
      for(const [key,segments] of groups){
        const color=key<4?ink:fine,alpha=weights[key]*dry,width=widths[key]*s;
        for(let i=0;i<segments.length;i++){
          const seg=segments[i],start=seg[4];
          if(t<start)break;
          const f=ramp(start,start+seg[5],t),x0=a+seg[0]*s,y0=b+seg[1]*s;
          const u=x0+(seg[2]-seg[0])*f*s,v=y0+(seg[3]-seg[1])*f*s;
          line(x0,y0,u,v,width,color,alpha);
          if(f<1&&seg[6]>34&&key<4){
            line(u,v,mix(x0,u,.8),mix(y0,v,.8),2.36*s,gold,dry*.94);
            dot(u,v,4*s,0xfffbea,dry);
          }
        }
      }
      for(const [u,v] of anchors){
        const d=.064+.69*(1-exp(-Math.hypot(u-1304,(v-362)*1.17)*.0025));
        const f=ramp(d,d+.12,t)*(1-ramp(d+.15,d+.49,t));
        if(f<.02)continue;
        dot(a+u*s,b+v*s,34*s,gold,f*.85,1);
        arc(a+u*s,b+v*s,(4+8*f)*s,1,0,TAU,1.6*s,bright,f);
      }
      for(let i=0;i<strokes.length;i++){
        const path=strokes[i],v=t-.54-i*.104,progress=ramp(0,.59,v)*(path.length/2-1);
        if(!progress||v>1.04)continue;
        let xx=a+path[0]*s,yy=b+path[1]*s;
        const alpha=ramp(0,.09,v)*(1-ramp(.49,1.04,v));
        for(let j=0;j<progress;j++){
          const f=clamp(progress-j),u=mix(xx,a+path[j*2+2]*s,f),w=mix(yy,b+path[j*2+3]*s,f);
          line(xx,yy,u,w,2.1*s,0xfff7d9,alpha);xx=u;yy=w;
        }
        dot(xx,yy,48*s,gold,alpha,1);
      }
      flush();
    }
    function tower(t,s,fill,fade){
      const a=ox-1304*s,b=631-860*s,cy=b+362*s;
      if(fill>.001){
        rect(a,b+240*s,1920*s,620*s,fill,0,0,1,620/700);flush('beacon');
      }
      if(t<1.99)drawPlan(t,s,fill,fade);
      if(fill>.01)for(const [x,y] of cornerLights){
        rect(a+(x-64)*s,b+(y-32)*s,128*s,64*s,fill*p*(1-.57*c.night));
      }
      flush('glow');
      const z=sin((t-1.48)*1.94);
      const beam=p*(1-fade)*ramp(.21,.98,t)*(.68+.27*c.night+(wet?.22:0))*ramp(0,.21,abs(z));
      if(beam>.0001)layer('ray',ox,cy-260*s,z*1850*s,322*s,beam);
      const r=s*(132+157*p*exp(-(((t-1.48)/.27)**2))+fade*254*p);
      layer('glow',ox-2*r,cy-r,4*r,2*r,p*(1-ramp(1.92,2.44,t))*(1-c.night*.31));
    }
    function title(t,s,fade){
      if(fade>0){
        layer('fog',0,0,k,1000,fade);
        const a=clamp((t-1.74)/.76)*c.night;
        if(c.night>.04&&a>.001){
          const r=clamp((t-1.72)/1.26);
          layer('nightSky',0,0,k,1000,a*.93);
          rect(-k*.055*r,-18*r,k*(1+.11*r),660+113*r,.58*a,0,0,1,.725);flush('far');
          layer('nightMist',0,0,k,1000,a);
          for(let i=0;i<369;i++){
            const u=i*953%1367/1367,v=i*113%971/971,r=.58+1.17*((i*79%233)/233)**4,depth=1-v*.92;
            dot(u*k+(t-2.4)*depth*3.4,1000*v,r*1.24,0xd7e8ff,a*depth*(.08+.28*(.5+.5*cos(i*.74+t*1.67))));
          }
        }
      }
      const alpha=ramp(1.58,2.1,t)*(1-ramp(3.22,3.68,t));
      if(alpha>0)ribbons(t,s,alpha);
      for(let i=0;i<layers.stars.length;i++){
        const [x,y,ph,f]=layers.stars[i];
        if(f<.42)continue;
        const w=1+f*f*3,depth=ramp(.42,1,f);
        dot(x*k+14*sin(t+ph)+w*.5,y*1050-16*t+w*.5,w*1.06,f>.8?0xfff9ed:0xfff0cc,p*(.49+.37*sin(ph+t*2))*(1-.68*c.night)*(.48+.52*depth));
      }
      flush();
    }
    const waveTints=[0xa9ccfa,0x478cdf,0xffffff,0xd8b06a,0xa1c5eb];
    function ribbons(t,s,alpha){
      const h=100-75*ramp(1.75,2.92,t),size=min(k*.185,295);
      const wave=(x,i)=>508+h*(sin(.006*x-t*2.7+i*.55)+.37*cos(.013*x+t*1.8+i*1.6));
      const strength=ramp(1.66,2.32,t)*(1-ramp(3.24,3.68,t));
      if(strength>.01)for(let j=0;j<2;j++){
        let prevX,prevY;
        for(let i=0;i<=144;i++){
          const theta=i*TAU/144,mx=(1.92*cos(theta)+.15*cos(2*theta))*size;
          const my=(.68*sin(2*theta)+.2*sin(theta+t*1.25))*size;
          const mp=3.6/(3.6-(.56*sin(theta)+.18*cos(2*theta))*.62);
          const ph=theta*6+j*2.7-t*2.1,x=k*.5+(mx+cos(ph)*16)*mp,y=506+(-my+sin(ph)*11)*mp;
          if(i)line(prevX,prevY,x,y,j?1.21:1.76,j?0x3a4c66:0xecc674,strength*(j?.42-.18*c.night:.78-.29*c.night));
          prevX=x;prevY=y;
        }
      }
      for(let j=0;j<5;j++){
        let prev=wave(-k*.5,j);
        for(let x=5;x<=k;x+=5){
          const y=wave(x-k*.5,j);
          line(x-5,prev,x,y,j===2?2.3:1.1,waveTints[j],alpha*(j===2?.86*p:.5)*clamp(min(x,k-x)/(.23*k)));
          prev=y;
        }
      }
      for(let i=0;i<layers.embers.length;i++){
        const [x,y,e,ph,w]=layers.embers[i],u=ramp(1.55+e*.45,2.45+e*.52,t);
        if(!u||t>2.72+e*.75)continue;
        const dest=(x-980)*k/1760+sin(ph)*142,arch=sin(u*PI);
        const tx=mix((x-1304)*s+ox,dest+k*.5,u)+arch*cos(ph+3*u)*112;
        const ty=mix(631+(y-860)*s,wave(dest,ph),u)+arch*(sin(ph+5*u)*142-105);
        dot(tx,ty,w*1.56,e<.22?0xdcb468:e<.64?0x4283d8:0xffffff,alpha*(1-ramp(2.44+e*.6,2.72+e*.75,t))*.86);
      }
    }

    // Keep the scrolling type and its backdrop on the same presentation clock.
    function render(t,clock,box){
      if(dead||!playback.visible()||gl.isContextLost())return;
      if(!program)init();
      if(canvas.width!==stage.width||canvas.height!==stage.height)resize();
      if(!prepared)bake();
      const s=min(.78,k*.000394)*(.918+.081*(1-exp(-1.7*t)));
      const fade=ramp(1.64,2.48,t),fill=ramp(.67,1.35,t)*(1-fade);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if(fade<1){
        coast(t,clock,s,fill);tower(t,s,fill,fade);
        foreground(t,clock,s,fill);weather(clock);
      }
      title(t,s,fade);
      const opacity=ramp(4.95,5.81,clock);
      if(opacity>0){
        gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_ALPHA);
        layer('fog',0,0,k,1000,opacity);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      }
      const visible=ramp(2.01,2.43,t);
      if(visible>0){
        const scale=1000/innerHeight;
        gl.uniform2f(mark,ramp(2.01,2.99,t),ramp(5.23,5.59,clock));
        rect(box.x*scale,box.y*scale,box.w*scale,box.h*scale,visible,0,0,1,1,-2);flush('logo');
        if(night>0&&clock<5.59){
          rect(box.x*scale,box.y*scale,box.w*scale,box.h*scale,night*visible,0,0,1,1,-3);flush('white');
        }
      }
    }
    function dispose(){
      if(dead)return;
      dead=true;canvas.remove();
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restored);
      if(gl.isContextLost())return;
      gl.useProgram(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
      for(const tex of Object.values(images))gl.deleteTexture(tex);
      if(buffer)gl.deleteBuffer(buffer);
      if(program)gl.deleteProgram(program);
      images={};buffer=program=null;
      canvas.width=canvas.height=1;
      spare=canvas;
    }
    canvas.addEventListener('webglcontextlost',lost);
    canvas.addEventListener('webglcontextrestored',restored);
    try{init()}catch(error){dispose();throw error}
    return {canvas,render,dispose};
  }
  return {create};
})();
