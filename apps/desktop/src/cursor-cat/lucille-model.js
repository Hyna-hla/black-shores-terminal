'use strict';
// Real-time Lucille deformer and local face material.
(()=>{
const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 tex;
layout(location=3) in vec4 rig;
layout(location=4) in vec4 strand;
layout(location=5) in vec4 tailBind;
uniform vec3 tailCurve[17];
uniform vec4 heading,touch,aim;
uniform vec4 beat,locks,tuck,stride,spring,cat,trim,body,head,look,hair,fly,cue,detail,armL,armR,legL,legR;
out vec2 uv;
out vec3 norm;
out vec3 object;
out float glove;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 orient(vec3 p,vec3 a){
  p.yz=rot(a.x)*p.yz;p.xz=rot(-a.y)*p.xz;p.xy=rot(a.z)*p.xy;return p;
}
vec3 alignBone(vec3 p,vec3 a,vec3 b){
  a=normalize(a);b=normalize(b);vec3 ax=cross(a,b);
  return p+cross(ax,p)+cross(ax,cross(ax,p))/max(.015,1.+dot(a,b));
}
vec3 segment(vec3 p,vec3 a,vec3 b,vec3 A,vec3 B){
  vec3 v=b-a,axis=B-A;
  float u=clamp(dot(p-a,v)/dot(v,v),0.,1.);
  return A+alignBone(p-a,v,axis)+u*(axis-normalize(axis)*length(v));
}
void main(){
  vec3 p=pos-vec3(.003273,0,0);object=p;uv=tex;
  glove=0.;
  float x=abs(p.x),s=sign(p.x),t=cue.x,motion=detail.x;
  float raise=cue.z,grasp=cue.w,jump=detail.z;
  vec3 n=normal,pivot=vec3(0,.312,.01),ang=vec3(-.024*detail.y,body.w,body.z);
  vec3 offset=vec3(body.xy,0),q=orient(p-pivot,ang)+pivot+offset,N=orient(n,ang);
  float stepW=stride.x,run=detail.y;
  float crouch=spring.x+spring.z;
  float catJump=spring.y;
  if(rig.z>.0001){
    // A two-link boot chain. The toe lifts on the returning step and settles onto the ground plane.
    vec4 f=s<0.?legL:legR;
    vec3 hip=vec3(s*.065,.258,.004),knee=vec3(s*.072,.157,.005),ankle=vec3(s*.069,.054,.002);
    vec3 H=orient(hip-pivot,ang)+pivot+offset;
    float toe=f.z;
    vec3 A=ankle;
    A.z+=f.x-.051*jump*(spring.w==s?1.:.15);
    A.x+=s*(.028*jump+.008*f.w)+f.x*.32*stride.y;
    // Keep each planted boot aligned with the floor as the pelvis turns above it.
    float bootTurn=body.w*(1.-raise);
    A.xz=rot(-bootTurn*.82)*A.xz;
    A.y+=f.y;
    vec3 diff=A-H;
    vec3 axis=normalize(diff);
    vec3 front=vec3(sin(body.w),0.,cos(body.w));
    front=normalize(front-axis*dot(axis,front));
    float shortening=clamp(.204-length(diff),0.,.09);
    float reach=sqrt(max(0.,.101*shortening-.25*shortening*shortening));
    vec3 K=.5*(H+A)+(.004+.83*reach+.013*f.w)*front;
    K.x+=s*(.010*crouch+.007*f.w)+.011*beat.x-.009*s*raise;
    vec3 thigh=H+alignBone(p-hip,knee-hip,K-H);
    vec3 shin=A+alignBone(p-ankle,knee-ankle,K-A);
    vec3 boot=p-ankle;boot.yz=rot(toe)*boot.yz;boot.xz=rot(-.72*bootTurn)*boot.xz;boot+=A;
    vec3 leg=mix(boot,shin,smoothstep(.046,.110,p.y));
    leg=mix(leg,thigh,smoothstep(.128,.181,p.y));
    leg=mix(leg,q,smoothstep(.202,.267,p.y));
    leg.y=max(.00002,leg.y);
    vec3 nn=mix(alignBone(n,knee-ankle,K-A),alignBone(n,knee-hip,K-H),smoothstep(.128,.181,p.y));
    vec3 bn=n;bn.yz=rot(toe)*bn.yz;bn.xz=rot(-.72*bootTurn)*bn.xz;
    nn=mix(bn,nn,smoothstep(.046,.111,p.y));
    q=mix(q,leg,rig.z);N=mix(N,nn,rig.z);
  }
  if(rig.w>.0001){
    float along=tailBind.x*16.;
    int i=min(15,int(along));
    float u=along-float(i);
    vec3 p0=tailCurve[max(0,i-1)],p1=tailCurve[i],p2=tailCurve[i+1],p3=tailCurve[min(16,i+2)];
    vec3 v0=(i==0?p2-p1:.5*(p2-p0)),v1=(i==15?p2-p1:.5*(p3-p1));
    vec3 center=mix(p1,p2,u*u*(3.-2.*u))+u*(1.-u)*((1.-u)*v0-u*v1);
    vec3 tangent=normalize(6.*u*(1.-u)*(p2-p1)+(3.*u*u-4.*u+1.)*v0+(3.*u*u-2.*u)*v1);
    vec3 side=normalize(cross(vec3(0,1,0),tangent));
    vec3 up=cross(tangent,side);
    vec3 radial=tailBind.y*up+tailBind.z*side+tailBind.w*tangent;
    vec3 skin=center+radial;
    q=mix(q,skin,rig.w);
    N=mix(N,normalize(radial+vec3(.000001)),rig.w);
  }
  if(rig.y>.0001){
    // Elbow and wrist in model space, with a small lateral arc on the way up.
    vec4 ch=s<0.?armL:armR;
    vec3 a0=vec3(.111*s,.459,.014),b0=vec3(.177*s,.385,.015),c0=vec3(.235*s,.316,.014);
    vec3 upper=b0-a0,lower=c0-b0,a=a0;
    // The recording gives eye-relative screen positions. Retarget the two hands
    // independently and cancel the chest rotation before placing the elbow.
    float flickAngle=s<0.?beat.z:beat.w;
    vec3 eyes=orient(vec3(0.,-.006,.133),vec3(head.z,head.y,head.x))+vec3(look.xy+vec2(0.,.687),.061);
    vec2 mark=eyes.xy+ch.xy;
    mark.x+=s*(.0042+.0031*beat.y)+.00094*beat.y;
    mark.y+=.0010-.00045*beat.y;
    vec2 target=rot(-body.z)*(mark-pivot.xy-offset.xy-vec2(-.012*flickAngle,.0175));
    float foreshorten=sin(body.w);
    float depth=.157-.34*(ch.y+.167)+.008*s*locks.z;
    vec3 c=vec3((target.x-foreshorten*(depth-pivot.z))/max(.68,cos(body.w)),target.y+pivot.y,depth);
    c.x=s*clamp(c.x*s,.038,.186);
    c.y=clamp(c.y,.389,.572);
    vec3 reach=c-a;
    float span=length(reach);
    vec3 axis=reach/max(.0001,span);
    vec3 pole=normalize(vec3(s*(.46+.080*beat.y),-1.,.12+.16*locks.z*s));
    pole=normalize(pole-dot(pole,axis)*axis);
    float elbowArc=sqrt(max(.0012,.116*.116-.25*span*span));
    vec3 b=.5*(a+c)+elbowArc*pole;
    b.x=s*max(.129,s*b.x);
    b=mix(b,vec3(.164*s,.398,.087),grasp);c=mix(c,vec3(.135*s,.406,.158),grasp);
    float u=clamp(raise+grasp,0.,1.);
    vec3 rest1=upper,rest2=lower;
    rest1.xy=rot(-s*(.25+.25*stepW))*rest1.xy;
    rest2.xy=rot(-s*(.28+.18*stepW))*rest2.xy;
    rest1.yz=rot(-(.71+.22*run)*ch.z+ch.w+.39*crouch)*rest1.yz;
    rest2.yz=rot(-.79*ch.z-.16-.25*stepW-.41*run+.24*crouch)*rest2.yz;
    // Spring up with one paw high and the other tucked in. Reverse on wheel-down.
    float high=.5+.5*s*spring.w;
    rest1=mix(rest1,vec3(s*(.071+.023*high),-.025+.059*high,.052),catJump);
    rest2=mix(rest2,vec3(s*(-.039+.075*high),.076+.013*high,.046),catJump);
    vec3 ba=mix(rest1,b-a,u),cb=mix(rest2,c-b,u);
    ba=normalize(ba)*mix(length(rest1),length(b-a),u);
    cb=normalize(cb+vec3(.026*s,0,.057)*u*(1.-u)*4.)*mix(length(rest2),length(c-b),u);
    // After the anticipation arc, solve the paw in the same plane as
    // the cursor. The spare arm folds across the body for balance.
    if(touch.x>.00001){
      float pair=touch.z;
      float lead=s==touch.y?1.:pair;
      float load=heading.z;
      float strong=touch.x;
      vec2 spot=vec2(s*mix(clamp(s*aim.x,.217,.296),.061,pair),
                     clamp(aim.y,.265,.540)+.144*load+.047*touch.w);
      spot=mix(vec2(s*.168,.424+.049*load),spot,lead);
      vec2 local=rot(-body.z)*(spot-pivot.xy-offset.xy)+pivot.xy;
      vec3 reachTo=vec3(local,.10+.083*pair+.031*load);
      reachTo.x=(local.x-sin(body.w)*(reachTo.z-pivot.z))/max(.80,cos(body.w));
      vec3 delta=reachTo-a;
      delta*=min(1.,.198/max(.001,length(delta)));
      vec3 aimDir=normalize(delta);
      vec3 pole=vec3(s*(.20+.59*pair),-1.,-.21);
      pole=normalize(pole-aimDir*dot(pole,aimDir));
      vec3 halfSpan=.5*delta;
      vec3 bendArc=pole*sqrt(max(.0001,.100*.100-dot(halfSpan,halfSpan)));
      vec3 goalA=halfSpan+bendArc,goalB=halfSpan-bendArc;
      ba=normalize(mix(ba,goalA,strong))*mix(length(ba),length(goalA),strong);
      cb=normalize(mix(cb,goalB,strong))*mix(length(cb),length(goalB),strong);
    }
    b=a+ba;c=b+cb;
    float bend=1.-smoothstep(.366,.415,p.y-.46*(x-.177));
    vec3 up=a+alignBone(p-a0,upper,ba),fore=b+alignBone(p-b0,lower,cb);
    fore+=cb*clamp(dot(p-b0,lower)/dot(lower,lower),0.,1.)*(1.-length(lower)/length(cb));
    up+=ba*clamp(dot(p-a0,upper)/dot(upper,upper),0.,1.)*(1.-length(upper)/length(ba));
    vec3 arm=mix(up,fore,bend),an=mix(alignBone(n,upper,ba),alignBone(n,lower,cb),bend);
    float distal=dot(p-c0,lower)/length(lower);
    float paw=max(touch.x,max(u,catJump));float fingers=smoothstep(.002,.049,distal)*paw;
    glove=rig.y*smoothstep(-.031,-.010,distal)*smoothstep(.21,.86,paw);
    arm=mix(arm,c+(arm-c)*vec3(.86,.69,.79)+vec3(-.002*s,-.011,-.006),fingers);
    vec3 knuckle=arm-c;
    float len=length(knuckle);
    float flick=smoothstep(-.048,.001,distal)*raise;
    // Turn the wrist after the elbow, keeping a round tucked fist.
    float tilt=.92*flickAngle-.084*s+.08*beat.y*s;
    knuckle.xy=rot(flick*tilt)*knuckle.xy;
    an.xy=rot(flick*tilt)*an.xy;
    knuckle.yz=rot(flick*(-.16+.18*beat.y))*knuckle.yz;
    an.yz=rot(flick*(-.16+.18*beat.y))*an.yz;
    arm=c+knuckle;
    float rounded=smoothstep(-.014,.017,distal)*paw;
    arm=mix(arm,c+normalize(knuckle+vec3(.00001))*mix(len,.036,.62),rounded);
    vec3 fist=arm-c;
    fist.y-=.004*raise*smoothstep(.009,.038,distal);
    fist.z+=.006*raise*smoothstep(.016,.046,distal);
    if(distal>-.038&&raise>.12){
      // Turn the finger row toward the viewer as the palm closes.
      // Preserve the original spread across all four fingers, then curl
      // their end joints back toward the thumb rather than into the wrist.
      vec3 rise=normalize(mix(normalize(cb),vec3(-.100*s,.965,.24),.60));
      vec3 across=normalize(cross(rise,vec3(s*.31,0.,1.)));
      vec3 front=cross(across,rise);
      vec3 outAxis=normalize(vec3(-lower.y*s,s*lower.x,0.));
      float localB=dot(p-c0,outAxis);
      float across0=p.z-c0.z-.002;
      float curl=smoothstep(.008,.039,distal);
      float freeLen=max(.0,distal-.011);
      float theta=freeLen*(94.+9.*beat.y);
      float rad=.013-.004*curl+.52*clamp(.006-localB,-.009,.009);
      float knY=min(distal,.011)+.003*smoothstep(-.009,.014,distal)+rad*sin(theta);
      knY-=.005*smoothstep(.014,.037,abs(across0))*smoothstep(-.014,.016,distal);
      float knZ=.012-localB*1.08+rad*(cos(theta)-1.);
      vec3 palm=across*(-s*across0*(.96-.18*curl))+rise*knY+front*knZ;
      vec2 digit=rot(-theta)*vec2(dot(n,normalize(lower)),-dot(n,outAxis));
      vec3 lit=across*(-s*n.z)+rise*digit.x+front*digit.y;
      palm.xy=rot(tilt)*palm.xy;
      lit.xy=rot(tilt)*lit.xy;
      float closed=smoothstep(-.039,.008,distal)*smoothstep(.12,.85,raise)*.78;
      fist=mix(fist,palm,closed);
      an=mix(an,lit,closed);
    }
    arm=c+fist;
    q=mix(q,orient(arm-pivot,ang)+pivot+offset,rig.y);
    N=mix(N,orient(normalize(an),ang),rig.y);
  }
  if(rig.x>.0001){
    float braid=strand.y,nearLock=strand.z;
    float hang=(1.-smoothstep(.324,.667,p.y))*strand.x;
    float side=smoothstep(-.19,.19,p.x),pull=mix(fly.x,fly.y,side),delay=mix(hair.x,hair.y,side);
    float tip=1.-smoothstep(.422,.60,p.y);
    float ahoge=smoothstep(.994,1.119,p.y)*(1.-smoothstep(.048,.112,x));
    float fringe=smoothstep(.725,.763,p.y)*(1.-smoothstep(.770,.936,p.y))*smoothstep(.188,.247,p.z);
    float ear=smoothstep(.913,1.087,p.y)*smoothstep(.091,.166,x);
    vec3 origin=vec3(0,.687,.061),h=p;
    // A glance toward the leading wrist, with jaw and cheeks following the smile.
    float skin=smoothstep(.134,.158,p.z)*(1.-smoothstep(.215,.227,p.z));
    float iris=1.-smoothstep(.021,.042,length((vec2(x,p.y)-vec2(.096,.680))*vec2(1.,1.16)));
    h.x+=skin*iris*look.w;
    h.y-=skin*iris*(.0028*beat.y+.005*touch.x)*(1.-head.w);
    float cheekMask=1.-smoothstep(.006,.051,length(vec2(x-.106,p.y-.635)));
    float chinMask=(1.-smoothstep(.557,.596,p.y))*(1.-smoothstep(.045,.119,x));
    h.y+=skin*(.0041*cheekMask-.0031*chinMask)*look.z*locks.w;
    vec3 a=vec3(head.z*(1.-.64*hang),head.y*(1.-.70*hang),head.x*(1.-.69*hang));
    float fine=motion*(.036*sin(6.2*t)+.034*sin(11.*t+1.8*s));
    h.xy+=vec2(s*.024*ear*(jump+fine*4.+crouch)+ahoge*(hair.w*.89+.014*sin(7.*t)*motion),-ear*(abs(fine)*.09+detail.w*.024+crouch*.033));
    h.x+=fringe*(hair.w*.135+.0027*sin(7.1*t+p.x*16.)*motion);
    h.y+=fringe*(fly.z*.111+.0018*sin(6.8*t+p.x*9.)*motion);
    h.x+=ahoge*(.40*locks.x-.026*locks.z)+ear*(.076*locks.x-.008*locks.z);
    h.y+=ear*(.011*beat.y+.008*locks.z*s-.009*look.z*locks.w)+ahoge*.015*beat.y;
    h.x+=fringe*(.004*locks.z+.050*locks.x);
    h=orient(h-origin,a)+origin+vec3(look.xy,0);
    float curl=motion*sin(4.9*t-4.7*p.y+3.4*p.x);
    float lock=mix(delay,hair.z,nearLock),throwX=mix(lock,pull*.69+hair.z*.61,braid);
    float spread=(.006+.028*jump+.008*raise*(1.+curl));
    h.x+=hang*(throwX+.008*curl+(2.*smoothstep(-.088,.088,p.x)-1.)*spread);
    h.x+=braid*hang*pull*.42;
    float tie=braid*(1.-smoothstep(.412,.598,p.y));
    h.y+=tie*(.026*raise+.70*mix(trim.x,trim.y,side)+head.x*(-p.x)*.245);
    h.x+=tie*s*.010*raise;
    h.x+=tie*(.40*pull+.18*delay);
    h.x+=nearLock*hang*hair.x*.22;
    h.y+=hang*(fly.z+.26*abs(throwX)+.009*curl+.011*(2.*side-1.)*head.x);
    // The upper locks carry the head turn first. The ends travel on after the turn.
    h.x+=hang*(mix(.22*locks.x,.48*locks.y,tip)*(.74+.24*nearLock)-.012*locks.z*braid);
    h.y+=hang*(.012*beat.y-.022*locks.z*(2.*side-1.)*tip);
    // Continue the plait into the crown beyond the last weighted link.
    // Distribute motion along the braid rather than bending it at the parting.
    float bridgeMask=smoothstep(.55,.568,p.y)*(1.-smoothstep(.604,.626,p.y));
    bridgeMask*=1.-smoothstep(.019,.033,abs(x-(.327-.663*(p.y-.502))));
    bridgeMask*=1.-smoothstep(.018,.028,abs(p.z+.031));
    float guide=max(braid,bridgeMask)*locks.w;
    vec2 knot=vec2(.328*s,.497);
    vec3 rigid=vec3(head.z,head.y,head.x);
    vec3 dest=vec3(knot+vec2(pull+.009*s+.008*beat.x,.036+mix(trim.x,trim.y,side)),-.026+.017*locks.z*s);
    vec3 root0=vec3(.249*s,.613,-.033);
    vec3 root=orient(root0-origin,rigid)+origin+vec3(look.xy,0);
    vec2 restAxis=root0.xy-knot;
    vec3 delta=p-vec3(knot,-.026);
    float arc=clamp(dot(delta.xy,restAxis)/dot(restAxis,restAxis),0.,1.);
    // Rotate each cross section with the centreline so the high bow never flattens.
    vec2 arch=vec2(s*.0045,-.0045);
    vec2 along=root.xy-dest.xy+4.*arch*(1.-2.*arc);
    float angle=atan(restAxis.x*along.y-restAxis.y*along.x,dot(restAxis,along));
    vec3 ribbon=mix(dest,root,arc);
    ribbon.xy+=4.*arch*arc*(1.-arc)+rot(angle)*(delta.xy-restAxis*arc);
    ribbon.z+=delta.z+.007*arc;
    float whip=clamp(-.36*locks.z+3.6*locks.y+1.7*delay,-.67,.67);
    vec3 endLock=delta;
    endLock.xy=rot(mix(.72*angle,whip,1.-smoothstep(.385,.487,p.y)))*delta.xy;
    ribbon=mix(ribbon,dest+endLock,1.-smoothstep(.497,.528,p.y));
    h.z+=hang*(.013*curl-.21*abs(throwX)-.016*raise*nearLock);
    h=mix(h,ribbon,guide);
    h.xy+=strand.w*tip*vec2(hair.w*.37+s*.008,fly.z*.37);
    h.z+=strand.w*tip*.016;
    float bridge=1.-smoothstep(.552,.586,p.y);
    float neck=bridge*(1.-smoothstep(.072,.101,x))*(1.-smoothstep(.11,.155,p.z));
    q=mix(q,h,rig.x*(1.-.40*neck));N=mix(N,orient(n,a),rig.x);
  }
  if(cat.x>.00005){
    // Four points of support. The small character's head rests against the forepaws.
    float f=cat.x,z=cat.y,b=cat.z,d=cat.w;
    float sit=tuck.x, curlPaw=tuck.y, cheek=tuck.z,wrap=tuck.w;
    float breath=.0043*sin(t*2.25)+.0012*sin(t*4.5-.51);
    vec3 hub=vec3(0,.198+.053*b-.071*sit+breath,-.046+.024*sit);
    float span=mix(1.33,1.70,sit);
    vec3 rest=vec3(0,.345,.005);
    vec3 r=p-rest;r.yz=rot(span)*r.yz;r+=hub;
    vec3 rn=n;rn.yz=rot(span)*rn.yz;
    // Knees travel forward under the chest, ankles fold behind the knees.
    if(rig.z>.0001){
      vec3 hip=vec3(s*.065,.257,.004),knee=vec3(s*.072,.157,.005),ankle=vec3(s*.069,.054,.002);
      vec3 H=hip-rest;H.yz=rot(span)*H.yz;H+=hub;
      vec3 K=vec3(s*(.083+.012*sit),.110+.020*b-.046*sit,-.099+.056*sit);
      vec3 A=vec3(.080*s,.060+.006*sit,-.194+.091*sit);
      vec3 thigh=segment(p,hip,knee,H,K),calf=segment(p,knee,ankle,K,A);
      float toe=mix(.19,1.12,sit);
      vec3 shoe=p-ankle;shoe.yz=rot(toe)*shoe.yz;shoe+=A;
      vec3 part=mix(shoe,calf,smoothstep(.053,.113,p.y));
      part=mix(part,thigh,smoothstep(.126,.184,p.y));
      part=mix(part,r,smoothstep(.202,.255,p.y));
      part.y=max(.002,part.y);
      vec3 bn=n;bn.yz=rot(toe)*bn.yz;
      vec3 localN=mix(bn,alignBone(n,knee-ankle,K-A),smoothstep(.053,.112,p.y));
      localN=mix(localN,alignBone(n,knee-hip,K-H),smoothstep(.125,.185,p.y));
      r=mix(r,part,rig.z);rn=mix(rn,localN,rig.z);
    }
    // Face the open screen. Curve the spine away from the chin as the hips roll onto one side.
    float yaw=d*(.92+.19*sit+.50*sit*(1.-smoothstep(.20,.425,p.y)));
    r.xz=rot(-yaw)*r.xz;rn.xz=rot(-yaw)*rn.xz;
    r.x-=d*(.082+.025*sit);
    if(rig.y>.0001){
      float nearPaw=.5-.5*s*d;
      float tuckHand=smoothstep(.19*(1.-nearPaw),1.-.19*nearPaw,curlPaw);
      vec3 a0=vec3(s*.111,.459,.014),e0=vec3(s*.177,.385,.015),w0=vec3(s*.235,.316,.014);
      vec3 A=a0-rest;A.yz=rot(span)*A.yz;A+=hub;
      vec3 E=vec3(.142*s,.146+.023*b,.096+.036*b);
      vec3 W=vec3(.159*s,.030,.194);
      A.xz=rot(-yaw)*A.xz;E.xz=rot(-yaw)*E.xz;W.xz=rot(-yaw)*W.xz;
      A.x-=d*(.082+.025*sit); E.x-=d*.082;W.x-=d*.082;
      vec3 pocket=vec3(d*(.132-.177*nearPaw),.055,.138+.091*nearPaw);
      vec3 pillow=vec3(d*(.157-.072*nearPaw),.037+.009*nearPaw,.264+.112*nearPaw);
      E=mix(E,pocket,sit);W=mix(W,pillow,tuckHand);W.y+=.027*sin(3.14159*tuckHand);
      vec3 upper=segment(p,a0,e0,A,E),lower=segment(p,e0,w0,E,W);
      vec3 pawDir=normalize(mix(vec3(.31*d,-.71,.77),vec3(d*(nearPaw*1.45-.75),-.19,.54),tuckHand));
      vec3 local=p-w0;
      float ahead=dot(local,normalize(w0-e0));
      float depth=dot(local,normalize(vec3(.081*s,.058,0.)));
      vec3 palm=W;
      palm.x+=d*(.42*ahead+.89*local.z);
      palm.z+=.82*ahead-.42*local.z*d;
      palm.y+=.81*depth-.037*smoothstep(-.009,.047,ahead);
      vec3 digits=mix(palm,W+alignBone(local,w0-e0,pawDir),tuckHand);
      glove=max(glove,.47*rig.y*smoothstep(-.012,.014,ahead)*f);
      float finger=smoothstep(-.030,.008,dot(p-w0,normalize(w0-e0)));
      float elbow=smoothstep(-.034,.030,dot(p-e0,normalize(w0-a0)));
      vec3 arm=mix(mix(upper,lower,elbow),digits,finger);
      arm.y=max(.003,arm.y);
      vec3 un=mix(alignBone(n,e0-a0,E-A),alignBone(n,w0-e0,W-E),elbow);
      un=mix(un,alignBone(n,w0-e0,pawDir),finger);
      float armOuter=smoothstep(.10,.147,x);
      float sleeve=armOuter*(1.-smoothstep(.395,.485,p.y));
      float cuff=mix(rig.y,sleeve,smoothstep(.373,.411,p.y));
      r=mix(r,arm,cuff);rn=mix(rn,un,cuff);
    }
    if(rig.w>.0001){
      // Bend the original striped tail along the spine of each pose.
      float u=clamp((-p.x-.048)/.276,0.,1.);
      float v=p.y-(.257-.105*smoothstep(0.,.59,u)+.043*smoothstep(.54,.99,u));
      float tip=sin(2.28*t-1.2*u);
      // In the defensive stance the hips anchor the tail. A travelling
      // wave lifts the middle, then the tip curls back over the crest.
      float f0=tailBind.x,f1=1.-f0;
      float swish=.5+.5*sin(5.6*t-2.4*f0);
      vec3 a0=vec3(-d*.211,.198+.056*b,-.148);
      vec3 a1=vec3(-d*.365,.166+.107*b,-.138);
      vec3 a2=vec3(-d*(.535+.036*swish),.350+.094*b,-.072);
      vec3 a3=vec3(-d*(.443+.047*sin(4.8*t)+.018*b),.426+.086*b+.043*swish,-.018+.061*tip);
      vec3 trail=f1*f1*f1*a0+3.*f0*f1*f1*a1+3.*f0*f0*f1*a2+f0*f0*f0*a3;
      vec3 axle=normalize(f1*f1*(a1-a0)+2.*f1*f0*(a2-a1)+f0*f0*(a3-a2));
      vec3 across=normalize(vec3(d*axle.y,-d*axle.x,0.));
      vec3 grain=across*tailBind.y+axle*tailBind.w;
      trail+=grain;
      vec3 curl=vec3(-d*(.303-.286*u+.009*tip*u),.076-.035*sin(3.14159*u)+.033*u*u+.005*tip*u+v,.127+.234*u);
      curl.x-=d*.044*sin(3.14159*u);
      curl.z-=.15*(1.-smoothstep(0.,.24,u));
      vec3 tube=mix(trail,curl,wrap);
      tube.z+=mix(tailBind.z,p.z+.13,wrap);
      r=mix(r,tube,rig.w*smoothstep(.031,.094,x));
      rn=mix(rn,vec3(-d*n.x,n.y,n.z),rig.w);
    }
    if(rig.x>.0001){
      vec3 h=p-vec3(0,.687,.046);
      float hairSide=2.*smoothstep(-.106,.106,p.x)-1.;
      float strandFall=(1.-smoothstep(.411,.659,p.y))*strand.x;
      float drape=1.-smoothstep(.38,.65,p.y);
      float ear=smoothstep(.915,1.1,p.y)*smoothstep(.105,.177,x);
      float Ahoge=smoothstep(.994,1.119,p.y)*(1.-smoothstep(.048,.112,x));
      z=cheek;
      h.xy+=vec2(ear*s*(.083*b+.039*z)+Ahoge*.023*sin(t*3.9),-ear*(.113*b+.068*z+.01*sin(t*3.28+2.*s)));
      float twitch=pow(max(0.,cos(1.06*t)),30.)*sin(17.*t);
      h.y+=ear*twitch*.023*z*(.55+.45*s*d);
      float wriggle=(.012+.021*b)*sin(14.*t)*b+.018*sin(1.7*t)*z;
      h.y+=strandFall*(.066+.151*z+.022*abs(p.x));
      h.x+=strandFall*(hairSide*(.025+.026*z)-d*(.078-.018*z)+(.009-.005*z)*sin(t*4.4+hairSide));
      h.z-=drape*(.110+.073*z);
      h.y+=.023*z*drape*d*p.x;
      h.x-=d*strand.x*drape*.038*z;
      vec3 tilt=vec3(.061+.096*z-.081*b,.34*d*(1.-z)-.155*d*z,-.12*d-.266*d*z+wriggle);
      vec3 hc=vec3(d*(.115+.012*b-.023*z),.365-.105*z-.046*sit+.039*b+breath,.195+.062*z+.037*b);
      h=orient(h,tilt)+hc;
      float soften=.032+.009*sin(37.*p.x+15.*p.z);
      float spread=soften*log(1.+exp(clamp((soften-h.y)/soften,-30.,8.)));
      h.x+=spread*hairSide*.21;
      h.z-=spread*.46;
      h.y+=spread;
      float along=smoothstep(.14,.27,-d*p.x)*strand.x;
      h.y-=along*z*.099*drape*smoothstep(.031,.194,h.y);
      // Pin the plait where it meets the jacket and blend its twist over several links.
      float anchor=(1.-smoothstep(.485,.563,p.y))*smoothstep(.08,.12,x)*(1.-smoothstep(.19,.24,x));
      float scarf=max(strand.w,anchor*(1.-smoothstep(.02,.105,abs(p.z-.035))))*(1.-smoothstep(.484,.586,p.y));
      h=mix(h,r,scarf);
      h.y+=.03*strand.w*cheek*drape;
      r=mix(r,h,rig.x);rn=mix(rn,orient(n,tilt),rig.x);
    }
    r.y=max(.003,r.y);
    q=mix(q,r,f);N=mix(N,rn,f);
  }
  // Turn the entire rig, after local deformations and before projection.
  // Normals turn with it, keeping a fixed key light on rear views.
  q.xz=rot(-heading.x)*q.xz;N.xz=rot(-heading.x)*N.xz;
  q.y+=cue.y;norm=normalize(N);
  gl_Position=vec4(q.x/.715,(q.y-.562)/.715,-q.z,1.);
}`;
const fs=`#version 300 es
precision highp float;
uniform vec4 face,cat,head,look,cue,trim;
in float glove;
in vec2 uv;
in vec3 norm;
in vec3 object;
uniform sampler2D colorMap;
out vec4 outColor;
float ink(float d,float width){return 1.-smoothstep(width-.0018,width+.0018,d);}
void main(){
  vec3 n=normalize(norm),c=texture(colorMap,uv).rgb;
  float key=dot(n,normalize(vec3(-.48,.63,.80)));
  float fall=(1.-smoothstep(-.4,.33,key))*.155;
  c*=1.-fall*vec3(.82,1.1,1.);
  c+=vec3(.059,.048,.042)*smoothstep(.42,.98,key);
  c+=vec3(.074,.046,.029)*pow(1.-abs(n.z),3.);
  c=mix(vec3(dot(c,vec3(.23,.63,.14))),c,1.08);
  if(glove>.001){
    float light=.5+.5*key;
    vec3 leather=mix(vec3(.194,.103,.100),vec3(.430,.293,.266),light);
    float finger=smoothstep(.42,.72,c.r);
    float distal=(abs(object.x)-.235)*.644-(object.y-.316)*.766;
    float fold=smoothstep(.006,.022,distal);
    vec3 padded=mix(c*1.08,leather,.43+finger*.57);
    padded+=vec3(.036,.025,.024)*smoothstep(.68,.95,key);
    padded*=1.-.099*exp(-pow(abs(distal-.012)/.0023,2.));
    padded+=fold*vec3(.021,.012,.010);
    padded*=1.-.12*finger*(1.-fold);
    c=mix(c,padded,glove);
  }
  float x=abs(object.x),y=object.y,z=object.z;
  if(z>.125&&y>.546&&y<.764&&x<.179){
    float shut=head.w,joy=look.z;
    float sleep=cat.y, hiss=cat.z;
    float side=sign(object.x);
    float accent=face.x-.5, heat=face.y, dance=face.z;
    float pulse=dance*accent;
    float close=clamp(shut+side*face.w*.115*shut*(1.-shut),0.,1.);
    float u=(x-.096)/.052;
    vec3 peach=vec3(.982,.867,.808)-vec3(.038,.067,.060)*smoothstep(.066,.158,x);
    float blush=exp(-pow(abs(x-.108)/.043,2.)-pow(abs(y-.644-.003*heat)/.030,2.));
    vec3 skin=mix(peach,vec3(1.,.631,.524),blush*(.24+.43*heat+.058*pulse));
    vec2 eye=abs(vec2((x-.096)/.058,(y-.681)/.044));
    float mask=1.-smoothstep(.958,1.333,pow(dot(eye*eye,eye*eye),.25));
    // One continuous curve defines both the aperture and the upper lash.
    // The lower lid rises as the smile develops, with no second edge showing through.
    float happy=.684+.0032*pulse+.0012*side*face.w-(.010+.0026*pulse)*u*u+.0093*u;
    float rest=.673+.0118*u*u+.002*u;
    float closed=mix(mix(.677-.0037*u*u+.005*u,happy,max(heat,joy)),rest,sleep);
    float upper=mix(.715-.020*u*u+.005*u,closed,close);
    float lower=mix(.644+.021*u*u-.001*u,closed,close);
    float width=mix(1.044,.875,close);
    float tipLift=smoothstep(.34,1.,abs(u)/width);
    lower=mix(lower,upper,.68*tipLift*smoothstep(.04,.51,close));
    lower+=.0032*heat*(1.-close);
    float clipped=max(max(y-upper,lower-y),(abs(u)-width)*.042);
    float lid=smoothstep(-.0022,.0001,clipped);
    float dim=smoothstep(.004,.105,close);
    c=mix(c,skin,lid*mask*dim);
    float sparkle=exp(-pow(abs(u-.30*side)/.088,2.)-pow(abs(y-.699)/.0046,2.));
    c+=sparkle*vec3(.085,.118,.144)*dance*(1.-dim)*(.78+.62*pulse);
    c=mix(c,vec3(1.,.646,.524),(.27*heat+.045*dance)*blush);
    float fadeTip=1.-smoothstep(.68,.96,abs(u));
    float stroke=(.0069-.0028*u*u+.0010*u+.00042*pulse)*mix(1.,fadeTip,close);
    float lash=ink(abs(y-upper),max(.00005,stroke))*(1.-smoothstep(width-.047,width+.031,abs(u)));
    float outY=upper+.002+.0051*smoothstep(.58,.985,u);
    float taper=1.-smoothstep(.67,1.03,u);
    float flick=ink(abs(y-outY),.0037*taper)*smoothstep(.57,.75,u)*(1.-smoothstep(.897,1.017,u));
    lash=max(lash,flick*(1.-sleep));
    vec3 lashColor=mix(vec3(.346,.164,.118),vec3(.625,.272,.224),smoothstep(.35,.95,close));
    c=mix(c,lashColor,lash*dim);
    float arc=(x-.107)/.023;
    float cheek=ink(abs(y-.637-.34*(x-.104)-5.2*(x-.105)*(x-.105)),.0044*max(.0,1.-arc*arc))*ink(abs(x-.107),.022);
    float peachStroke=ink(abs(y-.630-.04*(x-.113)),.00115)*ink(abs(x-.114),.011);
    c=mix(c,vec3(.989,.539,.353),max(cheek,peachStroke)*heat*.62);
    float brow=ink(abs(y-(.718+.40*(x-.063)-3.8*(x-.065)*(x-.065)+.003*pulse+.0025*side*face.w)),.00103)*ink(abs(x-.068),.013);
    c=mix(c,vec3(.603,.336,.262),.78*brow*dim);
    float browLift=ink(abs(y-.726-.27*(x-.072)),.0025)*ink(abs(x-.074),.019);
    c=mix(c,vec3(.56,.23,.16),browLift*hiss);
    if(x<.049&&y<.642){
      // A small tapered opening becomes the warm, flatter top lip in the recording.
      float smile=smoothstep(.018,.984,joy);
      vec2 d=vec2(object.x,y-(.5968+.0018*smile+(.0012*accent+.0007)*dance));
      float h=mix(.0175+.0031*pulse,trim.w+.0016*pulse,smile);
      float w=mix(.0175+.0016*pulse,trim.z+.00098*pulse,smile);
      float edge=clamp(abs(d.x)/w,0.,1.);
      d.y+=(.0039*(1.-smile)+.0016*smile)*edge*edge;
      d.x*=1.+max(0.,d.y)*2.2*smile;
      float topRad=mix(.0043,.0093,smile),bottomRad=mix(.0097,.0220,smile);
      float r=mix(bottomRad,topRad,smoothstep(-.006,.006,d.y));
      float taperM=(1.-smile)*smoothstep(-.017,.016,-d.y)*.0087;
      vec2 v=abs(d)-vec2(w,h)+r+vec2(taperM,0);
      float sdf=min(max(v.x,v.y),0.)+length(max(v,0.))-r;
      float cover=1.-smoothstep(.0245,.0375,length(vec2(x,y-.597)));
      vec3 clean=vec3(.973,.861,.814)-vec3(.036,.054,.054)*(1.-smoothstep(.56,.602,y));
      vec3 lip=mix(vec3(.891,.493,.402),vec3(.933,.610,.493),smile);
      lip+=vec3(.030,.033,.031)*(1.-smoothstep(-h,h,d.y))*(1.-.71*smile);
      lip=mix(lip,mix(vec3(.535,.251,.198),vec3(.737,.413,.324),smile),smoothstep(-.00265,-.00038,sdf));
      vec3 rendered=mix(c,clean,cover);
      rendered=mix(rendered,lip,1.-smoothstep(-.0011,.00072,sdf));
      c=mix(c,rendered,max(smoothstep(.005,.20,smile),smoothstep(.026,.40,dance)));
      float lipLine=ink(abs(y-(.602+.004*pow(abs(x-.008)/.009,2.))),.0019)*ink(x,.017);
      vec2 air=vec2(object.x/(.017+.006*hiss),(y-.598)/(.016+.005*hiss));
      float lipEdge=length(air);
      vec3 breath=mix(vec3(.984,.646,.521),vec3(.806,.372,.276),smoothstep(.579,.616,y));
      breath=mix(breath,vec3(.655,.294,.220),smoothstep(.79,.98,lipEdge));
      breath=mix(clean,breath,1.-smoothstep(.93,1.03,lipEdge));
      c=mix(c,mix(clean,vec3(.61,.286,.230),lipLine),sleep*cover);
      c=mix(c,breath,smoothstep(.0,.36,hiss)*cover);
    
    }
  }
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
    float outline=0.,edge=1.,soft=0.;
    for(int i=0;i<12;i++){
      float a=float(i)*.52359878;
      vec2 s=vec2(cos(a),sin(a))/264.;
      outline=max(outline,texture(image,uv+s*3.12).a);soft=max(soft,texture(image,uv+s*1.80).a);
      edge=min(edge,texture(image,uv+s*1.01).a);
    }
    outline=max(outline,soft);
    vec3 ink=mix(c.rgb,vec3(.31,.16,.26),.51*(1.-edge));
    frag=c.a>.5?vec4(ink,1.):vec4(vec3(.982,.974,.967)*outline,outline);
  }`;
  const side=window.LucilleRenderSize || 384;
  const fallback=new Image(); const dataPath=new URL('lucille-data.js',document.currentScript.src).href;
  // Bind once, using the spine measured from Lucille's original tail.
  // Closest points keep each cross-section perpendicular, even on the bend.
  // Preserve the original indices, colour map and markings.
  function bindTail(pos,weights){
    const out=new Float32Array(weights.length);
    const arc=[];
    let length=0;
    for(let j=0;j<=150;j++){
      const u=j/150;
      const x=-.050-.252*u, y=.272-.300*u+.203*u*u+.013*u*u*u, z=-.120-.072*u+.071*u*u;
      const q=arc[j-1];
      if(q)length+=Math.hypot(x-q.x,y-q.y,z-q.z);
      arc.push({x,y,z,length});
    }
    for(let i=0,k=0;i<weights.length;i+=4,k+=3){
      if(!weights[i+3])continue;
      const x=pos[k]-.003273,y=pos[k+1],z=pos[k+2];
      let best=1e3;
      for(let j=0;j<150;j++){
        const a=arc[j],b=arc[j+1];
        const len=b.length-a.length;
        const tx=(b.x-a.x)/len,ty=(b.y-a.y)/len,tz=(b.z-a.z)/len;
        const along=(x-a.x)*tx+(y-a.y)*ty+(z-a.z)*tz;
        const d=Math.min(len,Math.max(0,along));
        const dx=x-a.x-d*tx,dy=y-a.y-d*ty,dz=z-a.z-d*tz;
        const dist=dx*dx+dy*dy+dz*dz;
        if(dist>=best)continue;
        best=dist;
        const l=Math.hypot(tx,tz),u=(a.length+d)/length;
        const up=(dy-ty*(dx*tx+dy*ty+dz*tz))/l;
        const side=(dx*tz-dz*tx)/l;
        const radius=Math.hypot(up,side);
        const soften=Math.min(1,Math.max(0,(u-.08)*5));
        const cap=Math.max(0,along-d);
        const tip=Math.sqrt(Math.max(0,1-(cap/.033)**2));
        const r=.033*(1-.20*u**4)*tip;
        const scale=1+soften*.74*(r/Math.max(.009,radius)-1);
        out[i]=u;out[i+1]=up*scale;out[i+2]=side*scale;out[i+3]=cap;
      }
    }
    return out;
  }

  let gpu,failed=false,context,recovering=false;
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
    const loc=Object.fromEntries(['heading','touch','aim','face','beat','locks','tuck','cat','stride','spring','trim','body','head','look','hair','fly','cue','detail','armL','armR','legL','legR'].map(k=>[k,gl.getUniformLocation(mesh,k)]));
    const raw=atob(window.LucilleGLB);
    const bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    const len=new DataView(bytes.buffer).getUint32(12,true);
    const asset=JSON.parse(new TextDecoder().decode(bytes.subarray(20,len+20)));
    const get=i=>{const v=asset.bufferViews[i],o=28+len+v.byteOffset;return bytes.subarray(o,o+v.byteLength)};
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const prim=asset.meshes[0].primitives[0];
    for(const [at,k] of ['POSITION','NORMAL','TEXCOORD_0','_RIG','_HAIR'].entries()){
      const a=asset.accessors[prim.attributes[k]];
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,get(a.bufferView),gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,Number(a.type.slice(-1)),a.componentType,!!a.normalized,0,0);
    }
    const bind=bindTail(new Float32Array(get(asset.accessors[prim.attributes.POSITION].bufferView).slice().buffer),
      get(asset.accessors[prim.attributes._RIG].bufferView));
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,bind,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,4,gl.FLOAT,false,0,0);
    const tailLoc=gl.getUniformLocation(mesh,'tailCurve[0]');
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


    return function render(p){
      if(!ready||gl.isContextLost())return null;
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(mesh);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(vao);gl.bindTexture(gl.TEXTURE_2D,color);
      for(const k in loc)gl.uniform4fv(loc[k],p[k]);
      gl.uniform3fv(tailLoc,p.tail);
      gl.drawElements(gl.TRIANGLES,indices.count,indices.componentType,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
      gl.useProgram(outline);gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,target);
      gl.drawArrays(gl.TRIANGLES,0,3);return canvas;
    };
  }

  let loading=false;
  function load(){
    if(loading)return;
    const script=document.createElement('script');
    script.src=dataPath;
    loading=true;
    script.onload=()=>{script.remove();loading=false;fallback.src=window.LucilleStill;};
    script.onerror=()=>{script.remove();loading=false;failed=true;console.warn('Lucille asset unavailable')};
    document.head.appendChild(script);
  }
  function accents(ctx,x,y,scale,p){
    const d=p.cat[3],sleep=p.tuck[2];
    if(sleep<.74 && !(p.air>.47 && p.air<1.82))return;
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    ctx.lineCap='round';ctx.lineJoin='round';
    if(sleep>.74){
      for(let j=0;j<2;j++){
        const u=(p.t/3.42+j*.5)%1;
        ctx.save();
        ctx.globalAlpha*=Math.min(1,(sleep-.74)*4)*Math.pow(Math.sin(Math.PI*u),.7);
        ctx.translate(d*(29+13*u+1.6*Math.sin(5*u)), -4-26*u);
        ctx.rotate(d*(.102-.4*u));const z=4.6+3.5*u;
        ctx.beginPath();ctx.moveTo(-z*.43,-z*.43);ctx.lineTo(z*.43,-z*.43);
        ctx.lineTo(-z*.43,z*.43);ctx.lineTo(z*.43,z*.43);
        ctx.strokeStyle='#55353e';ctx.lineWidth=3.4;ctx.stroke();
        ctx.strokeStyle='#ffead4';ctx.lineWidth=1.72;ctx.stroke();ctx.restore();
      }
    } else {
      let u=p.air<1.17?(p.air-.47)/.56:(p.air-1.20)/.53;
      if(u>0&&u<1){
        ctx.globalAlpha*=Math.sin(Math.PI*u)**.60;
        ctx.translate(d*(28+16*u),24+4*u-2.4*p.hiss);ctx.scale(d,1);
        ctx.beginPath();ctx.moveTo(-3,0);ctx.quadraticCurveTo(3,1,5,-3);
        ctx.moveTo(-1,3);ctx.quadraticCurveTo(2,5,5,4);
        ctx.lineWidth=2.65;ctx.strokeStyle='#845259ba';ctx.stroke();
        ctx.lineWidth=1.38;ctx.strokeStyle='#fff2dd';ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Project the planted boots in the same units and heading as the mesh.
  // Keep the footprint on the floor during a jump and widen it as she curls up.
  function contact(ctx,x,y,scale,p){
    const low=p.fold,flight=p.jump*p.detail[0];
    ctx.save();ctx.translate(x,y+54*scale);ctx.scale(scale,scale);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'rgba(41,24,53,.45)');
    shade.addColorStop(.58,'rgba(42,26,56,.19)');
    shade.addColorStop(1,'rgba(42,26,56,0)');
    ctx.fillStyle=shade;
    function patch(x,w,h,opacity){
      ctx.save();ctx.translate(x,0);ctx.scale(w,h);ctx.globalAlpha*=opacity;
      ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    patch(0,25+18*low-5*flight,4.5+1.2*low,.83-.47*flight);
    if(low<1&&flight<1){
      const turn=p.heading[0]+p.body[3]*(1-p.raise)*.82;
      const right=Math.cos(turn),forward=Math.sin(turn);
      for(const side of [-1,1]){
        const foot=side<0?p.legL:p.legR;
        const weight=(1-low)*(1-flight)*Math.max(0,1-foot[1]/.055);
        if(weight>.01)patch(95.1*(side*(.069+.008*foot[3])*right+foot[0]*forward),9,2.65,weight);
      }
    }
    ctx.restore();
  }
  window.drawLucille=(ctx,{x,y,scale,pose},actor,now)=>{
    if(!window.LucilleGLB&&!failed){load();window.CursorPostures?.draw(ctx,'lucille',x,y,scale);return;}
    const size=136*scale;
    if(!failed)try{
      gpu??=init();
      const rendered=gpu(pose);
      if(rendered){
        if(recovering){recovering=false;window.CursorSheets?.release('lucille')}
        contact(ctx,x,y,scale,pose);
        ctx.drawImage(rendered,x-size/2,y-size/2,size,size);
        accents(ctx,x,y,scale,pose);
        window.LucilleReady=true;
        return;
      }
    }catch(e){failed=true;console.warn('露希尔使用预渲染动作',e.message);}
    if((failed||recovering||context?.isContextLost())&&window.CursorSheets){
      contact(ctx,x,y,scale,pose);
      if(CursorSheets.draw(ctx,'lucille',pose,actor,now,x,y,size)){
        accents(ctx,x,y,scale,pose);
        return;
      }
    }
    if(fallback.naturalWidth)ctx.drawImage(fallback,x-size/2,y-size/2,size,size);
    else window.CursorPostures?.draw(ctx,'lucille',x,y,scale);
  };
  window.drawLucille.release=()=>{
    const gl=context;
    gpu=context=null;failed=recovering=false;
    window.LucilleReady=false;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    window.CursorSheets?.release('lucille');
  };
})();
