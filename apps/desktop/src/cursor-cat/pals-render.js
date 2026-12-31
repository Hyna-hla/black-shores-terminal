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
  uniform float zoom, edge;
  out vec2 tex;
  out vec3 bindP, norm;
  void main(){
    ivec4 j=ivec4(joints);
    mat4 m=weight.x*skin[j.x]+weight.y*skin[j.y]+weight.z*skin[j.z]+weight.w*skin[j.w];
    vec3 p=(m*vec4(pos,1.)).xyz;
    norm=normalize(mat3(m)*normal);
    tex=uv;bindP=pos;
    gl_Position=vec4((p.xy+edge*norm.xy)*zoom,-p.z*.56+(edge>0.?.028:0.),1.);
  }`;
  const fragment=`#version 300 es
  precision highp float;
  uniform sampler2D albedo;
  uniform int pig;
  uniform float edge;
  uniform vec3 face;
  uniform float pads;
  in vec2 tex;
  in vec3 bindP, norm;
  out vec4 color;
  float aa(float d){return 1.-smoothstep(-.003,.003,d);}
  void main(){
    vec3 ink=pig==1 ? vec3(.45,.225,.235) : vec3(.208,.096,.168);
    if(edge>0.){color=vec4(ink,1.);return;}
    vec3 c=texture(albedo,tex).rgb,n=normalize(norm);
    float x=bindP.x,y=bindP.y,z=bindP.z;
    float key=dot(n,normalize(vec3(-.44,.71,.68)));
    float soft=smoothstep(-.43,.84,key);
    float rim=pow(1.-clamp(n.z,0.,1.),3.);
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
        float fixEye=1.-smoothstep(.041,.067,length(q));
        n=normalize(mix(n,normalize(vec3(x*1.35,(y-.39)*1.5,1.)),fixEye));
        soft=mix(soft,smoothstep(-.43,.84,dot(n,normalize(vec3(-.44,.71,.68)))),fixEye);
        rim*=1.-fixEye;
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
      c*=mix(vec3(.87,.755,.784),vec3(1.02,1.02,1.015),soft);
      c+=rim*vec3(.061,.032,.033);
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
      c*=mix(vec3(.82,.77,.854),vec3(1.035,1.027,1.018),soft);
      c+=rim*vec3(.036,.018,.033);
    }
    color=vec4(c,1.);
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
  let gl,canvas,program,uniform,active,pending;
  function init(){
    if(!canvas){
      canvas=document.createElement('canvas');
      canvas.width=canvas.height=352;
      canvas.addEventListener('webglcontextlost',e=>{
        if(canvas===e.target){e.preventDefault();active=program=null}
      });
      canvas.addEventListener('webglcontextrestored',e=>{
        if(canvas===e.target){pending=null;program=null}
      });
      gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
    }
    if(!gl||gl.isContextLost())return false;
    if(program)return true;
    const p=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,code);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);program=p;
    uniform=Object.fromEntries(['skin[0]','zoom','edge','face','pig','pads'].map(key=>[key,gl.getUniformLocation(p,key)]));
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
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
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uniform['skin[0]'],false,mat);
    gl.uniform1f(uniform.zoom,f.size/half);gl.uniform1f(uniform.pads,f.fx.pads||0);
    gl.uniform3f(uniform.face,f.smile,f.cross,f.mouth);gl.uniform1i(uniform.pig,+(id==='pig'));
    const {count,componentType}=active.indices;
    gl.cullFace(gl.FRONT);gl.uniform1f(uniform.edge,id==='pig'?.007:.009);
    gl.drawElements(gl.TRIANGLES,count,componentType,0);
    gl.cullFace(gl.BACK);gl.uniform1f(uniform.edge,0);
    gl.drawElements(gl.TRIANGLES,count,componentType,0);
    return canvas;
  }
  const tables={};
  function frames(id){
    if(tables[id])return tables[id];
    const out={idle:[0,12,3.7],walk:[12,12,.72],touch:[24,6,.42],catch:[30,6,.42]};
    let i=36;
    for(const [key,d] of Object.entries(PalRig.clips[id])){
      const n=Math.ceil(d*8);out[key]=[i,n,d];i+=n;
    }
    return tables[id]=out;
  }
  function draw(ctx,id,f,pose){
    const mat=project(id,f);
    load(id);
    const img=render(id,f,mat);
    if(img){ctx.drawImage(img,-half,-half,2*half,2*half);return true}
    // A healthy WebGL session never decodes the entire software sheet.
    if(!pending.fallback&&!gl?.isContextLost()&&fallback?.id!==id)return false;
    if(fallback?.id!==id)fallback={id,image:Object.assign(new Image(),{src:new URL(id+'-fallback.webp',base).href})};
    const sheet=fallback.image;
    if(!sheet.naturalWidth)return false;
    const {action,hit,clock,phase,walk,time}=pose;
    const key=action|| (hit.amount>.15?(hit.pair>.5?'catch':'touch'):walk>.3?'walk':'idle');
    const [first,n,d]=frames(id)[key];
    // A long drag must keep the raised paw, even after the one-shot tap ends.
    const u=action?time/d:key==='walk'?phase/(2*Math.PI):key==='idle'?(clock%d)/d:
      hit.age<150?hit.amount*.5:1-hit.amount*.5;
    const frame=Math.min(n-1,Math.floor(Math.max(0,u)*n)),i=first+frame;
    const mirror=!action&&f.yaw>.08;
    // Use the baked camera and sampled wrist positions for the controller
    // and the seal even if a live turn is in progress when WebGL is lost.
    const baked=PalRig.atlasPose(id,key,frame,n,d);
    project(id,baked);
    f.point=(bone,x,y,z)=>{
      if(mirror&&bone.startsWith('Fore')){bone=x<0?'ForeL':'ForeR';x=-x}
      const p=baked.point(bone,x,y,z);
      if(mirror)p[0]*=-1;
      return p;
    };
    ctx.save();
    if(mirror)ctx.scale(-1,1);
    ctx.drawImage(sheet,(i%12)*192,Math.floor(i/12)*192,192,192,-half,-half,2*half,2*half);
    ctx.restore();
    return true;
  }
  window.PalRenderer={load,project,render,frames,draw,release(){pending=fallback=null;free()},
    dispose(){
      this.release();
      const old=gl;
      canvas=gl=program=uniform=null;
      if(old&&!old.isContextLost())old.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
})();
