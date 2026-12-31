'use strict';
(() => {
  const base=document.currentScript.src;
  const half=88;
  const vertex=`#version 300 es
  precision highp float;
  layout(location=0) in vec3 pos;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec2 uv;
  layout(location=3) in vec4 joints;
  layout(location=4) in vec4 weight;
  uniform mat4 skin[16];
  uniform float zoom;
  uniform highp int pig;
  out vec2 tex;
  out vec3 bindP, norm;
  void main(){
    ivec4 j=ivec4(joints);
    mat4 m=weight.x*skin[j.x]+weight.y*skin[j.y]+weight.z*skin[j.z]+weight.w*skin[j.w];
    vec3 p=(m*vec4(pos,1.)).xyz;
    vec3 surface=normal;
    if(pig==1&&pos.z>.30){
      // Smooth the sculpted eye socket in bind space. The corrected normal
      // must still turn with the head, including during an upside-down roll.
      float socket=1.-smoothstep(.038,.072,length(vec2(abs(pos.x)-.168,pos.y-.548)));
      surface=mix(surface,normalize(vec3(pos.x*1.82,(pos.y-.39)*1.98,1.)),socket);
    }
    norm=normalize(mat3(m)*surface);
    tex=uv;bindP=pos;
    gl_Position=vec4(p.xy*zoom,-p.z*.56,1.);
  }`;
  const fragment=`#version 300 es
  precision highp float;
  uniform sampler2D albedo;
  uniform highp int pig;
  uniform vec3 face;
  uniform float pads;
  in vec2 tex;
  in vec3 bindP, norm;
  out vec4 color;
  float aa(float d){
    float delta=clamp(.58*fwidth(d),.002,.008);
    return 1.-smoothstep(-delta,delta,d);
  }
  void main(){
    vec3 ink=pig==1 ? vec3(.45,.225,.235) : vec3(.208,.096,.168);
    vec3 c=texture(albedo,tex).rgb,n=normalize(norm);
    float x=bindP.x,y=bindP.y,z=bindP.z;
    float key=dot(n,normalize(vec3(-.44,.71,.68)));
    float soft=smoothstep(-.43,.84,key);
    float rim=pow(1.-clamp(n.z,0.,1.),3.);
    float bounce=smoothstep(.18,.95,dot(n,normalize(vec3(.78,-.28,.38))));
    float edgeLight=pow(1.-max(n.z,0.),2.)*smoothstep(.14,.85,n.x+.65*n.y);
    if(pig==1){
      vec3 peach=vec3(1.,.831,.706);
      float pink=smoothstep(.19,.384,c.r-c.g);
      vec3 rose=mix(vec3(1.,.49,.56),vec3(.94,.314,.554),smoothstep(.51,.61,y));
      c=mix(peach,rose,pink*max(smoothstep(.555,.608,y),smoothstep(.452,.473,z)));
      if(y>.30&&y<.497&&z>.492&&abs(x)<.113){
        float hole=length(vec2((abs(x)-.046)/.021,(y-.409)/.036));
        c=mix(c,vec3(.213,.132,.176),1.-smoothstep(.88,1.09,hole));
      }
      if(z>.30&&y>.485&&y<.63&&abs(x)<.232&&abs(x)>.099){
        vec2 q=vec2(abs(x)-.168,y-.548);
        float blink=face.x;
        float dotEye=length(q/vec2(.036,.039))-.99;
        float curve=abs(q.y-.016+13.*q.x*q.x)-.009;
        float smile=max(curve,abs(q.x)-.036);
        float cross=max(abs(abs(q.x)-abs(q.y))-.011,max(abs(q.x),abs(q.y))-.035);
        float sd=mix(mix(dotEye*.036,smile,blink),cross,face.y);
        vec3 eye=vec3(.175,.133,.15);
        float gleam=aa(length(q-vec2(-.01,.012))-.007)*(1.-max(blink,face.y));
        c=mix(peach,mix(eye,vec3(1.,.96,.88),gleam*.87),aa(sd));
      }
      float cheek=1.-smoothstep(.0,1.,length(vec2((abs(x)-.196)/.071,(y-.467)/.036)));
      c=mix(c,vec3(1.,.54,.56),cheek*step(.30,z)*(.29+.51*face.x));
      // Warm top planes, cooler reflected light on the shaded flank. Keep
      // the blush and clean eye shapes even when the face turns into shade.
      float legs=1.-smoothstep(.07,.26,y);
      float under=smoothstep(.01,.12,y)*(1.-smoothstep(.12,.21,y));
      float snout=smoothstep(.43,.485,z)*(1.-smoothstep(.094,.142,abs(x)));
      float glint=pow(max(0.,dot(n,normalize(vec3(-.33,.78,.61)))),24.);
      c*=mix(vec3(.816,.671,.731),vec3(1.015,1.016,1.014),soft);
      c*=1.-vec3(.10,.17,.13)*(under*.81+legs*.27);
      c+=vec3(.038,.024,.039)*bounce+rim*vec3(.072,.035,.036);
      c+=vec3(.096,.127,.14)*edgeLight+vec3(.086,.091,.092)*glint*(.77+snout*.9);
    }else{
      float lum=dot(c,vec3(.3,.59,.11));
      float ax=abs(x+.009);
      if(tex.x<.96 && y<.45 && z>-.01 && ax>.122 && ax<.231 && z<.175 && y>.199){
        float fade=smoothstep(.12,.168,ax)*(1.-smoothstep(.144,.183,z));
        c=mix(c,vec3(.936,.545,.67),fade);
        lum=dot(c,vec3(.3,.59,.11));
      }
      if(tex.x>.96&&tex.y>.65&&y<.142&&z>.13){
        vec2 foot=vec2(ax-.107,y-.065);
        float pad=aa(length((foot+vec2(0.,.012))*vec2(1.,1.15))-.032);
        for(int i=-1;i<=1;i++){
          vec2 toe=vec2(float(i)*.026,.026+(i==0?.007:0.));
          pad+=aa(length(foot-toe)-.010);
        }
        c=mix(c,vec3(.99,.62,.712),min(1.,pad)*pads);
      }
      c=mix(ink,c,smoothstep(.055,.33,lum));
      if(z>.285&&y>.528&&y<.682&&abs(x+.009)<.081&&face.z>.01){
        vec2 q=vec2(x+.009,y-.628);
        float m=face.z;
        float mouthMask=1.-smoothstep(.055,.078,length(q));
        c=mix(c,vec3(1.,.988,.987),mouthMask*smoothstep(.0,.24,m));
        float width=.037+.007*m;
        vec2 p=vec2(q.x/width,(q.y+.012*m)/(.011+.037*m));
        float opening=length(p)-1.;
        vec3 inside=mix(vec3(.263,.082,.18),vec3(1.,.50,.603),
          (1.-smoothstep(.67,.78,length(p-vec2(.025,-.88))))*(1.-smoothstep(.70,.86,length(p))));
        c=mix(c,inside,(1.-smoothstep(-.045,.05,opening))*smoothstep(.0,.21,m));
      }
      if(z>.267&&y>.51&&y<.609){
        float blush=length(vec2((abs(x+.009)-.18)/.067,(y-.569)/.031));
        c=mix(c,vec3(1.,.58,.67),(.18+.39*face.x)*(1.-smoothstep(.0,1.,blush)));
      }
      float hair=smoothstep(.10,.27,c.r-c.g)*smoothstep(.21,.48,y);
      float collar=(1.-smoothstep(.02,.126,abs(y-.453)))*(1.-smoothstep(.183,.265,ax));
      float band=pow(max(0.,dot(n,normalize(vec3(-.22,.55,.81)))),17.);
      float gleam=band*smoothstep(.63,.84,y)*hair;
      c*=mix(vec3(.787,.708,.818),vec3(1.021,1.023,1.014),soft);
      c*=1.-vec3(.094,.147,.105)*collar;
      c+=rim*vec3(.046,.021,.039)+bounce*vec3(.014,.022,.036);
      c+=edgeLight*vec3(.112,.136,.17)+gleam*vec3(.086,.122,.105);
    }
    // Opaque skin only. Keep orthographic depth in alpha for the ink pass.
    color=vec4(c,1.-gl_FragCoord.z);
  }`;
  // Bind-space transforms for both GPU skinning and 2D prop contact points.
  // Each local rotation pivots at the original, absolute joint centre.
  function local(out,i,[x,y,z],pose,view=false) {
    const [a=0,b=0,c=0,dx=0,dy=0,dz=0,sx=1,sy=1,sz=1]=pose;
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cc=Math.cos(c),sc=Math.sin(c);
    out[i]=(cb*cc+sb*sa*sc)*sx;out[i+1]=ca*sc*sx;out[i+2]=(cb*sa*sc-sb*cc)*sx;out[i+3]=0;
    out[i+4]=(sb*sa*cc-cb*sc)*sy;out[i+5]=ca*cc*sy;out[i+6]=(cb*sa*cc+sb*sc)*sy;out[i+7]=0;
    out[i+8]=sb*ca*sz;out[i+9]=-sa*sz;out[i+10]=cb*ca*sz;out[i+11]=0;
    out[i+12]=(view?0:x)+dx-x*out[i]-y*out[i+4]-z*out[i+8];
    out[i+13]=(view?0:y)+dy-x*out[i+1]-y*out[i+5]-z*out[i+9];
    out[i+14]=(view?0:z)+dz-x*out[i+2]-y*out[i+6]-z*out[i+10];out[i+15]=1;
  }
  function mul(out,o,m,k,n){
    for(let c=0;c<16;c+=4)for(let r=0;r<4;r++)
      out[o+c+r]=m[k+r]*n[c]+m[k+4+r]*n[c+1]+m[k+8+r]*n[c+2]+m[k+12+r]*n[c+3];
  }
  const rigs={};
  function project(id,f){
    const r=rigs[id]??=(()=>{
      const bones=PalRig.rig[id],index=Object.fromEntries(bones.map(([name],j)=>[name,j*16]));
      return {index,bones:bones.map(([n,p,...v])=>[n,index[p],v]),mat:new Float32Array(16*16),
        temp:new Float32Array(16),turn:new Float32Array(16),cam:new Float32Array(16)};
    })();
    const {mat,temp,cam,turn}=r;
    local(temp,0,r.bones[0][2],[0,f.yaw,0],true);
    local(turn,0,[0,0,0],[f.elevation]);
    mul(cam,0,turn,0,temp);
    for(let i=0;i<r.bones.length;i++){
      const [key,parent,centre]=r.bones[i];
      local(temp,0,centre,f.joints[key]||[]);
      mul(mat,i*16,i?mat:cam,parent||0,temp);
    }
    f.point=(name,x,y,z)=>{
      const k=r.index[name];
      return [(mat[k]*x+mat[k+4]*y+mat[k+8]*z+mat[k+12])*f.size,
        -(mat[k+1]*x+mat[k+5]*y+mat[k+9]*z+mat[k+13])*f.size];
    };
    // Drop each animated sole vertically onto the floor, then apply the
    // same camera tilt as the body. Using screen Y alone confuses the near
    // hoof with the far one whenever the actor turns.
    const cs=Math.cos(f.elevation),sn=Math.sin(f.elevation),height=r.bones[0][2][1];
    f.feet=[];
    for(const [key,[x,y,z]] of Object.entries(PalRig.soles[id])){
      const k=r.index[key];
      const [px,py]=f.point(key,x,y,z);
      const depth=(mat[k+2]*x+mat[k+6]*y+mat[k+10]*z+mat[k+14])*f.size;
      const above=height*f.size-py*cs+depth*sn;
      const lift=Math.max(0,above-y*f.size);
      f.feet.push([px,py+cs*above,Math.max(0,1-lift/7)]);
    }
    f.ground=height*f.size*cs;
    return mat;
  }

  function source(id){
    return new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();
      xhr.open('GET',new URL(id+'.glb',base));xhr.responseType='arraybuffer';
      xhr.onerror=()=>reject(Error('Cannot load '+id));
      xhr.onload=()=>xhr.response?.byteLength>28?resolve(xhr.response):reject(Error('Missing '+id));
      xhr.send();
    });
  }
  let gl,canvas,program,uniform,active,pending,ink;
  function link(vs,fs){
    const p=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,code);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  function init(){
    if(!canvas){
      canvas=document.createElement('canvas');
      canvas.width=canvas.height=352;
      canvas.addEventListener('webglcontextlost',e=>{
        if(canvas===e.target){e.preventDefault();active=program=uniform=ink=null}
      });
      canvas.addEventListener('webglcontextrestored',e=>{
        if(canvas===e.target){pending=null;program=null}
      });
      gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
    }
    if(!gl||gl.isContextLost())return false;
    if(program)return true;
    const p=link(vertex,fragment),pass=link(CursorInk.quad,CursorInk.contour(false));
    const fb=gl.createFramebuffer(),image=gl.createTexture(),depth=gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D,image);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,canvas.width,canvas.height);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,canvas.width,canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,image,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('No ink framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    ink={pass,fb,image,pig:gl.getUniformLocation(pass,'pig')};
    uniform=Object.fromEntries(['skin[0]','zoom','face','pig','pads'].map(key=>[key,gl.getUniformLocation(p,key)]));
    gl.enable(gl.CULL_FACE);program=p;
    return true;
  }
  function free(){
    if(!active)return;
    for(const b of active.buffers)gl.deleteBuffer(b);
    gl.deleteTexture(active.texture);gl.deleteVertexArray(active.vao);active=null;
  }
  async function upload(id,job){
    if(!init()){job.fallback=true;return}
    const bytes=await source(id),len=new DataView(bytes).getUint32(12,true);
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,len)));
    const view=k=>{const v=doc.bufferViews[k];return new Uint8Array(bytes,28+len+(v.byteOffset||0),v.byteLength)};
    const shape=doc.meshes[0].primitives[0],image=doc.images[0];
    const bitmap=await createImageBitmap(new Blob([view(image.bufferView)],{type:image.mimeType}));
    if(job!==pending||gl.isContextLost()){bitmap.close();return}
    free();fallback=null;
    const vao=gl.createVertexArray(),buffers=[],texture=gl.createTexture();
    gl.bindVertexArray(vao);
    function bind(k,type){
      const a=doc.accessors[k],buf=gl.createBuffer();
      buffers.push(buf);gl.bindBuffer(type,buf);gl.bufferData(type,view(a.bufferView),gl.STATIC_DRAW);
      return a;
    }
    ['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0'].forEach((key,i)=>{
      const a=bind(shape.attributes[key],gl.ARRAY_BUFFER);
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,[3,3,2,4,4][i],a.componentType,false,0,0);
    });
    const indices=bind(shape.indices,gl.ELEMENT_ARRAY_BUFFER);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);bitmap.close();
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    active={id,vao,buffers,texture,indices};
  }
  let fallback;
  function load(id){
    if(pending?.id===id)return pending.promise;
    const job=pending={id};
    job.promise=upload(id,job).catch(e=>{job.fallback=true;console.warn('指针伙伴改用备用动画',e.message)});
    return job.promise;
  }
  function render(id,f,mat){
    if(!active||active.id!==id||!program)return null;
    gl.bindFramebuffer(gl.FRAMEBUFFER,ink.fb);gl.enable(gl.DEPTH_TEST);
    gl.useProgram(program);gl.bindVertexArray(active.vao);
    gl.bindTexture(gl.TEXTURE_2D,active.texture);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uniform['skin[0]'],false,mat);
    gl.uniform1f(uniform.zoom,f.size/half);gl.uniform1f(uniform.pads,f.fx.pads||0);
    gl.uniform3f(uniform.face,f.smile,f.cross,f.mouth);gl.uniform1i(uniform.pig,+(id==='pig'));
    const {count,componentType}=active.indices;
    gl.drawElements(gl.TRIANGLES,count,componentType,0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
    gl.useProgram(ink.pass);gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,ink.image);
    gl.uniform1i(ink.pig,+(id==='pig'));gl.drawArrays(gl.TRIANGLES,0,3);
    return canvas;
  }
  function selectFrame(id,pose){
    const {action,hit,clock,phase,walk,time,yaw,run,rub,nuzzle}=pose;
    const direction=Math.abs(yaw);
    const key=action||(hit.amount>.058?(hit.pair>.5?'catch':'touch'):
      rub>.32?'pet':walk>.18?(direction>2.38?'back':direction<.72?'front':run>.49?'run':'walk'):'idle');
    const {page,first,count,duration}=PalRig.sheet.frames[id][key];
    const mirror=key==='touch'?hit.side>0:!action&&yaw>.08;
    // Held hands use the actual reach. Left and right steps have opposite
    // phases, so the mirrored gait needs half a cycle of compensation.
    const u=action?time/duration:key==='pet'?.5+.5*nuzzle*(mirror?-1:1):
      key==='idle'?(clock%duration)/duration:key==='touch'||key==='catch'?hit.amount:
        (phase/(2*Math.PI)+(mirror?.5:0))%1;
    const end=key==='touch'||key==='catch'||key==='pet';
    const frame=Math.min(count-1,Math.round(Math.max(0,u)*(count-(end?1:0))));
    return {page,key,frame,i:first+frame,mirror};
  }
  function frameFor(id,f,pose){
    const mat=project(id,f);
    load(id);
    const img=render(id,f,mat);
    if(img)return {image:img};
    // A healthy WebGL session never decodes the entire software sheet.
    if(!pending.fallback&&!gl?.isContextLost()&&fallback?.id!==id)return false;
    if(fallback?.id!==id)fallback={id,pages:{}};
    const frame=selectFrame(id,pose);
    const sheet=fallback.pages[frame.page]??=Object.assign(new Image(),{src:new URL(id+'-'+frame.page+'.webp',base).href});
    if(sheet.naturalWidth)fallback.last={...frame,image:sheet,now:pose.now};
    const cached=fallback.last;
    if(!cached||pose.now-cached.now>180||pose.now<cached.now)return false;
    const {key,mirror}=cached;
    // Use the baked camera and sampled wrist positions for the controller
    // and the seal even if a live turn is in progress when WebGL is lost.
    const baked=PalRig.atlasPose(id,key,cached.frame);
    project(id,baked);
    f.feet=baked.feet;f.ground=baked.ground;
    if(mirror)for(const foot of f.feet)foot[0]*=-1;
    f.point=(bone,x,y,z)=>{
      if(mirror&&bone.startsWith('Fore')){bone=x<0?'ForeL':'ForeR';x=-x}
      const p=baked.point(bone,x,y,z);
      if(mirror)p[0]*=-1;
      return p;
    };
    return cached;
  }
  function draw(ctx,frame){
    const {image,i,mirror}=frame;
    if(mirror)ctx.scale(-1,1);
    if(i==null)ctx.drawImage(image,-half,-half,2*half,2*half);
    else{
      const {columns,cell}=PalRig.sheet;
      ctx.drawImage(image,(i%columns)*cell,Math.floor(i/columns)*cell,cell,cell,-half,-half,2*half,2*half);
    }
  }
  window.PalRenderer={load,project,render,selectFrame,frameFor,draw,release(){pending=fallback=null;free()},
    dispose(){
      this.release();
      const old=gl;
      canvas=gl=program=uniform=ink=null;
      if(old&&!old.isContextLost())old.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
})();
