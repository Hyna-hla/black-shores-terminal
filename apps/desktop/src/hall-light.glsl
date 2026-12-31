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
// Keep projection, bay spacing and relief in sync with HallArt.units and hall.js pick().
const float HALF_ROOM=2.5, HEIGHT=4.4, EYE=1.68, PITCH=4.55, START=3.36, END=21.56;
const float FOCUS=.70, HORIZON=.528, BEAM=2.42, PIER_HALF=.157, RELIEF=.105;
const vec3 AMBER=vec3(1.,.672,.345), HAZE=vec3(.19,.268,.39);
const vec3 SKY=vec3(.405,.695,1.), BRASS=vec3(.98,.768,.48);

// Explicit footprints keep subpixel trim stable across divergent face branches.
float lineAA(float d,float halfWidth,float px){
  return fillAA(d-halfWidth,px)-fillAA(d+halfWidth,px);
}
float boxDistance(vec2 d,vec2 radii){
  vec2 q=abs(d)-radii;
  return max(q.x,q.y);
}
vec3 ink(vec2 q,float mip){return textureLod(iChannel3,q,mip).rgb;}

// Intersect the slab in front of the shelves, then the nearest jamb in the ray's
// direction. This includes the end piers and oblique floor reflections in O(1).
const int SHELF=0, PIER=1, CEILING=2, WINDOW_END=3;
struct Hit {float t; int face; float recess;};
Hit intersectRoom(vec3 ro,vec3 rd){
  float across=max(abs(rd.x),.00001);
  float wallT=(HALF_ROOM-sign(rd.x)*ro.x)/across;
  float topT=(HEIGHT-ro.y)/max(rd.y,.00001);
  float endT=(END-ro.z)/max(rd.z,.00001);
  float t=min(wallT,min(topT,endT));
  float front=max(0.,wallT-RELIEF/across);
  if(front<t){
    float z=ro.z+rd.z*front;
    float u=mod((rd.z<0.?-1.:1.)*(z-START)+PIER_HALF,PITCH);
    if(u<=2.*PIER_HALF)return Hit(front,PIER,0.);
    float side=front+(PITCH-u)/max(abs(rd.z),.00001);
    if(side<t)return Hit(side,PIER,1.-(wallT-side)*across/RELIEF);
  }
  return Hit(t,endT<=t?WINDOW_END:topT<=t?CEILING:SHELF,0.);
}

// Project the arched panes in world space. Their penumbra widens towards the
// entrance; the same light falls across the stone, raised mouldings and dust.
float skylight(vec3 p){
  float d=max(0.,END-p.z);
  vec2 q=vec2(abs(p.x+.295*d),p.y+.263*d);
  float rim=length(vec2(q.x,max(0.,q.y-2.04)));
  float blur=.075+.039*d;
  float arch=1.-smoothstep(1.98-blur,1.98+blur,rim);
  float bar=min(abs(q.x-.606),abs(q.x-1.338));
  float panes=.58+.42*smoothstep(.012,blur+.075,bar);
  return arch*panes*(1.-smoothstep(3.,15.,d));
}

vec3 ceiling(vec2 xz,float px){
  vec2 q=vec2(abs(xz.x),mod(xz.y-1.,BEAM)-BEAM*.5);
  float edge=min(abs(q.x-1.27),BEAM*.5-abs(q.y));
  float grain=ink(xz*vec2(.24,.024),max(0.,log2(px*108.))).r;
  vec3 wood=vec3(.112,.074,.078)+vec3(.115,.09,.085)*grain;
  vec3 c=wood*(.63+.37*smoothstep(.105,.34,edge));
  c=mix(c,wood*.54,fillAA(edge-.081,px));
  c*=1.-.39*exp(-abs(edge-.155)*32.);
  c+=BRASS*(.19*lineAA(edge-.098,.009,px)+.098*lineAA(edge-.204,.005,px));
  c+=AMBER*.21*exp(-abs(q.x-2.47)*5.);
  float ring=boxDistance(q,vec2(.238,.295));
  c*=1.-.59*fillAA(ring,px);
  c+=BRASS*(.44*lineAA(ring,.012,px)+.21*lineAA(ring-.057,.006,px));
  float lamp=boxDistance(q,vec2(.152,.166));
  c+=AMBER*(.197*exp(-2.45*length(q))+.22*exp(-max(lamp,0.)*10.));
  c+=vec3(.75,.675,.50)*fillAA(lamp,px+.026);
  return c;
}

vec3 wall(vec3 pos,vec2 px,float lod,Hit hit){
  float zc=(pos.z-START)/(PITCH*2.);
  vec2 st=vec2(pos.x<0.?zc:.5-zc,1.-pos.y/HEIGHT);
  vec3 color=pos.x<0.?textureLod(iChannel0,st,lod).rgb:textureLod(iChannel1,st,lod).rgb;
  float u=fract(zc*2.),v=st.y*1100.;
  float edge=min(u,1.-u)*PITCH;
  float drop=max(0.,3.98-pos.y);
  float cone=edge/(.13+.165*drop);
  float wash=exp(-cone*cone)*smoothstep(.04,.74,drop)*(1.-.17*drop);
  if(hit.face==PIER){
    // Rounded stiles, a recessed return and fine brushed catches on both lips.
    float bevel=smoothstep(.106,.157,edge);
    float flank=hit.recess>0.?1.:0.;
    color*=mix(1.12-.41*bevel,.60-.34*hit.recess,flank);
    color+=BRASS*(.26*lineAA(edge-.141,.006,px.x)+.049*bevel)*(1.-flank);
    color+=AMBER*(.121*wash+.062*exp(-abs(pos.y-2.64)*3.));
    color+=SKY*.105*flank*smoothstep(8.,END,pos.z);
    return color*(.63+.37*smoothstep(0.,.36,pos.y));
  }
  float bay=abs(u-.5)*2.;
  float row=smoothstep(442.,461.,v)*(1.-smoothstep(904.,922.,v));
  float strip=abs(fract((v-455.)/155.+.5)-.5)*155.;
  float lights=smoothstep(415.,440.,v)*(1.-smoothstep(807.,848.,v));
  float bloom=exp(-strip*.084)*.143+exp(-strip*.025)*.06;
  float trim=exp(-abs(v-403.)*.061)+exp(-abs(v-26.)*.05);
  color*=.91+.104*row-.154*bay*bay;
  color*=1.-.48*exp(-max(0.,edge-PIER_HALF)*12.)-.32*exp(-pos.y*6.);
  color+=AMBER*(lights*bloom+.115*trim+.072*wash);
  color+=BRASS*.145*lights*lineAA(strip,2.1,px.y*250.);
  if(iMouse.w*pos.x>0.){
    vec2 d=abs(vec2(pos.z-iMouse.z,pos.y-abs(iMouse.w)));
    vec2 border=d-vec2(.327,.274);
    float edgeDist=max(border.x,border.y);
    float aa=border.x>border.y?px.x:px.y;
    float corner=smoothstep(-.116,-.045,min(border.x,border.y));
    float frame=lineAA(edgeDist,.005+.006*corner,aa);
    float inner=lineAA(edgeDist+.021,.003,aa)*corner;
    color+=BRASS*(.11*exp(-abs(edgeDist)*30.)+.053*fillAA(edgeDist,aa));
    color=mix(color,vec3(1.08,.976,.798),clamp(frame+inner,0.,1.));
  }
  return color;
}

vec3 room(vec3 ro,vec3 rd,Hit hit,float bias,float path){
  vec3 pos=ro+hit.t*rd;
  float travel=hit.t+path;
  float px=max(.0001,travel/(FOCUS*iResolution.x));
#if DEBUG_MODE==1
  return hit.face==WINDOW_END?vec3(.2,.45,1.):hit.face==PIER?vec3(.95,.15,.3):
    hit.face==SHELF?vec3(.3,.95,.35):vec3(1.,.5,.2);
#elif DEBUG_MODE==2
  return vec3(fract((pos.z-START)/PITCH),pos.y/HEIGHT,pos.x<0.?.4:.8);
#endif
  vec3 c;
  if(hit.face==WINDOW_END){
    vec2 st=vec2(.5+pos.x*.2,1.-pos.y/HEIGHT);
    c=textureLod(iChannel2,st,max(0.,log2(px*205.)+bias)).rgb;
    vec2 glass=(st-vec2(.5,.605))*vec2(3.7,4.2);
    c+=SKY*.145*exp(-dot(glass,glass));
  }else if(hit.face==CEILING){
    c=ceiling(pos.xz,px/max(rd.y,.08));
  }else{
    float invX=1./max(abs(rd.x),.055);
    vec2 fp=px*vec2(invX,length(vec2(1.,rd.y*invX)));
    float lod=max(0.,log2(px*265.*sqrt(invX))+bias);
    c=wall(pos,fp,lod,hit);
  }
  float air=max(0.,travel-3.4);
  float haze=1.-exp(-air*(hit.face==WINDOW_END?.006:.017+.00066*air));
  float backlight=smoothstep(8.,END,pos.z);
  c=mix(c,HAZE+SKY*(.135*backlight),haze);
  c+=SKY*(.066*backlight+.138*skylight(pos));
  return c;
}

vec3 marble(vec3 foot,vec3 rd,float dist){
  vec2 uv=foot.xz;
  float depth=smoothstep(3.5,18.,dist);
  float px=dist/(FOCUS*iResolution.x);
  vec2 slope=(uv-vec2(0.,iMouse.x))/EYE;
  vec2 fp=px*sqrt(1.+slope*slope);
  float mip=max(.0,log2(max(.001,fp.y*136.)));
  vec3 n=ink(uv*vec2(.185,.114),mip+1.05)-.5;
  vec3 g=ink(uv*vec2(.59,.52),mip+1.38)-.5;
  vec3 m=n+.32*g;
  float a=abs(uv.x);
  // One rough reflection. Filter normals and broaden the reflection near the viewer.
  float verge=smoothstep(1.60,2.46,a);
  float rough=.009+.009*verge+.007*(1.-depth);
  vec3 ref=normalize(vec3(rd.x,-rd.y,rd.z)+rough*m);
  float bias=1.37+.90*verge+.90*(1.-depth)+.42*m.z;
  vec3 reflected=room(foot,ref,intersectRoom(foot,ref),bias,dist);
  float bend=uv.x*1.3+.44*uv.y+5.3*n.x+2.2*n.y+1.4*g.x;
  float vein=1.-smoothstep(.01,.17+depth*.14,abs(sin(bend)));
  vec3 c=vec3(.065,.067,.086)+.085*m.y+.034*g;
  c+=vec3(.074,.069,.063)*vein*(.66+.8*n.z)*(1.-.67*depth);
  float fresnel=1.-smoothstep(.07,.49,abs(rd.y));
  c+=reflected*mix(.315,.635,fresnel)*vec3(.88,.94,1.)*(1.+.32*m.y);
  c+=SKY*((.041+.061*depth)*exp(-a*1.24)+.155*skylight(foot));
  vec2 tile=vec2(1.35,2.05);
  vec2 joint=abs(fract((uv+vec2(.675,.25))/tile+.5)-.5)*tile;
  float grout=max(lineAA(joint.x,.004,fp.x),lineAA(joint.y,.005,fp.y));
  c*=1.-.29*grout;
  float bay=abs(fract((uv.y-START)/PITCH+.5)-.5)*PITCH;
  c+=AMBER*.054*exp(-bay*bay*2.8-abs(a-2.12)*3.2);
  c*=1.-.58*smoothstep(1.96,2.48,a);
  float inlay=lineAA(a-1.837,.009,fp.x)+.57*lineAA(a-1.914,.004,fp.x);
  c+=BRASS*(.43+.1*n.x)*inlay+AMBER*.034*exp(-abs(a-1.842)*22.);
  return c;
}

// These canvases are authored in display space. Compress the peak once for all
// channels to preserve brass and blue glass hues, with unit slope at the knee.
vec3 shoulder(vec3 c){
  float peak=max(c.r,max(c.g,c.b));
  float excess=max(peak-.705,0.);
  return c*(1.-excess*excess/max(.0001,peak*(.275+excess)));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord){
  vec2 nd=fragCoord/iResolution.xy;
  vec2 uv=(fragCoord-iResolution.xy*vec2(.5,HORIZON))/iResolution.x;
  float s=sin(iMouse.y),c=cos(iMouse.y);
  vec3 ro=vec3(0.,EYE,iMouse.x),rd=normalize(vec3(uv.x*c+FOCUS*s,uv.y,FOCUS*c-uv.x*s));
  Hit hit=intersectRoom(ro,rd);
  float floorT=EYE/max(-rd.y,.000001);
  bool floorHit=floorT<hit.t;
  vec3 col;
  if(floorHit)col=marble(ro+rd*floorT,rd,floorT);
  else col=room(ro,rd,hit,-.48,0.);
#if DEBUG_MODE>0
  if(floorHit)col=vec3(.25,.25,.25);
#else
  float path=min(hit.t,floorT);
  vec3 dust=ro+rd*(.84*path);
  col+=SKY*(.064*exp(-9.*length(rd.xy))+.088*skylight(dust)*smoothstep(3.,15.,path));
  col*=1.-.24*dot(nd-.5,nd-.5);
  // Shade the HUD margins here, before dithering, without a full-window compositing layer.
  float rails=.79*max(1.-smoothstep(0.,.31,nd.y),smoothstep(.80,1.,nd.y));
  float corners=.16*smoothstep(.40,.71,length(nd-vec2(.5,.52)));
  col=mix(shoulder(col),vec3(.026,.034,.052),rails+(1.-rails)*corners);
  col+=ditherTPDF(fragCoord,0);
#endif
  fragColor=vec4(col,1.);
}
