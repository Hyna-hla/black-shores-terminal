'use strict';

// The four skinned companions share a contour pass. The mesh stores
// orthographic depth in alpha. Zero marks empty pixels, never fur or cloth.
(() => {
  const quad=`#version 300 es
  out vec2 uv;
  void main(){
    uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(uv*2.-1.,0.,1.);
  }`;
  const contour=fine=>`#version 300 es
  precision highp float;
  uniform sampler2D paint;
  uniform int pig;
  const bool fine=${fine?'true':'false'};
  in vec2 uv;
  out vec4 result;
  void main(){
    vec4 base=texture(paint,uv);
    vec2 px=1./vec2(textureSize(paint,0));
    if(fine)px=vec2(1./384.);
    vec3 ink=fine?vec3(.30,.148,.242):pig==1?vec3(.416,.181,.228):vec3(.241,.102,.184);
    // A depth break separates touching forms (hoof and belly, paw and
    // controller). It does not outline every triangle or every UV island.
    if(base.a>.12){
      float lo=1.,hi=0.;
      for(int i=0;i<8;i++){
        float a=float(i)*.78539816;
        float d=texture(paint,uv+vec2(cos(a),sin(a))*px*1.47).a;
        lo=min(lo,d);hi=max(hi,d);
      }
      float boundary=1.-smoothstep(.012,.155,lo);
      float crease=smoothstep(.020,.062,hi-base.a);
      float edge=smoothstep(.023,.075,base.a-lo);
      float dim=smoothstep(.033,.094,texture(paint,uv+vec2(-3.,4.)*px).a-base.a);
      vec3 c=base.rgb*(1.-vec3(.077,.105,.08)*dim);
      float amount=fine?max(.61*boundary,max(.36*crease,.28*edge)):
                        max(.82*boundary,max(.48*crease,.43*edge));
      result=vec4(mix(c,ink,amount),1.);
    }else{
      float nearInk=0.,outer=0.;
      for(int i=0;i<12;i++){
        float a=float(i)*.52359878;
        vec2 dir=vec2(cos(a),sin(a))*px;
        outer=max(outer,texture(paint,uv+dir*(fine?4.35:3.42)).a);
        if(i%2==0)nearInk=max(nearInk,texture(paint,uv+dir*(fine?1.10:1.25)).a);
      }
      float line=smoothstep(.045,.385,nearInk);
      float alpha=max(line,smoothstep(.035,.285,outer)*.96);
      result=vec4(mix(vec3(.999,.971,.956),ink,line*(fine?.73:1.))*alpha,alpha);
    }
  }`;

  window.CursorInk={quad,contour};
})();
