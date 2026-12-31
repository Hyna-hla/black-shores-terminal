// Starlit Hall | ch0 / ch1: left & right shelves, ch2: window, ch3: material noise.
// iMouse.xy: camera position along the floor in metres, yaw in radians.
// iMouse.zw: highlighted book centre (world z, signed height), zero for no hover.
#define DEBUG_MODE 0

// Library code below is bundled from shader-skills (MIT): https://github.com/gokayfem/shader-skills
// ---- shader-skills library: hash ----
// 3D integer hash, three decorrelated outputs.
uvec3 pcg3d(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    return v;
}
// Map a uint to [0,1) using the top 24 bits, so the result can never round up to 1.0.
float uintToUnit(uint h) { return float(h >> 8u) * (1.0 / 16777216.0); }
vec2 uintToUnit(uvec2 h) { return vec2(h >> 8u) * (1.0 / 16777216.0); }
vec3 uintToUnit(uvec3 h) { return vec3(h >> 8u) * (1.0 / 16777216.0); }
vec4 uintToUnit(uvec4 h) { return vec4(h >> 8u) * (1.0 / 16777216.0); }
// Random vec2 in [0,1)^2 for an integer-valued 2D input.
vec2 hash22(vec2 p) {
    ivec2 q = ivec2(floor(p));
    return uintToUnit(pcg3d(uvec3(q.x, q.y, 0x2545u))).xy;
}

// ---- shader-skills library: post ----
// Triangular-PDF dither of +-1 LSB for 8-bit output. Add AFTER linearToSrgb, right before writing fragColor.
vec3 ditherTPDF(vec2 fragCoord, int frame) {
    vec2 r = hash22(vec2(floor(fragCoord) + 7919.0 * float(frame % 1024)));
    return vec3((r.x + r.y - 1.0) / 255.0);
}

// ---- shader-skills library: coverage ----
float fillAA(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }

// ---- shader ----
// Keep the projection and end wall in sync with HallArt.units and hall.js pick().
const float HALF_ROOM=2.5, HEIGHT=4.4, EYE=1.68, PITCH=4.55, START=3.36, END=21.56;
const float FOCUS=.70, HORIZON=.528, BEAM=2.42;
const vec3 AMBER=vec3(1.,.644,.29), HAZE=vec3(.155,.217,.345);
const vec3 SKY=vec3(.32,.61,1.), BRASS=vec3(.98,.744,.404);

// The difference of two filtered edges conserves the coverage of a subpixel inlay.
// All footprints are explicit: derivatives are undefined across the room-face branches.
float lineAA(float d,float halfWidth,float px){
  return fillAA(d-halfWidth,px)-fillAA(d+halfWidth,px);
}
float boxDistance(vec2 d,vec2 radii){
  vec2 q=abs(d)-radii;
  return max(q.x,q.y);
}
vec3 ink(vec2 q,float mip){return textureLod(iChannel3,q,mip).rgb;}

vec3 ceiling(vec2 xz,float px){
  vec2 q=vec2(abs(xz.x),mod(xz.y-1.,BEAM)-BEAM*.5);
  float edge=min(abs(q.x-1.27),BEAM*.5-abs(q.y));
  float grain=ink(xz*vec2(.24,.024),max(0.,log2(px*108.))).r;
  vec3 wood=vec3(.144,.084,.069)+vec3(.12,.09,.085)*grain;
  vec3 c=wood*(.69+.32*smoothstep(.105,.31,edge));
  c=mix(c,wood*.60,fillAA(edge-.081,px));
  c*=1.-.43*exp(-abs(edge-.155)*32.);
  c+=BRASS*(.148*lineAA(edge-.098,.009,px)+.074*lineAA(edge-.204,.005,px));
  c+=AMBER*.18*exp(-abs(q.x-2.47)*6.);
  float ring=boxDistance(q,vec2(.238,.295));
  c*=1.-.59*fillAA(ring,px);
  c+=BRASS*.42*lineAA(ring,.012,px);
  float lamp=boxDistance(q,vec2(.152,.166));
  c+=AMBER*(.18*exp(-2.7*length(q))+.28*exp(-max(lamp,0.)*13.));
  c+=vec3(.82,.76,.58)*fillAA(lamp,px+.014);
  return c;
}

vec3 wall(vec3 pos,vec2 px,float lod){
  bool left=pos.x<0.;
  float zc=(pos.z-START)/(PITCH*2.);
  vec2 st=vec2(left?zc:.5-zc,1.-pos.y/HEIGHT);
  vec3 color=left?textureLod(iChannel0,st,lod).rgb:textureLod(iChannel1,st,lod).rgb;
  float u=fract(zc*2.),v=st.y*1100.;
  float edge=min(u,1.-u)*PITCH;
  float inside=smoothstep(.155,.206+px.x,edge);
  float bay=abs(u-.5)*2.;
  float row=smoothstep(442.,461.,v)*(1.-smoothstep(904.,922.,v));
  float strip=abs(fract((v-455.)/155.+.5)-.5)*155.;
  float lights=inside*smoothstep(415.,440.,v)*(1.-smoothstep(807.,848.,v));
  float ypx=px.y*250.;
  float bloom=exp(-strip*.079)*.205+exp(-strip*.021)*.077;
  float trim=exp(-abs(v-403.)*.068)+exp(-abs(v-26.)*.059);
  // Occlusion at each upright, a wide diffuse wash and a narrow, filtered brass glint.
  color*=.94+.086*row-.22*bay*bay;
  color*=1.-.36*exp(-abs(edge-.183)*15.)-.34*exp(-pos.y*6.);
  color+=AMBER*(lights*bloom+.133*trim+.04*inside*exp(-abs(v-450.)*.009));
  color+=BRASS*(.19*lights*lineAA(strip,2.4,ypx)+.23*lineAA(edge-.151,.009,px.x));
  color+=vec3(.057,.032,.015)*exp(-abs(edge-.094)*13.);
  color+=SKY*.082*smoothstep(14.,END,pos.z)*(.35+.65*row);
  if(iMouse.w*pos.x>0.){
    vec2 d=abs(vec2(pos.z-iMouse.z,pos.y-abs(iMouse.w)));
    vec2 border=d-vec2(.327,.274);
    float edgeDist=max(border.x,border.y);
    float aa=border.x>border.y?px.x:px.y;
    float corner=smoothstep(-.116,-.045,min(border.x,border.y));
    float glow=exp(-abs(edgeDist)*20.);
    float frame=lineAA(edgeDist,.007+.005*corner,aa);
    float inner=lineAA(edgeDist+.025,.0035,aa)*corner;
    color+=AMBER*(.25*glow+.105*exp(-max(edgeDist,0.)*7.));
    color=mix(color,vec3(1.22,1.01,.64),clamp(frame+inner,0.,1.));
  }
  return color;
}

// Analytical intersections. One mip-filtered reflection, no history buffer or time input.
vec3 room(vec3 ro,vec3 rd,float bias,float path){
  vec3 t=vec3(HALF_ROOM-sign(rd.x)*ro.x,HEIGHT-ro.y,END-ro.z)
        /max(vec3(abs(rd.x),rd.y,rd.z),vec3(.00001));
  float dist=min(t.x,min(t.y,t.z));
  vec3 pos=ro+dist*rd;
  float travel=dist+path;
  float px=max(.0001,travel/(FOCUS*iResolution.x));
  bool windowHit=t.z<=min(t.x,t.y);
#if DEBUG_MODE==1
  return windowHit?vec3(.2,.45,1.):t.x<t.y?vec3(.3,.95,.35):vec3(1.,.5,.2);
#elif DEBUG_MODE==2
  return vec3(fract((pos.z-START)/PITCH),pos.y/HEIGHT,pos.x<0.?.4:.8);
#endif
  vec3 c;
  if(windowHit){
    vec2 st=vec2(.5+pos.x*.2,1.-pos.y/HEIGHT);
    c=textureLod(iChannel2,st,max(0.,log2(px*205.)+bias)).rgb;
    float center=length((st-vec2(.5,.605))*vec2(3.7,4.2));
    c+=SKY*.23*exp(-center*center);
  }else if(t.x<t.y){
    float invX=1./max(abs(rd.x),.055);
    vec2 fp=px*vec2(invX,length(vec2(1.,rd.y*invX)));
    float lod=max(0.,log2(px*265.*sqrt(invX))+bias);
    c=wall(pos,fp,lod);
  }else{
    c=ceiling(pos.xz,px/max(rd.y,.08));
  }
  float haze=1.-exp(-max(0.,travel-4.3)*(windowHit?.006:.021));
  c=mix(c,HAZE,haze);
  c+=SKY*.105*smoothstep(10.,END,pos.z);
  return c;
}

vec3 marble(vec3 foot,vec3 rd,float dist){
  vec2 uv=foot.xz;
  float depth=smoothstep(3.5,18.,dist);
  float px=dist/(FOCUS*iResolution.x);
  vec2 fp=px*sqrt(1.+pow(abs((uv-vec2(0.,iMouse.x))/EYE),vec2(2.)));
  float mip=max(.0,log2(max(.001,fp.y*136.)));
  vec3 n=ink(uv*vec2(.185,.114),mip+1.05)-.5;
  vec3 g=ink(uv*vec2(.59,.52),mip+1.38)-.5;
  vec3 m=n+.32*g;
  float a=abs(uv.x);
  // A polished centre with a slightly rougher verge. Filter the normal before tracing.
  float verge=smoothstep(1.66,2.48,a);
  float rough=.012+.011*verge+.005*(1.-depth);
  vec3 ref=normalize(vec3(rd.x,-rd.y,rd.z)+rough*m);
  vec3 reflected=room(foot,ref,1.16+.85*verge+.55*(1.-depth),dist);
  float bend=uv.x*1.3+.44*uv.y+5.3*n.x+2.2*n.y+1.4*g.x;
  float vein=1.-smoothstep(.01,.135+depth*.14,abs(sin(bend)));
  vec3 c=vec3(.071,.069,.092)+.098*m.y+.037*g;
  c+=vec3(.098,.089,.077)*vein*(.66+.8*n.z)*(1.-.65*depth);
  c+=reflected*mix(.39,.69,depth)*vec3(.86,.94,1.)*(1.+.41*m.y);
  c+=SKY*(.045+.073*depth)*exp(-a*1.2);
  vec2 tile=vec2(1.35,2.05);
  vec2 joint=abs(fract((uv+vec2(.675,.25))/tile+.5)-.5)*tile;
  float grout=max(lineAA(joint.x,.004,fp.x),lineAA(joint.y,.005,fp.y));
  c*=1.-.38*grout;
  c*=1.-.56*smoothstep(1.93,2.5,a);
  float inlay=lineAA(a-1.837,.009,fp.x)+.57*lineAA(a-1.914,.004,fp.x);
  c+=BRASS*(.46+.1*n.x)*inlay+AMBER*.043*exp(-abs(a-1.842)*26.);
  return c;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord){
  vec2 nd=fragCoord/iResolution.xy;
  vec2 uv=(fragCoord-iResolution.xy*vec2(.5,HORIZON))/iResolution.x;
  float s=sin(iMouse.y),c=cos(iMouse.y);
  vec3 ro=vec3(0.,EYE,iMouse.x),rd=normalize(vec3(uv.x*c+FOCUS*s,uv.y,FOCUS*c-uv.x*s));
  float floorT=EYE/max(-rd.y,.000001);
  vec3 foot=ro+rd*floorT;
  bool floorHit=abs(foot.x)<HALF_ROOM&&foot.z<END&&rd.y<0.;
  vec3 col;
  if(floorHit)col=marble(foot,rd,floorT);
  else col=room(ro,rd,-.48,0.);
#if DEBUG_MODE>0
  if(floorHit)col=vec3(.25,.25,.25);
#else
  col+=SKY*.084*exp(-10.*length(rd.xy));
  col*=1.-.27*dot(nd-.5,nd-.5);
  // A soft shoulder only on the brightest values of the authored sRGB textures.
  vec3 excess=max(col-.78,vec3(0.));
  col=min(col,vec3(.78))+.22*excess/(.22+excess);
  col+=ditherTPDF(fragCoord,0);
#endif
  fragColor=vec4(col,1.);
}
