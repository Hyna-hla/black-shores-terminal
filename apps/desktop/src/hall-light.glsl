// Starlit Hall | ch0 / ch1: left & right shelves, ch2: window, ch3: material noise.
// iMouse.xy: camera position along the floor in metres, yaw in radians.
// iMouse.zw: highlighted book centre (world z, signed height), zero for no hover.
#define DEBUG_MODE 0
#define QUALITY 2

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

// ---- shader ----
// @variant QUALITY=1
const float HALF_ROOM=2.5, HEIGHT=4.4, EYE=1.68, PITCH=4.55, START=3.36, END=34.6;
const float FOCUS=.70, HORIZON=.528, ROUGHNESS=.064;
const vec3 AMBER=vec3(1.,.67,.30), HAZE=vec3(.272,.325,.404);
const float BEAM=2.42, SOFT=.013;
float panel(vec2 dist,vec2 wh,float feather){
  vec2 d=abs(dist)-wh;
  return 1.-smoothstep(-feather,feather,max(d.x,d.y));
}
vec3 ink(vec2 q,float mip){return textureLod(iChannel3,q,mip).rgb;}
vec3 ceiling(vec2 xz,float lod){
  vec2 q=vec2(abs(xz.x),mod(xz.y-1.,BEAM)-BEAM*.5);
  float edge=min(abs(q.x-1.27),BEAM*.5-abs(q.y));
  float grain=ink(xz*vec2(.24,.024),lod).r;
  vec3 c=vec3(.137,.081,.077)+.13*grain*vec3(1.,.75,.7);
  c*=.71+.28*smoothstep(.10,.33,edge);
  c+=vec3(.033,.021,.008)*step(.22,edge);
  c=mix(c,vec3(.152,.086,.070),1.-smoothstep(.078,.096,edge));
  c+=vec3(.12,.068,.038)*exp(-abs(edge-.102)*113.);
  c*=1.-.55*exp(-abs(edge-.15)*31.);
  c+=AMBER*(.065*exp(-length(q)*1.25)+.12*exp(-length(q)*3.));
  c*=1.-.64*panel(q,vec2(.242,.32),.027);
  c+=.20*AMBER*exp(-abs(max(q.x-.235,abs(q.y)-.31))*55.);
  c+=AMBER*1.42*panel(q,vec2(.158,.155),SOFT+.004*lod);
  c+=vec3(.54,.54,.5)*panel(q,vec2(.095,.105),.04);
  c+=AMBER*.15*exp(-abs(q.x-2.45)*6.);
  c+=vec3(.052,.041,.033)*exp(-abs(edge-.205)*150.);
  c+=AMBER*.044*exp(-abs(q.x-1.33)*72.);
  c+=.39*AMBER*exp(-length(q*vec2(2.5,1.6))*5.);
  return c;
}
vec3 wall(vec3 pos,float lod){
  bool left=pos.x<0.;
  float zc=(pos.z-START)/(PITCH*2.);
  vec2 st=vec2(left?zc:.5-zc,1.-pos.y/HEIGHT);
  vec3 color=left?textureLod(iChannel0,st,lod).rgb:textureLod(iChannel1,st,lod).rgb;
  float u=fract(zc*2.),v=st.y*1100.;
  float f=abs(fract((v-458.)/155.+.5)-.5)*155.;
  float row=step(448.,v)*(1.-step(916.,v));
  float faces=row*smoothstep(.03,.055,min(u,1.-u));
  color*=.94+.15*row+.046*cos(st.x*17.);
  color*=1.-.24*smoothstep(.62,.96,abs(u-.5)*2.);
  color+=AMBER*(exp(-f*.08)*.23*faces+.12*exp(-abs(v-404.)*.085)+.09*exp(-abs(v-26.)*.09));
  color+=AMBER*.068*exp(-abs(v-450.)*.014);
  color+=vec3(.015,.011,.01)*row;
  color+=AMBER*.125*exp(-abs(v-25.)*.022);
  color+=AMBER*.034*(1.-row)*exp(-abs(u-.47)*2.);
  if(iMouse.w*pos.x>0.){
    vec2 dist=vec2(pos.z-iMouse.z,pos.y-abs(iMouse.w));
    vec2 area=vec2(.326,.274);
    color+=vec3(.98,.84,.48)*(panel(dist,area+.008,.009)-panel(dist,area-.007,.008))+.112*panel(dist,area,.04);
  }
  return color;
}
// Analytical room faces followed by one rough mip-filtered floor reflection.
vec3 room(vec3 ro,vec3 rd,float bias,float path){
  vec3 t=vec3(HALF_ROOM-sign(rd.x)*ro.x,HEIGHT-ro.y,END-ro.z)/max(vec3(abs(rd.x),rd.y,rd.z),vec3(.00001));
  float dist=min(t.x,min(t.y,t.z));
  vec3 pos=ro+dist*rd;
  float lengthToEye=dist+path;
  float lod=max(0.,log2(max(.001,lengthToEye*254./(FOCUS*iResolution.x*max(.24,sqrt(abs(rd.x))))))+bias);
  vec3 c;
  if(t.z<=min(t.x,t.y)){
    vec2 st=vec2(.5+pos.x*.2,1.-pos.y/HEIGHT);
    c=textureLod(iChannel2,st,max(0.,log2(max(.001,lengthToEye*205./(FOCUS*iResolution.x)))+bias-.45)).rgb;
    c+=vec3(.19,.25,.32)*exp(-length((st-vec2(.5,.46))*3.2));
  }else if(t.x<t.y)c=wall(pos,lod);
  else c=ceiling(pos.xz,max(0.,lod-1.));
#if DEBUG_MODE==1
  return t.z<=min(t.x,t.y)?vec3(.2,.45,1.):t.x<t.y?vec3(.3,.95,.35):vec3(1.,.5,.2);
#elif DEBUG_MODE==2
  return vec3(fract((pos.z-START)/PITCH),pos.y/HEIGHT,pos.x<0.?.4:.8);
#endif
  float density=1.-exp(-max(0.,lengthToEye-4.3)*.022);
  c=mix(c,HAZE,density);
  c+=vec3(.06,.095,.146)*smoothstep(13.,33.,pos.z);
  return c;
}
vec3 marble(vec3 foot,vec3 rd,float dist){
  vec2 uv=foot.xz;
  float depth=smoothstep(4.,16.,dist);
  vec3 n=ink(uv*.24,depth*3.);
  vec3 g=ink(uv*vec2(.57,.92),.48+depth*3.);
  vec3 m=(n-.5)+.46*(g-.5);
  float vein=abs(sin(12.*n.x+7.*n.y+4.*n.z+.72*uv.x));
  float a=abs(uv.x);
  float fine=1.-smoothstep(.002,.013+depth*.019,abs(a-1.837));
  vec2 tile=(uv+vec2(.675,.25))/vec2(1.35,2.05);
  vec2 border=abs(fract(tile)-.5);
  float grout=smoothstep(.494-depth*.008,.5,max(border.x,border.y));
  float rough=ROUGHNESS*(.9+.58*g.z);
  vec3 ref=normalize(vec3(rd.x,-rd.y,rd.z)+vec3(m.x,m.y,m.z)*rough);
  vec3 reflected=room(foot,ref,.91,dist);
#if QUALITY>1
  vec3 wobble=vec3(.003,.009,.0017)*(1.+m.x);
  reflected=.54*reflected+.23*(room(foot,normalize(ref+wobble),1.0,dist)+room(foot,normalize(ref-wobble),1.0,dist));
#endif
  vec3 c=vec3(.071,.061,.067)+.155*m.y+vec3(.054,.057,.083)*n;
  c+=.072*vec3(.83,.66,.52)*pow(1.-vein,3.);
  c+=.09*vec3(.54,.76,1.)*exp(-a*1.3)*(.7+m.z);
  c+=reflected*mix(.42,.65,depth)*vec3(.88,.94,1.)*(1.+1.45*m.y);
  c+=AMBER*(.42*fine+.16*(1.-smoothstep(.004,.018,abs(a-1.917))));
  c*=1.-.41*grout*(1.-depth);
  c*=1.-.52*smoothstep(1.93,2.5,a);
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
  else col=room(ro,rd,-.64,0.);
#if DEBUG_MODE>0
  if(floorHit)col=vec3(.25,.25,.25);
#else
  col+=.075*vec3(.64,.83,1.)*exp(-12.*length(rd.xy));
  col*=1.-.34*dot(nd-.5,nd-.5);
  col+=ditherTPDF(fragCoord,0);
#endif
  fragColor=vec4(col,1.);
}
