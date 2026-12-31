'use strict';
// Coordinates in the action clips are in screen space, with 207 at the soles.
// The mesh carries four welded weights for the head, arms, legs and free hair.
(()=>{
  const vs=`#version 300 es
  precision highp float;
  layout(location=0) in vec3 pos;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec2 tex;
  layout(location=3) in vec4 mask;
  uniform vec4 root, angles, flow, foot;
  uniform vec4 braids;
  uniform vec4 legL,legR;
  uniform vec4 wrists;
  uniform float blush,heading;
  uniform vec3 fabric[139];
  out vec2 uv;
  out vec3 norm;
  out vec3 point;
  out float shadeArm;
  out float flush;
  mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
  vec3 grid(vec2 p){
    p=clamp(p,0.,10.);
    ivec2 cell=min(ivec2(p),ivec2(9));
    vec2 t=p-vec2(cell);int i=cell.y*11+cell.x;
    return mix(mix(fabric[i],fabric[i+1],t.x),mix(fabric[i+11],fabric[i+12],t.x),t.y);
  }
  vec3 band(int i,float t) {
    int j=clamp(int(floor(t)),0,7);
    float f=t-float(j);
    vec3 a=fabric[i+j],b=fabric[i+j+1];
    vec3 d0=j==0?b-a:(b-fabric[i+j-1])*.5;
    vec3 d1=j==7?b-a:(fabric[i+j+2]-a)*.5;
    return mix(a,b,f*f*(3.-2.*f))+f*(1.-f)*((1.-f)*d0-f*d1);
  }
  vec3 bend(vec3 p,vec3 from,vec3 to){
    vec3 axis=cross(from,to);
    return p+cross(axis,p)+cross(axis,cross(axis,p))/max(.04,1.+dot(from,to));
  }
  void main(){
    uv=tex;
    vec3 q=vec3(pos.x+.006,-pos.y,pos.z)*185.+vec3(0,207,0);
    float s=q.x<0.?-1.:1.;
    vec3 n=normal*vec3(1,-1,1);
    vec3 h=q;
    // Keep the expression attached to the original facial features in
    // model space. A restrained cheek lift curves the resting eyelids.
    float face=mask.x*blush*smoothstep(35.,42.,q.z);
    vec2 cheek=(vec2(abs(q.x),q.y)-vec2(20.,86.5))/vec2(9.6,5.1);
    flush=face*(1.-smoothstep(.17,1.24,length(cheek)));
    float eye=1.-smoothstep(3.,10.,abs(q.y-77.5));
    float bow=(abs(q.x)-20.)*.114;
    h.y+=face*eye*clamp(bow*bow-1.,-1.,.78)*1.53;
    h.y-=face*.84*smoothstep(1.,5.,abs(q.x))*(1.-smoothstep(6.,11.,abs(q.x)))*(1.-smoothstep(2.,6.,abs(q.y-88.)));
    float endHair=smoothstep(78.,169.,q.y)*mask.w;
    // The three links have different lag. Interpolate along each braid so
    // the ends continue their old path while the roots change direction.
    vec2 strand=s<0.?braids.xy:braids.zw;
    float swing=mix(strand.x,strand.y,smoothstep(77.,134.,q.y));
    swing=mix(swing,s<0.?flow.x:flow.y,smoothstep(123.,177.,q.y));
    float yaw=angles.y*(1.-.62*endHair);
    float tilt=angles.x*(1.-.78*endHair);
    vec2 neck=vec2(0,95);
    h.xz=rot(-yaw)*(h.xz-vec2(0,8))+vec2(0,8);
    h.yz=rot(angles.z)*(h.yz-vec2(63.,6.))+vec2(63.,6.);
    h.xy=rot(tilt)*(h.xy-neck)+neck;
    h.xy+=root.xy+vec2(0.,root.z);
    h.x+=endHair*(swing*.94+flow.w*.6+sin(flow.z*3.1+s+q.y*.1)*1.1);
    h.y+=endHair*(abs(swing)*.18+sin(flow.z*3.+q.x*.06)*1.7);
    h.z+=endHair*(sin(flow.z*2.7+q.x*.04)*2.8+2.*s*swing*.16);
    vec3 hn=n;hn.xz=rot(-yaw)*hn.xz;hn.yz=rot(angles.z)*hn.yz;hn.xy=rot(tilt)*hn.xy;
    hn.xy=rot(-.013*swing*endHair)*hn.xy;
    vec3 b=q;
    float bodyRoll=angles.w;
    float row=clamp((q.y-108.)/66.,0.,1.);
    vec2 st=vec2(5.+5.*asin(clamp(q.x/(23.+10.*row),-.945,.945))/1.24,10.*row);
    vec3 shift=grid(st);
    float back=smoothstep(-7.,16.,q.z);
    b.xy+=root.xy+shift.xy;
    b.z+=shift.z*mix(-.26,.84,back);
    vec3 bn=n;bn.xy=rot(bodyRoll)*bn.xy;
    float fx=grid(st+vec2(.55,0)).z-grid(st-vec2(.55,0)).z;
    float fy=grid(st+vec2(0,.55)).z-grid(st-vec2(0,.55)).z;
    bn.xy-=vec2(fx,fy)*vec2(.081,.067)*back;
    vec2 F=s<0.?foot.xy:foot.zw;
    vec3 l=q,ln=n;
    if(mask.z>0.){
      vec4 leg=s<0.?legL:legR;
      vec3 hip=vec3(root.xy+vec2(-bodyRoll*45.,0.),0.);
      vec3 heel=vec3(F-vec2(12.*s,207.),root.w*12.+max(0.,207.-F.y)*.66+leg.x);
      float t=smoothstep(160.,202.,q.y);
      float knee=4.*t*(1.-t);
      vec3 bendAt=vec3(leg.y,-abs(leg.y)*.24,leg.z);
      l+=mix(hip,heel,t)+knee*bendAt;
      float angle=leg.w*smoothstep(185.,199.,q.y);
      vec2 toe=vec2(200.,10.)+heel.yz;
      l.yz=rot(angle)*(l.yz-toe)+toe;
      vec3 slope=(heel-hip+4.*(1.-2.*t)*bendAt)*.024;
      ln=bend(n,vec3(0,1,0),normalize(vec3(slope.x,1.,slope.z)));
      ln.yz=rot(angle)*ln.yz;
    }
    vec3 arm=q,an=n;
    shadeArm=0.;
    if(mask.y>0.){
      int start=s<0.?121:130;
      vec3 dir=normalize(vec3(.728*s,.681,-.055));
      vec3 off=q-vec3(18.8*s,112.5,15.5);
      float along=dot(off,dir);
      float u=clamp(along/5.95,0.,8.);
      vec3 center=band(start,u);
      vec3 axis=normalize(band(start,u+.49)-band(start,u-.49));
      vec3 ring=off-dir*along;
      arm=center+bend(ring,dir,axis)*.94+axis*(along-u*5.95);
      an=bend(n,dir,axis);
      vec2 wrist=s<0.?wrists.xy:wrists.zw;
      // Use the cuff as the fulcrum. The trailing hand bends only in the
      // same sagittal plane as the elbow, fading into the end of the sleeve.
      float weight=smoothstep(40.,48.,along);
      vec3 cuff=band(start,7.25);
      mat2 hinge=rot(wrist.y*weight);
      arm.yz=hinge*(arm.yz-cuff.yz)+cuff.yz;
      an.yz=hinge*an.yz;
      arm.y+=root.y;
      shadeArm=mask.y*wrist.x*smoothstep(1.,6.5,u)*(1.-smoothstep(7.,34.,center.z));
    }
    float base=max(0.,1.-mask.x-mask.y-mask.z);
    vec3 result=h*mask.x+arm*mask.y+l*mask.z+b*base;
    norm=normalize(hn*mask.x+an*mask.y+ln*mask.z+bn*base);
    result.xz=rot(-heading)*result.xz;
    norm.xz=rot(-heading)*norm.xz;
    point=result;
    gl_Position=vec4(result.x/132.,(100.-result.y)/132.,-result.z/160.,1.);
  }`;
  const fs=`#version 300 es
  precision highp float;
  in vec2 uv;
  in vec3 norm,point;
  in float shadeArm;
  in float flush;
  uniform sampler2D skin;
  out vec4 outColor;
  void main(){
    vec3 c=texture(skin,uv).rgb;
    vec3 n=normalize(norm);
    float key=dot(n,normalize(vec3(-.47,-.72,.62)));
    float hair=smoothstep(.028,.095,c.r-c.g)*smoothstep(-.05,.015,c.b-c.g);
    float cloth=smoothstep(.016,.085,c.b-c.r);
    float shadow=(1.-smoothstep(-.15,.26,key))*(.13+.098*cloth+.037*hair);
    float contact=cloth*(1.-smoothstep(0.,23.,abs(point.y-108.)))*.12;
    c*=vec3(1.02,1.,1.)-vec3(.92,1.05,.71)*(shadow+contact);
    c*=1.-shadeArm*vec3(.104,.115,.064);
    c=mix(c,vec3(1.,.48,.57),.32*flush);
    c+=vec3(.072,.056,.039)*smoothstep(.56,.91,key);
    float rim=pow(1.-abs(n.z),3.);
    c+=rim*vec3(.104,.063,.082)*(.4+hair);
    float sheen=pow(max(0.,dot(n,normalize(vec3(-.32,-.35,1.)))),14.);
    c+=hair*vec3(.088,.063,.059)*sheen;
    c=mix(vec3(dot(c,vec3(.25,.62,.13))),c,1.12);
    outColor=vec4(c,1.);
  }`;
  const quad=`#version 300 es
  out vec2 uv;
  void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}`;
  const rim=`#version 300 es
  precision highp float;
  in vec2 uv;
  uniform sampler2D image;
  out vec4 frag;
  void main(){
    vec4 c=texture(image,uv);
    float outline=0.,edge=1.;
    for(int i=0;i<12;i++){
      float a=float(i)*.52359878;
      vec2 s=vec2(cos(a),sin(a))/264.;
      outline=max(outline,texture(image,uv+s*3.6).a);
      edge=min(edge,texture(image,uv+s*1.13).a);
    }
    vec3 ink=mix(c.rgb,vec3(.31,.16,.26),.51*(1.-edge));
    frag=c.a>.5?vec4(ink,1.):vec4(vec3(.982,.974,.967)*outline,outline);
  }`;
  const side=384;
  const fallback=new Image();
  const dataPath=new URL('../../vendor/yaya-data.js',document.currentScript.src).href;
  let gpu,failed=false,pending,context,recovering=false;
  function load(){
    if(pending)return;
    const script=pending=document.createElement('script');
    script.src=dataPath;
    script.onload=script.onerror=()=>{
      script.remove();pending=null;
      if(!window.YayaGLB)failed=true;
    };
    document.head.appendChild(script);
  }
  function init(){
    const canvas=context?.canvas||document.createElement('canvas');
    canvas.width=canvas.height=side;
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true,preserveDrawingBuffer:false});
    if(!gl)throw Error('No WebGL2');
    if(!context){
      context=gl;
      canvas.addEventListener('webglcontextlost',e=>{if(context===gl)e.preventDefault()});
      canvas.addEventListener('webglcontextrestored',()=>{
        if(context===gl){gpu=null;recovering=true}
      });
    }
    function program(v,f){
      const p=gl.createProgram();
      for(const [type,str] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
        const s=gl.createShader(type);gl.shaderSource(s,str);gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(p,s);gl.deleteShader(s);
      }
      gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      return p;
    }
    const mesh=program(vs,fs),outline=program(quad,rim);
    const loc=Object.fromEntries(['root','angles','flow','braids','foot','legL','legR','wrists','blush','heading','fabric'].map(k=>[k,gl.getUniformLocation(mesh,k)]));
    const raw=atob(window.YayaGLB);
    const bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    const len=new DataView(bytes.buffer).getUint32(12,true);
    const asset=JSON.parse(new TextDecoder().decode(bytes.subarray(20,len+20)));
    const get=i=>{const v=asset.bufferViews[i],o=28+len+v.byteOffset;return bytes.subarray(o,o+v.byteLength)};
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const prim=asset.meshes[0].primitives[0];
    for(const [at,k] of ['POSITION','NORMAL','TEXCOORD_0','_MOTION'].entries()){
      const a=asset.accessors[prim.attributes[k]];
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,get(a.bufferView),gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,Number(a.type.slice(-1)),a.componentType,!!a.normalized,0,0);
    }
    const indices=asset.accessors[prim.indices];
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,get(indices.bufferView),gl.STATIC_DRAW);
    function texture(){
      const id=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,id);
      for(const t of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,t,gl.CLAMP_TO_EDGE);
      for(const t of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,t,gl.LINEAR);
      return id;
    }
    const color=texture(),im=new Image();
    let ready=false;
    const view=get(asset.images[0].bufferView);
    const blobUrl='data:image/webp;base64,'+btoa(raw.slice(view.byteOffset,view.byteOffset+view.length));
    im.onload=()=>{
      if(context!==gl||gl.isContextLost())return;
      gl.bindTexture(gl.TEXTURE_2D,color);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
      gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      ready=true;
    };
    im.onerror=()=>{if(context===gl)failed=true};
    im.src=blobUrl;
    const target=texture();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,side,side,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
    const depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,side,side);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    const mix=(x,y,t)=>x+(y-x)*t,rad=Math.PI/180;
    const fabric=new Float32Array(139*3);
    return function render(p){
      if(!ready||gl.isContextLost())return null;
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(mesh);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(vao);gl.bindTexture(gl.TEXTURE_2D,color);
      const s=p.fish?.sit||0,roll=p.body*rad*.69;
      gl.uniform4f(loc.root,p.rootX,p.roof,-p.breath+p.nod*.32+1.1*p.bend,s);
      const walking=p.steps.stride*(1-p.dancing);
      gl.uniform4f(loc.angles,mix(p.tilt,p.dance[0],p.dancing)*rad,p.turn*(.57+.22*walking),p.nod*.012+p.bend*.038,roll);
      gl.uniform4f(loc.flow,p.hair[0][2].x,p.hair[1][2].x,p.t,p.toss);
      gl.uniform4f(loc.braids,p.hair[0][0].x,p.hair[0][1].x,p.hair[1][0].x,p.hair[1][1].x);
      const height=207-Math.max(p.dance[9],p.dance[11]);
      function foot(side){
        const step=side>0?p.legR:p.legL,i=side<0?8:10;
        const reach=p.fish?p.fish.dir*(11+Math.sin(p.fish.t*4.91+side*1.5)*3.8+p.fish.reelUp*3.2):0;
        const x=mix(side*(12+5*p.jump+7*p.rest)+step.x,p.dance[i],p.dancing);
        const y=mix(207-step.lift-(side>0?8:2)*p.jump,p.dance[i+1]+height,p.dancing);
        const w=(1-p.dancing)*(1-s);
        gl.uniform4f(side>0?loc.legR:loc.legL,w*step.z-1.3*step.danceKnee,w*step.kneeX+side*.44*step.danceKnee,
          w*step.kneeZ+step.danceKnee,w*step.roll+step.danceHeel);
        return [mix(x,side*12+reach,s),mix(y,201-3*side*(p.fish?.dir||0),s)];
      }
      gl.uniform4f(loc.foot,...foot(-1),...foot(1));
      gl.uniform4f(loc.wrists,p.left.walk,p.left.wristPitch,p.right.walk,p.right.wristPitch);
      gl.uniform1f(loc.blush,p.blush);gl.uniform1f(loc.heading,p.heading||0);
      const rest=YayaFabric.rest;
      for(let i=0;i<rest.length;i+=3){
        fabric[i]=(p.surface[i]-rest[i]-p.rootX)*.89;
        fabric[i+1]=(p.surface[i+1]-rest[i+1])*.79;
        fabric[i+2]=p.surface[i+2]-rest[i+2];
      }
      for(let i=rest.length;i<fabric.length;i+=3){
        const u=((i/3-121)%9)/8;
        fabric[i]=p.surface[i];
        fabric[i+1]=p.surface[i+1];
        const arm=i<rest.length+27?p.left:p.right;
        fabric[i+2]=p.surface[i+2]+u*(12+Math.max(0,123-p.surface[i+1])*.51)*(1-arm.walk);
      }
      gl.uniform3fv(loc.fabric,fabric);
      gl.drawElements(gl.TRIANGLES,indices.count,indices.componentType,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
      gl.useProgram(outline);gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,target);
      gl.drawArrays(gl.TRIANGLES,0,3);return canvas;
    };
  }
  window.paintYayaMesh=(ctx,p,actor,now)=>{
    if(!window.YayaGLB&&!failed){
      load();
      window.CursorPostures?.draw(ctx,'yaya',0,100,1/.516);
      return false;
    }
    if(!failed)try{
      gpu??=init();
      const canvas=gpu(p);
      if(canvas){
        if(recovering){recovering=false;window.CursorSheets?.release('yaya')}
        ctx.drawImage(canvas,-132,-32,264,264);return true;
      }
    }catch(error){failed=true;console.warn('娅娅使用预渲染动作',error.message)}
    if((failed||recovering||context?.isContextLost())&&window.CursorSheets?.draw(ctx,'yaya',p,actor,now,0,100,264))return true;
    if(!fallback.hasAttribute('src') && window.YayaStill)fallback.src=window.YayaStill;
    if(fallback.naturalWidth) {
      ctx.save();
      ctx.translate(p.rootX,p.roof+100);ctx.rotate(p.tilt*.012);
      ctx.drawImage(fallback,-132,-132,264,264);ctx.restore();
    }else window.CursorPostures?.draw(ctx,'yaya',0,100,1/.516);
    return false;
  };
  window.paintYayaMesh.release=()=>{
    const gl=context;
    gpu=context=null;failed=recovering=false;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    window.CursorSheets?.release('yaya');
  };
})();
