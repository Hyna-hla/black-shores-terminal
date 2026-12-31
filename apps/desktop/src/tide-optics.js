'use strict';
// Tide glass shader. The host binds the five layers and a seeded, repeating noise field.
window.ShoreOptics=String.raw`
// @variant DEBUG_MODE=2
// @variant DEBUG_MODE=5
#define DEBUG_MODE 0

// The host evaluates the two phases once per frame, in transport time.
uniform vec2 capeWind;
uniform float dawn;

// Library code below is bundled from shader-skills (MIT): https://github.com/gokayfem/shader-skills
// ---- shader-skills library: common ----
const float TAU = 6.28318530717959;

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

// ---- shader-skills library: water ----
// Angular frequency sqrt(g*k*tanh(k*depth)) for finite-depth gravity waves. Nonpositive inputs are clamped.
float waterDispersion(float k, float depth, float gravity) {
    k = max(k,0.0);
    float e = exp(-2.0*k*max(depth,0.0));
    return sqrt(max(gravity,0.0)*k*(1.0-e)/(1.0+e));
}
// One sinusoidal wave: vec4(height, dh/dx, dh/dz, Laplacian). Direction is normalized internally; zero uses +X. wavelength > 0, amplitude in meters. footprint filters waves below 2-6 pixels; derivatives hold it constant.
vec4 waterWaveD(vec2 xz, float time, vec2 direction, float wavelength, float amplitude, float depth, float footprint) {
    float dl = length(direction);
    vec2 dir = dl>0.000001 ? direction/dl : vec2(1.0,0.0);
    float lengthM = max(wavelength,0.0001);
    float k = TAU/lengthM;
    float keep = smoothstep(2.0,6.0,lengthM/max(footprint,0.000001));
    float phase = k*dot(dir,xz)-waterDispersion(k,depth,9.81)*time;
    float h = amplitude*keep*sin(phase);
    return vec4(h, amplitude*keep*k*cos(phase)*dir, -k*k*h);
}
// Exact unpolarized dielectric Fresnel for a positive incident cosine and positive refractive indices. Returns 1 for total internal reflection. Caller chooses etaIncident/etaTransmitted for the ray's side.
float fresnelDielectric(float cosIncident, float etaIncident, float etaTransmitted) {
    float ci = clamp(abs(cosIncident),0.0,1.0);
    float ei = max(etaIncident,0.000001), et = max(etaTransmitted,0.000001);
    if (abs(ei-et)<0.0000001) return 0.0;
    float sinT2 = (ei*ei)/(et*et)*max(0.0,1.0-ci*ci);
    if (sinT2>=1.0) return 1.0;
    float ct = sqrt(max(0.0,1.0-sinT2));
    float rs = (ei*ci-et*ct)/max(ei*ci+et*ct,0.000001);
    float rp = (et*ci-ei*ct)/max(et*ci+ei*ct,0.000001);
    return clamp(0.5*(rs*rs+rp*rp),0.0,1.0);
}

// ---- shader-skills library: post ----
// Natural (cos^4) vignette for a pinhole camera: uv is the screen point, focal the camera focal length. Wider lenses vignette more. Multiply HDR color before tonemapping.
float vignette(vec2 uv, float focal) {
    float f2 = focal * focal;
    float k = f2 / (f2 + dot(uv, uv));
    return k * k;
}
// Triangular-PDF dither of +-1 LSB for 8-bit output. Add AFTER linearToSrgb, right before writing fragColor.
vec3 ditherTPDF(vec2 fragCoord, int frame) {
    vec2 r = hash22(vec2(floor(fragCoord) + 7919.0 * float(frame % 1024)));
    return vec3((r.x + r.y - 1.0) / 255.0);
}

// ---- shader ----
// Each render layer shares a 36mm lens. All calculations except local weather use height units.
const vec2 LENS=vec2(-.075,.41567);
const float HORIZON=.568;
const vec3 LAMP=vec3(1.,.69,.375);
// Mount both celestial sources on the wide film gate. Their water paths below
// use the inverse of the very same mount, including the tighter night lens.
const vec2 SUN=vec2(.228,.475);
const vec2 MOON=vec2(.348,.226);
const vec3 SILVER=vec3(.57,.808,1.);
float bell(float d){return exp(-d*d);}

vec2 rndField(vec2 pos){return textureLod(grains,pos,0.).rg-.5;}
float n2(vec2 p){return rndField(p/256.).x;}
vec2 plane(vec2 p,float s,float offset) {return (p-vec2(offset,.535))/s+vec2(0.,HORIZON);}
vec4 bounded(sampler2D layer,vec2 uv) {
    if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return vec4(0.);
    return textureLod(layer,uv,0.);
}
vec3 skyAt(vec2 p) {
    vec2 uv=vec2(.5+p.x/2.25,p.y/.625);
    return textureLod(sky,clamp(uv,vec2(.001),vec2(.999)),0.).rgb;
}
vec4 coastAt(vec2 p) {
    vec2 uv=(p*1536.+vec2(1728.,-383.))/vec2(3456.,580.);
    return bounded(coast,uv);
}
vec4 station(vec2 p) {
    vec2 uv=(p*2944.+vec2(2832.,-1030.))/vec2(3646.,978.);
    return bounded(isle,uv);
}
vec4 reflection(vec2 p) {
    vec2 uv=(vec2(p.x,1.-p.y)*1152.+vec2(1146.,-97.))/vec2(1464.,433.);
    return bounded(mirror,uv);
}
vec4 foreshore(vec2 p) {
    return bounded(reef,vec2(.5+p.x/2.25,p.y));
}
// The two pleated edges on the right share the same plate as the cliff.
// Bend in film-gate space, before taking any opacity, rim or foam samples.
// Smooth support ends inside the fixed ribs, with zero slope at the join.
vec2 windFold(vec2 p) {
    if(p.x<.36 || p.x>.72 || p.y<.305 || p.y>.65) return p;
    float freeEdge=smoothstep(.36,.425,p.x)*(1.-smoothstep(.555,.72,p.x));
    float upper=smoothstep(.305,.371,p.y)*(1.-smoothstep(.458,.574,p.y));
    float lower=smoothstep(.537,.58,p.y)*(1.-smoothstep(.588,.65,p.y));
    float lag=smoothstep(.401,.684,p.x);
    vec2 wave=mix(capeWind.yx,capeWind.xy,lag);
    return p-freeEdge*(vec2(.0061,.0084)*wave*upper+vec2(.0037,.0047)*wave.yx*lower);
}
vec3 apply(vec3 under,vec4 top){return under*(1.-top.a)+top.rgb;}
float sunPath(float u,float k,float tilt,float depth){
    float focus=0.008+depth*.075;
    float band=bell((u-k+tilt*(.64+depth*2.9))/focus);
    return band;
}
// Each rain impact expands on the water plane. Fade subpixel rings into the roughness term.
float impact(vec2 planePt,float t,float fp){
    if(fp>.083)return 0.;
    vec2 cell=floor(planePt);
    vec2 seed=textureLod(grains,(cell+.5)/256.,0.).rg;
    vec2 local=fract(planePt)-mix(vec2(.26),vec2(.74),seed);
    float age=fract(t*1.26+seed.r+seed.g*2.2);
    float d=length(local)-age*.197;
    return bell(d/(.012+.5*fp))*(1.-age)*smoothstep(.0,.084,age)*(1.-smoothstep(.021,.083,fp));
}
vec3 sea(vec2 p,float t,float resolve,vec3 horizon) {
    float a=max(.001,p.y-HORIZON),z=7.2/a;
    float rough=.628+.122*wet;
    vec2 seaPt=vec2(p.x*z/1.5,z);
    float fp=z*1.11/(iResolution.y*cam.x);
    // Project a pixel along the ray as well as across it. The foreshortened
    // far field cannot resolve the shortest crests or individual rain impacts.
    float footprint=fp*inversesqrt(max(.003,a));
    float detail=1.-smoothstep(.085,.48,footprint);
    vec4 swell=waterWaveD(seaPt,t*.72,vec2(.27,.85),5.57,.025,4.8,fp)
             +waterWaveD(seaPt,t*.72,vec2(-.45,.49),3.31,.013,3.3,fp)
             +waterWaveD(seaPt,t*.68,vec2(.9,-.39),1.59,.0065,3.1,fp);
    vec2 q=seaPt*vec2(.008,.015);
    vec2 curl=rndField(q*.177+vec2(.341,t*.003));
    vec2 slope=rndField(q*.39+curl*.014+vec2(.22,-.006*t))*.42;
    slope+=rndField(q*.73+vec2(.011*t,t*.006)+slope*.018)*.63;
    slope+=rndField(q*1.61+slope*.016-vec2(.003*t,.012*t))*(.24+.23*detail);
    slope+=rndField(q*3.57+vec2(.023*t,-.008*t))*(.29*detail);
    slope=slope*vec2(.047,.081)+swell.yz*.54;
    slope*=rough*smoothstep(.001,.095,a);
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    vec3 V=normalize(vec3(-p.x,a,-1.5));
    vec3 R=reflect(-V,N);
    float F=fresnelDielectric(dot(V,N),1.,1.333);
    vec2 uv=vec2(p.x,p.y)+slope*vec2(.49,1.08)*smoothstep(.007,.076,a);
    vec3 reflected=skyAt(vec2(p.x+.18*slope.x,HORIZON-clamp(R.y*1.51,.008,.55)));
    vec4 f=coastAt(vec2(p.x,1.203-p.y)+slope*vec2(.38,1.01));
    vec3 distant=skyAt(vec2(p.x+slope.x*.65+.13*curl.y, .536+.51*slope.y));
    reflected=mix(reflected,apply(distant,f),.53*smoothstep(.026,.052,a)*(1.-smoothstep(.195,.437,a)));
    horizon=mix(horizon,distant,smoothstep(.08,.185,a));
    vec4 h=reflection(uv);
    vec4 nearby=reflection(uv+vec2(.0003,.0078));
    h=mix(h,nearby,.31);
    h.rgb+=h.a*vec3(.071,.127,.188)*(1.-night*.8);
    reflected=mix(reflected,apply(reflected,h),resolve*smoothstep(.061,.084,a));
    vec3 albedo=mix(vec3(.022,.161,.231),vec3(.058,.365,.371),curl.x+.5);
    albedo=mix(albedo,vec3(.021,.082,.158),night);
    albedo=mix(albedo,vec3(.082,.161,.23),wet*.42);
    vec3 C=mix(albedo,reflected*vec3(.74,.864,.97),clamp(.14+.82*F,.1,1.));
    float high=smoothstep(.018,.072,-slope.y);
    C+=high*.043*(1.-night*.71);
    float ripple=slope.x-slope.y;
    // A reflected point occupies an irregular column of wave facets.
    float reflectionAwake=smoothstep(.049,.114,a)*(1.-smoothstep(.244,.444,a))*night*resolve;
    float returnLight=sunPath(p.x,-.221,slope.x,a)*.59+sunPath(p.x,.012,slope.x,a)*.36;
    returnLight+=sunPath(p.x,.092,slope.x,a)*.22+sunPath(p.x,-.106,slope.x,a)*.23;
    C+=vec3(1.,.638,.348)*returnLight*reflectionAwake*(.052+.65*smoothstep(.011,.059,-slope.y));
    C+=vec3(.18,.353,.442)*smoothstep(.008,.052,slope.y)*smoothstep(.03,.16,a)*.073;
    C+=vec3(.157,.189,.26)*ripple;
    C+=vec3(.35,.43,.5)*smoothstep(.034,.083,-ripple)*.19;
    float twilight=dusk+.48*dawn;
    C+=vec3(.064,.049,.047)*twilight;
    C=mix(C,horizon*.71,(.116+twilight*.12)*smoothstep(.076,.4,a));
    // One bright ribbon, a softly scattered skirt and isolated glints on facing facets.
    float glint=pow(clamp(.48+9.2*slope.y+2.8*slope.x,0.,1.),5.);
    float axis=(mix(SUN.x*1.095+.00764,MOON.x,night)-.002)*cam.w/cam.x;
    float path=sunPath(p.x,axis,slope.x,a*1.39);
    float spread=bell((p.x-axis+slope.x*1.26)/(.026+.166*a));
    float facets=smoothstep(.019,.054,-slope.y+.41*slope.x+.009*curl.x);
    float sheen=(.072+.56*glint+.52*facets)*path+spread*(.065+.27*high);
    vec3 light=mix(vec3(1.,.872,.708)-twilight*vec3(.0,.155,.217),SILVER,night);
    C+=light*sheen*(1.-wet*.79)*(1.-night*.18)*smoothstep(.016,.088,a);
    // The night close-up looks through the gap between the jetty and the reef.
    // Keep the silver path in that gap as the long swells flatten in the distance.
    if(night>.0){
        float sliver=bell((p.x-axis+.63*slope.x)/(.014+.17*a));
        float crest=n2(p*vec2(83.,613.)+vec2(.32,-.73)*t)+.32*curl.x;
        float flecks=smoothstep(.11,.48,crest)*smoothstep(.009,.035,a)*(1.-smoothstep(.09,.17,a));
        C+=SILVER*night*((.61*sliver+.117*spread)*flecks*(1.-.81*wet)+.042*high);
    }
    float amber=bell((p.x+.075+1.1*slope.x)/(.004+.043*a));
    C+=amber*LAMP*(.176+high*.64)*resolve*smoothstep(.065,.19,a);
    float shallows=smoothstep(.162,.44,a);
    vec2 siltUV=seaPt*vec2(.088,.17)+slope*1.47+curl*.033;
    float strata=n2(siltUV*6.)+.61*n2(siltUV*22.7)+.24*n2(siltUV*108.);
    float glitter=pow(clamp(-slope.y*13.+.19+strata*.21,0.,1.),5.);
    C+=vec3(.037,.074,.081)*shallows*strata*(1.-night*.67);
    C+=vec3(.021,.036,.064)*sin(slope.y*62.+.12*strata)*(.16+.69*shallows);
    C+=vec3(.206,.261,.307)*glitter*mix(.24,1.,shallows)*(.36+.64*detail);
    // The bottom of the channel is still. Only the refracted light moves with the swell.
    float bed=clamp(.5+.67*n2(seaPt*6.38)+.37*n2(seaPt*24.3),0.,1.);
    float stone=abs(n2(seaPt*4.2)+.37*n2(seaPt*14.5));
    C+=shallows*(bed-.5)*vec3(.076,.101,.111)*(.87-.57*night);
    C+=bell(stone/.024)*vec3(.018,.029,.039)*shallows*(1.-.76*night);
    C+=glint*shallows*vec3(.073,.081,.083)*(1.-.41*night);
    if(wet>ice && a>.14){
        float rings=impact(seaPt*.76,t,fp*.76)+.58*impact(seaPt*1.11+11.45,t+.417,fp*1.11);
        C+=vec3(.36,.51,.66)*rings*.38*smoothstep(.14,.286,a);
    }
    C=mix(horizon*.834,C,smoothstep(.0,.036,a));
#if DEBUG_MODE == 2
    return vec3(slope*6.+.5,F);
#endif
    return C;
}
vec3 firmament(vec2 S,vec2 gate,float wisp,float skySpread){
    vec2 lightAxis=S-SUN;
    float sunDist=length(lightAxis);
    vec3 C=skyAt(S);
    // Diffuse the baked solar disc into its cloud bank on overcast plates.
    if(wet>.0 && sunDist<.036){
        vec3 cover=skyAt(S+vec2(.042,.006));
        C=mix(C,cover,.94*(1.-smoothstep(.016,.036,sunDist)));
    }
    // Cool skylight reaches the upper deck first. Low, transmitted light
    // survives below the cloud base, particularly just after sunrise.
    float zenith=1.-smoothstep(.07,.51,S.y);
    float day=max(0.,1.-night-dusk-dawn);
    float holes=smoothstep(.017,.188,C.b-C.r);
    vec3 upper=vec3(-.125,-.006,.075)*day*(.31+.69*holes)
              +vec3(-.106,.014,.096)*dawn+vec3(-.097,-.024,.112)*dusk;
    C+=upper*zenith*(1.-.81*wet);
    float deck=bell((S.y-.461+.008*wisp)/.131);
    C+=deck*(vec3(.072,.025,-.009)*dawn+vec3(.087,.023,-.029)*dusk)*(1.-.68*wet);
    C=mix(C,C*vec3(.689,.805,.983),night);
    C=mix(C,vec3(.257,.336,.422),.17*wet*zenith*(1.-night));
    // The scattered core of the Milky Way sits directly behind the lantern.
    if(portrait>.001){
        float magnitude=smoothstep(.482,.761,C.b)*smoothstep(.328,.65,C.g);
        C+=vec3(.48,.61,.86)*magnitude*(.31+.058*sin(iTime*2.1+dot(S,vec2(408.21,526.73))))*portrait;
        C+=vec3(.076,.091,.123)*bell((S.x+.13-.12*S.y)/.166)*exp(-6.8*S.y)*portrait;
        vec2 q=gate-MOON;
        float d=length(q);
        float pixel=1./(iResolution.y*cam.w);
        float disc=1.-smoothstep(.025-pixel,.025+pixel,d);
        float cut=smoothstep(.024-pixel,.024+pixel,length(q+vec2(.010,.007)));
        float moon=smoothstep(.34,.92,night)*(1.-.887*wet);
        C+=moon*SILVER*(.084*bell(d/.141)+.114*bell(d/.051));
        C+=moon*disc*cut*vec3(.81,1.03,1.27);
    }
    // The low sun is occluded by the upper cloud bank and the foreground.
    float openSky=(1.-night)*(.89-.68*wet);
    float skyAngle=lightAxis.x/(.08+sunDist);
    float shafts=n2(vec2(skyAngle*6.,3.7))+.44*n2(vec2(skyAngle*21.1,6.341))+.21*n2(vec2(skyAngle*73.1,.6));
    vec3 scatter=mix(vec3(.967,.878,.731)-vec3(.0,.14,.235)*(dusk+.51*dawn),vec3(.752,.863,.972),wet);
    C+=scatter*openSky*skySpread*(.052+.08*shafts)*smoothstep(.01,.056,sunDist);
    float clearSun=(1.-wet)*(1.-smoothstep(.08,.66,night));
    float rim=bell(sunDist/.043)+.31*bell(sunDist/.121);
    float globe=1.-smoothstep(.0115,.015,sunDist);
    C+=clearSun*(vec3(.084,.053,.024)*rim+vec3(.34,.26,.146)*globe);
    C+=vec3(.136,.073,.032)*wet*(dusk+.66*dawn)*bell((S.y-.509+.016*wisp)/.076);
    C+=vec3(.058,.066,.102)*bell((S.y-.49+.024*wisp)/.031)*(.62+wisp*.57)*night;
    C+=vec3(.095,.112,.159)*portrait*exp(-15.*length((S-vec2(-.126,.042))*vec2(1.,.54)));
    return C;
}
void mainImage(out vec4 color,in vec2 fc){
    vec2 p=vec2(fc.x-.5*iResolution.x,iResolution.y-fc.y)/iResolution.y;
    float t=iTime;
    float outTime=t-linger;
    vec2 screen=vec2(fc.x/iResolution.x,1.-fc.y/iResolution.y);
    // Invert the camera once. Only P changes when the lens moves.
    // Water, architecture, the drafting pass and its light sources share this ray.
    vec2 P=(p-cam.yz)/cam.x+vec2(0.,HORIZON);
    float wideFocal=cam.x/cam.w;
    vec2 gate=vec2(.002,.535+portrait*.159)+(P-vec2(0.,HORIZON))*wideFocal;
    vec2 Q=plane(gate-vec2(0.,portrait*.159),1.054+.335*portrait,.00072);
    vec2 G=windFold((gate-vec2(.00412-.061*portrait,.65+.154*portrait))/(1.071+.251*portrait)+vec2(0,.65));
    vec2 S=plane(vec2(gate.x,gate.y*.535/(.535+.159*portrait)),1.095,.00764);
    vec2 lamp=P-LENS;
    float dist=length(lamp);
    float v=length(vec2(lamp.x,lamp.y*1.22));
    float mist=clamp(n2(P*vec2(6.,19.)+t*.18)+.47*n2(P*vec2(19.,46.)-t*.26)+.5,0.,1.);
    vec2 wind=vec2(.109,-.019)*t+capeWind*vec2(.026,.013);
    float wisp=n2(P*vec2(3.4,32.2)-wind)+.44*n2(P*vec2(12.,75.)-wind*2.17)+.18*n2(P*vec2(37.,125.)-wind*3.);
    float trace=1.-smoothstep(.396,1.844,t);
    float delay=.307*smoothstep(0.,.67,v)+.038*(.5-mist);
    float arrive=.19+.81*smoothstep(.457,1.566,t-delay);
    float bright=smoothstep(.533,1.72,t);
    vec3 horizon=skyAt(vec2(S.x,.552));
    vec2 lightAxis=S-SUN;
    float skySpread=bell(length(lightAxis*vec2(2.44,3.16)));
    // Only the thin waterline needs both full lighting paths.
    vec3 C=vec3(0.);
    if(P.y<HORIZON+.018) C=firmament(S,gate,wisp,skySpread);
    if(P.y>HORIZON) C=mix(C,sea(P,t,bright,horizon),smoothstep(HORIZON,HORIZON+.018,P.y));
    vec4 land=coastAt(Q);
    float farFog=clamp(.218+.15*wet+.068*night+.186*smoothstep(.39,.594,Q.y),0.,.72);
    vec3 haze=mix(horizon,vec3(.34,.461,.647),.39+.24*wet);
    haze=mix(haze,vec3(.087,.127,.199),night*.67);
    land.rgb=mix(land.rgb*.924,haze*land.a,farFog);
    C=apply(C,land);
    vec4 island=station(P);
    vec3 lightSide=mix(vec3(.24,.366,.524),vec3(.096,.134,.221),night);
    float fog=.031+.092*wet+.141*smoothstep(.45,.64,P.y);
    vec3 smoke=mix(lightSide,haze,.29);
    island.rgb=mix(island.rgb,smoke*island.a,fog);
    island.rgb+=vec3(.017,.044,.101)*wet*island.a;
    C=mix(C,haze,.22*bell((P.y-.586)/.026)*mist);
    vec3 marine=mix(mix(horizon,vec3(.67,.803,.839),.37),vec3(.238,.298,.467),night);
    float bank=bell((P.y-.592+wisp*.021)/.043)*clamp(.51+wisp*.84,0.,1.);
    C=mix(C,marine,(.321+.14*wet)*bank);
    float lowHaze=bell((P.y-.55+wisp*.017)/.086)*clamp(.483+wisp*.8,0.,1.);
    C=mix(C,marine,.131*lowHaze);
    C+=vec3(.061,.086,.145)*bell((P.y-.503)/.077)*wet*mist;
    // The optical sweep resolves architectural mass first, then the smaller cliff facets.
    float evening=(dusk+.37*dawn)*(1.-wet*.81);
    vec2 toSun=lightAxis/max(length(lightAxis),.0001);
    if(evening>.01 && island.a>.002){
        float rim=1.-station(P-toSun*.0029).a;
        island.rgb+=vec3(.246,.133,.05)*rim*island.a*evening;
        island.rgb+=vec3(.091,.045,.024)*skySpread*island.a*evening;
    }
    C=apply(C,island*arrive);
    float shadow=clamp(.48+.94*n2(vec2(P.x*3.4-t*.156,P.y*5.6+.3)),0.,1.);
    C*=1.-(.049+.066*wet)*(1.-night)*island.a*shadow*arrive;
    C+=vec3(.061,.073,.089)*lowHaze*island.a*night;
    float vapor=bell((P.y-.634-.012*mist)/.013)*mist;
    C=mix(C,haze,vapor*(.42-.23*night));
    C+=vec3(.83,.914,1.)*bell((P.y-.619)/.0021)*.045*mist*(1.-night);
    // Fine ocean spray breaks the hard edge where the breakwater meets the sea.
    float shelf=bell((P.y-.649-.008*wisp)/.007)*clamp(.36+.72*wisp,0.,1.);
    C=mix(C,marine,shelf*(.29+.111*wet));
    vec4 front=foreshore(G);
    float aquatic=clamp((front.b-front.r)*3.4,0.,1.);
    front.rgb=mix(front.rgb,lightSide*front.a,.063+wet*.053);
    front.rgb+=vec3(.02,.046,.094)*aquatic*(1.-night*.65);
    front.rgb*=vec3(.903,.897,.97);
    float pearl=smoothstep(.24,.67,front.b)*smoothstep(.076,.332,front.b-front.r);
    float folds=smoothstep(.027,.157,front.r-front.g*.63);
    front.rgb+=vec3(.08,.071,.117)*pearl*folds;
    front.rgb+=vec3(.032,.117,.121)*pearl*(1.-folds)*(.59+.21*wisp);
    // Pearl on the ribs is lit from within. Backlight only the surfaces facing the sky.
    float lip=smoothstep(.086,.357,front.r)*smoothstep(.22,.489,front.b-front.g*.42);
    front.rgb+=vec3(.046,.015,.059)*lip*(1.-.64*ice);
    front.rgb*=1.-.356*night;
    if(front.a>.001 && evening>.01){
        vec4 inset=foreshore(G-toSun*.0021);
        vec4 inset2=foreshore(G-toSun*.0083);
        float edge=.77*(1.-inset.a)+.23*(1.-inset2.a);
        float l=dot(front.rgb,vec3(.2126,.7152,.0722));
        front.rgb=mix(front.rgb,vec3(l)*vec3(1.14,.754,.747),evening*.357);
        front.rgb+=vec3(.231,.133,.062)*evening*front.a*(edge*mix(1.,.37,smoothstep(.618,.68,G.y))+.186*pearl);
    }
    vec4 shoalReflection=foreshore(G-vec2(.001,.005+.007*mist));
    C=mix(C,C*.45+shoalReflection.rgb*.39,shoalReflection.a*smoothstep(.607,.76,P.y));
    if(G.y>.64 && front.a<.999){
        float foam=foreshore(G+vec2(.001,.0018+mist*.004)).a;
        foam+=foreshore(G-vec2(.0009,.0025+mist*.003)).a;
        float speckle=n2(G*vec2(137.,623.)+vec2(0.,t*1.32));
        // A fringe of water breaks against the rock, thinning between wave crests.
        float bound=foreshore(G+vec2(.0064,.0043)).a+foreshore(G-vec2(.0064,.0043)).a;
        float tide=smoothstep(.14,.86,mist+.62*speckle);
        float froth=.36*min(1.,foam)*tide+.102*min(1.,bound)*tide*tide;
        C+=vec3(.36,.496,.563)*(1.-night*.68)*froth;
        C+=vec3(.21,.39,.59)*smoothstep(.25,.77,speckle+mist*.47)*shelf*.271;
        C*=1.-min(1.,bound)*.084*(1.-tide);
    }
    if(wet>.0){
        vec3 nightTint=vec3(.049,.069,.126);
        C=mix(C,C*vec3(.67,.727,.887)+nightTint,wet*night);
        front.rgb*=mix(vec3(1.),vec3(.69,.73,.84),wet*night);
    }
    if(ice>.0){
        float snow=smoothstep(.21,.61,dot(front.rgb,vec3(.27,.54,.19))+mist*.14);
        front.rgb=mix(front.rgb,vec3(.82,.89,.98)*front.a,ice*snow*.57);
        C=mix(C,vec3(.85,.92,.99),ice*.12);
    }
    C=apply(C,front);
    C=mix(C,C*vec3(.84,.955,1.03)+vec3(.014,.04,.069),wet*(1.-night)*.67);
    C*=1.-night*.088;
    float penumbra=1.-smoothstep(.014,.49,C.b);
    C+=night*penumbra*vec3(.038,.052,.076);
    C=mix(C,vec3(.232,.285,.386),night*(1.-front.a)*(.098+.23*mist)*bell((P.y-.59)/.086));
    C=mix(C,vec3(dot(C,vec3(.239,.667,.094))),.153*night+.083*wet);
    // Soft aerial shaft, tight Fresnel hotspot and a restrained horizontal ghost.
    float aim=(t-2.658)*1.334;
    float width=.004+.085*abs(lamp.x);
    float beamY=(lamp.y+lamp.x*(.036+.065*sin(t*2.03)))/width;
    float beam=bell(beamY)+.28*bell(beamY*.41);
    float reach=exp(-dist*2.27)*smoothstep(.0,.066,abs(lamp.x));
    float side=smoothstep(-.054,.054,lamp.x*aim);
    float pulse=bell(aim/.498);
    float power=smoothstep(.54,1.33,t)*(1.-smoothstep(2.82,3.61,outTime));
    vec3 tungsten=mix(vec3(1.,.778,.492),vec3(.69,.839,1.),.39*wet);
    float scatterPower=.093+.136*mist+.079*wet+.036*night;
    float shaft=side*beam*reach*scatterPower*(1.-.79*pulse)*(.85+.24*wisp);
    float bloom=exp(-54.*dist)*.408+exp(-14.*dist)*(.076+.058*wet)+exp(-238.*dist)*.86;
    float flare=bell(lamp.y/.00113)*exp(-7.5*abs(lamp.x))*(.006+.116*pulse);
    // Soft warm return from the bridge and lower gallery, under the moving beam.
    vec2 aprons=(P-vec2(-.221,.527))*vec2(1.,1.29);
    vec2 gallery=(P-vec2(.027,.526))*vec2(1.,1.58);
    float mistLight=.22*exp(-32.*length(aprons))+.13*exp(-35.*length(gallery));
    C+=LAMP*mistLight*(.46+.67*night)*arrive*(1.-front.a);
    C+=tungsten*power*(bloom*(.39+.36*pulse)+shaft+flare)*(1.-front.a);
    float vignette=1.-.25*smoothstep(.21,.74,length((screen-.5)*vec2(1.06,.9)));
    C*=vignette*exposure;
    // Split the cool mids from warm practical lights, roll bright values gently.
    float Y=dot(C,vec3(.2126,.7152,.0722));
    float heel=smoothstep(.0,.35,Y)*(1.-smoothstep(.37,.8,Y));
    C+=vec3(-.003,.012,.017)*heel*(1.-.7*dusk-.34*dawn);
    C=mix(vec3(dot(C,vec3(.21,.72,.07))),C,1.04-.078*wet);
    C+=.145*(C-.422)*smoothstep(vec3(.02),vec3(.35),C)*(1.-smoothstep(vec3(.68),vec3(1.),C));
    C+=vec3(.008,.011,.015)*(1.-smoothstep(.01,.147,Y));
    C=min(C,vec3(.82))+.18*(1.-exp(-max(C-.82,vec3(0.))/.18));
    // Blueprint and title share the same negative space, light axis and film gate.
    vec3 blue=vec3(.019,.063,.115)+vec3(.108,.19,.282)*exp(-2.51*dist);
    float base=trace*.94;
    C=mix(C,blue+vec3(.125,.231,.285)*C,base);
    // The silhouette fades through blue twilight. Preserve the edges long enough
    // to place the emerging wordmark, without a ring or a noisy luma cut.
    float center=bell(length((p-vec2(.0,.49))*vec2(1.66,3.17)));
    float veil=smoothstep(2.884,4.394,outTime+.25*center+.063*(mist-.5));
    vec3 end=vec3(.019,.051,.103)+vec3(.049,.101,.17)*bell(length(p-vec2(.056,-.44))*.94);
    end+=vec3(.104,.143,.19)*bell((p.x+.19)/.47)*exp(-abs(p.y-.46)*1.93);
    end+=.026*n2(vec2(p.x*1.31+.17*t,p.y*6.9));
    vec3 lifted=mix(C,C*vec3(.52,.66,.84)+vec3(.014,.034,.056),smoothstep(2.83,3.751,outTime));
    C=mix(lifted,end,veil);
    // Keep the triangular noise fixed in screen space. Slightly stronger in
    // the dark title wash, where downsampling otherwise reveals 8-bit steps.
    C+=ditherTPDF(fc,0)*(1.15+.54*max(veil,night));
#if DEBUG_MODE == 5
    C=vec3(island.a,land.a,front.a);
#endif
    color=vec4(clamp(C,0.,1.),1.);
}
`;
